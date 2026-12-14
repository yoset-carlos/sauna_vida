<?php

namespace App\Http\Controllers\Api;

use App\Actions\Visitas\RegistrarSalidaParcial;
use App\Http\Controllers\Controller;
use App\Models\Visita;
use App\Models\Llave;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ServicioClienteController extends Controller
{
    /** Tarifas de entrada, iguales a las de ClienteIngresoController. */
    private const PRECIO_ENTRADA_ADULTO = 10.00;

    private const PRECIO_ENTRADA_NINO = 5.00;

    protected $costoService;

    public function __construct(\App\Services\InventarioCostoService $costoService)
    {
        $this->costoService = $costoService;
    }

    /**
     * Finalizar una visita y liberar la llave.
     */
    public function finalizarVisita(Request $request, $id)
    {
        $request->validate(['forzar' => 'sometimes|boolean', 'motivo' => 'sometimes|required|string|min:5|max:500']);
        $visita = app(\App\Actions\Visitas\FinalizarVisita::class)->ejecutar($request->user(), (int) $id, $request->boolean('forzar'), $request->input('motivo'));
        return response()->json(['message' => 'Visita finalizada.', 'visita' => $visita]);
    }

    public function registrarSalidaParcial(Request $request, int $id, RegistrarSalidaParcial $accion)
    {
        $datos = $request->validate([
            'operacion_id' => 'required|uuid',
            'adultos' => 'required|integer|min:0',
            'ninos' => 'required|integer|min:0',
            'llaves_ids' => 'sometimes|array',
            'llaves_ids.*' => 'required|integer|min:1|distinct',
        ]);

        return response()->json([
            'message' => 'Salida parcial registrada.',
            'visita' => $accion->ejecutar($request->user(), $id, $datos),
        ], 201);
    }

    /**
     * Consumido menos cobrado. No hay ninguna columna que lo guarde: `visitas` no tiene
     * `monto_total` ni `monto_pagado` pese a lo que sugiere el código antiguo, así que se
     * recalcula. Solo cuentan los pagos completados: un pago anulado no es dinero.
     */
    private function saldoPendiente(Visita $visita): float
    {
        $consumido = (float) $visita->consumos()->sum('subtotal');
        $pagado = (float) $visita->pagos()->where('estado', 'completado')->sum('monto_total');

        return round($consumido - $pagado, 2);
    }

    /**
     * Listar visitas activas (quienes están en la sauna).
     */
    public function visitasActivas()
    {
        return response()->json(
            Visita::with(['cliente', 'llaves', 'llavesDevueltas', 'consumos.producto:id,nombre,descripcion,precio,unidades_por_paquete,categoria,requiere_preparacion,es_alquiler,activo', 'consumos.servicio'])
                ->withSum('consumos', 'subtotal')
                ->withSum('pagos', 'monto_total')
                ->withCount(['consumos as consumos_pendientes_count' => function($q) {
                    $q->where('estado', 'pendiente');
                }])
                ->where('estado', 'activo')
                ->get()
        );
    }

    /**
     * Listar historial de visitas finalizadas (personas que ya cancelaron su cuenta).
     * Si se envía `buscar`, busca sobre todo el historial (nombre, DNI o N.° de llave).
     */
    public function visitasFinalizadas(Request $request)
    {
        $buscar = trim((string) $request->query('buscar', ''));

        $query = Visita::with(['cliente', 'consumos.producto:id,nombre,descripcion,precio,unidades_por_paquete,categoria,requiere_preparacion,es_alquiler,activo', 'consumos.servicio', 'llavesHistoricas', 'pagos'])
            ->withSum('consumos', 'subtotal')
            ->withSum('pagos', 'monto_total')
            ->where('estado', 'completado');

        if ($buscar !== '') {
            $like = '%' . addcslashes($buscar, '%_\\') . '%';
            $query->where(function ($q) use ($like) {
                $q->whereHas('cliente', function ($cq) use ($like) {
                    $cq->where('nombre', 'like', $like)
                        ->orWhere('dni', 'like', $like);
                })->orWhereHas('llavesHistoricas', function ($lq) use ($like) {
                    $lq->where('numero', 'like', $like);
                });
            });
        }

        return response()->json(
            $query->orderBy('fecha_salida', 'desc')
                ->take(50)
                ->get()
                ->each(fn (Visita $visita) => $visita
                    ->setRelation('llaves', $visita->llavesHistoricas->unique('id')->values())
                    ->unsetRelation('llavesHistoricas'))
        );
    }

    /**
     * Gestionar (Añadir/Cambiar) llaves de una visita activa.
     */
    public function gestionarLlaves(Request $request, $id)
    {
        $datos = $request->validate([
            'llaves_ids' => 'present|array',
            'llaves_ids.*' => 'required|integer|distinct|exists:llaves,id',
            'llaves_actuales_ids' => 'sometimes|array',
            'llaves_actuales_ids.*' => 'required|integer|min:1|distinct',
        ]);

        return DB::transaction(function () use ($datos, $id) {
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'activo') {
                return response()->json(['message' => 'La visita no está activa'], 422);
            }

            $actuales = $visita->llaves()->pluck('llave_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
            if (array_key_exists('llaves_actuales_ids', $datos)) {
                $esperadas = array_map('intval', $datos['llaves_actuales_ids']);
                sort($esperadas);
                if ($esperadas !== $actuales) {
                    return response()->json(['message' => 'Las llaves cambiaron en otra terminal. Abre de nuevo la gestión de llaves.'], 409);
                }
            }
            $aQuitar = array_diff($actuales, $datos['llaves_ids']);
            $aPoner = array_diff($datos['llaves_ids'], $actuales);
            $llaves = Llave::whereKey(array_merge($aQuitar, $aPoner))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            foreach ($aPoner as $llaveId) {
                if ($llaves->get($llaveId)?->estado !== 'disponible') {
                    return response()->json(['message' => 'Una o más llaves seleccionadas ya no están disponibles.'], 422);
                }
            }
            foreach ($aQuitar as $llaveId) {
                if ($llaves->get($llaveId)?->estado !== 'en uso'
                    || $llaves[$llaveId]->visitasConLlave()->where('visitas.id', '!=', $visita->id)->where('visitas.estado', 'activo')->exists()) {
                    return response()->json(['message' => 'La llave no se puede liberar desde la gestión de llaves.'], 422);
                }
            }

            if ($aQuitar !== []) {
                $ahora = now();
                DB::table('llave_visita')->where('visita_id', $visita->id)->whereIn('llave_id', $aQuitar)
                    ->whereNull('devuelta_at')->update(['devuelta_at' => $ahora, 'updated_at' => $ahora]);
                Llave::whereKey($aQuitar)->update(['estado' => 'disponible']);
            }
            if ($aPoner !== []) {
                $visita->llaves()->attach($aPoner);
                Llave::whereKey($aPoner)->update(['estado' => 'en uso']);
            }

            return response()->json([
                'message' => 'Llaves actualizadas correctamente',
                'visita' => $visita->load('llaves')
            ]);
        }, 3);
    }

    /**
     * Añadir una persona extra a una visita activa.
     */
    public function agregarPersona(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:adulto,nino',
            'motivo' => 'nullable|string|min:5|max:500',
        ]);

        return DB::transaction(function () use ($request, $id) {
            // Finalizar y cancelar la visita toman el mismo bloqueo.
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'activo') {
                return response()->json(['message' => 'La visita no está activa'], 422);
            }
            if ($visita->is_invitado) {
                $this->authorize('visitas.autorizar_cortesia');
            }
            $esAdulto = $request->tipo === 'adulto';
            $campo = $esAdulto ? 'cantidad_adultos' : 'cantidad_ninos';
            $nombreServicio = $esAdulto ? 'Entrada Adulto' : 'Entrada Niño';

            // Se ignoraba `is_invitado`, así que añadir a alguien a una visita de cortesía
            // —cuyas entradas se crearon a cero— le cobraba tarifa completa.
            $precio = $visita->is_invitado
                ? 0.00
                : ($esAdulto ? self::PRECIO_ENTRADA_ADULTO : self::PRECIO_ENTRADA_NINO);

            // 1. Incrementar contador en visita
            $visita->increment($campo);

            // 2. Buscar o crear el servicio
            $servicio = \App\Models\Servicio::firstOrCreate(
                ['nombre' => $nombreServicio],
                ['descripcion' => 'Acceso general ' . $request->tipo, 'precio' => $precio]
            );

            // 3. Crear el consumo
            \App\Models\ConsumoVisita::create([
                'visita_id' => $visita->id,
                'servicio_id' => $servicio->id,
                'cantidad' => 1,
                'precio_unitario' => $precio,
                'subtotal' => $precio,
                'descripcion' => 'ADICIONAL: ' . strtoupper($nombreServicio)
            ]);

            if ($visita->is_invitado) {
                $tarifaBase = $esAdulto ? self::PRECIO_ENTRADA_ADULTO : self::PRECIO_ENTRADA_NINO;
                app(\App\Actions\Visitas\RegistrarCondonacion::class)->ejecutar(
                    $request->user(),
                    $visita,
                    (float) $tarifaBase,
                    $request->input('motivo') ?: 'Persona adicional en visita de cortesía autorizada',
                    'cortesia'
                );
            }

            return response()->json([
                'message' => 'Persona añadida correctamente a la cuenta',
                'visita' => $visita->refresh()->load(['llaves', 'cliente'])
            ]);
        }, 3);
    }

    /**
     * Quitar una persona (adulto/niño) de una visita activa (corrección de error).
     */
    public function quitarPersona(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:adulto,nino',
            'motivo' => 'nullable|string|min:5|max:500',
        ]);

        return DB::transaction(function () use ($request, $id) {
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'activo') {
                return response()->json(['message' => 'La visita no está activa'], 422);
            }
            if ($visita->is_invitado) {
                $this->authorize('visitas.autorizar_cortesia');
            }
            $esAdulto = $request->tipo === 'adulto';
            $campo = $esAdulto ? 'cantidad_adultos' : 'cantidad_ninos';
            $nombreServicio = $esAdulto ? 'Entrada Adulto' : 'Entrada Niño';

            // 1. Verificar que haya al menos una persona de ese tipo
            if ($visita->$campo <= 0) {
                return response()->json(['message' => "No hay registradas personas de tipo " . $request->tipo], 422);
            }
            if (($esAdulto ? $visita->adultos_presentes : $visita->ninos_presentes) === 0) {
                return response()->json(['message' => 'La corrección afectaría a un integrante cuya salida ya fue registrada.'], 422);
            }

            // 2. Buscar el ÚLTIMO consumo de este tipo de entrada
            // Primero buscamos el servicio_id
            $servicio = \App\Models\Servicio::where('nombre', $nombreServicio)->first();
            if (!$servicio) {
                return response()->json(['message' => "No se encontró el servicio de entrada"], 404);
            }

            $ultimoConsumo = \App\Models\ConsumoVisita::where('visita_id', $visita->id)
                ->where('servicio_id', $servicio->id)
                ->where('estado', '!=', 'anulado')
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            if (!$ultimoConsumo) {
                return response()->json(['message' => "No se encontró un registro de consumo para revertir"], 404);
            }

            // 3. Decrementar contador en visita
            $visita->decrement($campo);

            // 4. Revertir el consumo
            if ($ultimoConsumo->cantidad > 1) {
                $ultimoConsumo->decrement('cantidad', 1, [
                    'subtotal' => ($ultimoConsumo->cantidad - 1) * $ultimoConsumo->precio_unitario
                ]);
            } else {
                $ultimoConsumo->delete();
            }

            return response()->json([
                'message' => 'Persona retirada y cobro revertido correctamente',
                'visita' => $visita->refresh()->load(['llaves', 'cliente'])
            ]);
        }, 3);
    }

    /**
     * Reportar una llave como perdida.
     */
    public function reportarLlavePerdida(Request $request, $id, $llaveId)
    {
        return DB::transaction(function () use ($request, $id, $llaveId) {
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            $llave = Llave::whereKey($llaveId)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'activo' || $llave->estado !== 'en uso'
                || ! $visita->llaves()->whereKey($llaveId)->exists()) {
                return response()->json(['message' => 'La llave no está en uso en esta visita activa.'], 422);
            }

            // 1. Marcar llave como perdida
            $llave->update(['estado' => 'perdido']);

            $precioMulta = $request->input('precio_multa', 20.00); // Default 20.00 if not provided

            // 2. Registrar multa (Consumo)
            // Buscamos o creamos un servicio de "Multa Llave"
            $servicio = \App\Models\Servicio::firstOrCreate(
                ['nombre' => 'Multa Llave Perdida'],
                ['descripcion' => 'Cargo por pérdida de llave/brazalete', 'precio' => 20.00]
            );

            \App\Models\ConsumoVisita::create([
                'visita_id' => $visita->id,
                'servicio_id' => $servicio->id,
                'cantidad' => 1,
                'precio_unitario' => $precioMulta,
                'subtotal' => $precioMulta,
                'descripcion' => 'MULTA: LLAVE N° ' . $llave->numero . ' PERDIDA',
                'estado' => 'entregado'
            ]);

            return response()->json([
                'message' => 'Llave reportada como perdida y multa aplicada',
                'llave' => $llave,
                'visita' => $visita->refresh()
                    ->load(['llaves', 'llavesDevueltas', 'cliente'])
                    ->loadSum('consumos', 'subtotal')
                    ->loadSum('pagos', 'monto_total')
            ]);
        }, 3);
    }

    /**
     * Eliminar visita (cancelar ingreso).
     */
    public function destroy($id)
    {
        request()->validate([
            'motivo' => 'required|string|min:5|max:500',
            'reposicion_fisica' => 'sometimes|boolean',
        ]);
        $visita = app(\App\Actions\Visitas\CancelarVisita::class)->ejecutar(
            request()->user(),
            (int) $id,
            request()->input('motivo'),
            request()->boolean('reposicion_fisica')
        );

        return response()->json(['message' => 'Ingreso cancelado sin borrar historial.', 'visita' => $visita]);
    }

    /**
     * Borra la ficha de un cliente solo si no le queda absolutamente nada.
     *
     * Las cuatro condiciones son deliberadamente estrictas: se trata de retirar la fila
     * que acaba de quedar huérfana por una cancelación, no de limpiar el fichero.
     *
     *  - **Sin DNI**: con DNI la ficha se reutiliza sola en el próximo ingreso
     *    (`Cliente::updateOrCreate(['dni' => …])`), así que borrarla solo haría que se
     *    recreara. Y un cliente identificado es un dato que vale.
     *  - **Sin otras visitas, sin pagos, sin ventas y sin alquileres**: cualquiera de
     *    esas cosas es historial de dinero, y la clave foránea de `ventas` es RESTRICT.
     */
    private function retirarClienteSiQuedoVacio(?\App\Models\Cliente $cliente): void
    {
        if (! $cliente || ! empty($cliente->dni)) {
            return;
        }

        $tieneRastro = Visita::where('cliente_id', $cliente->id)->exists()
            || \App\Models\Pago::where('cliente_id', $cliente->id)->exists()
            || \App\Models\Venta::where('cliente_id', $cliente->id)->exists()
            || \App\Models\Alquiler::where('cliente_id', $cliente->id)->exists();

        if (! $tieneRastro) {
            $cliente->delete();
        }
    }
}
