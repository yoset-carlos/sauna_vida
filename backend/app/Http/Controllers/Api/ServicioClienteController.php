<?php

namespace App\Http\Controllers\Api;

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
        $visita = Visita::findOrFail($id);

        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita ya no está activa'], 400);
        }

        // Validar alquileres pendientes (Hito 1.6)
        $pendientes = $visita->alquileres()->where('estado', 'en uso')->count();
        if ($pendientes > 0) {
            return response()->json([
                'message' => 'No se puede finalizar la visita. Hay ' . $pendientes . ' artículos pendientes de devolución.'
            ], 422);
        }

        // No se cerraba una cuenta con saldo pendiente: la visita desaparecía de las
        // activas, las llaves se liberaban y el faltante no aparecía en ningún control
        // (el arqueo cuadra porque ese dinero nunca entró).
        //
        // `forzar` deja salida para el caso real de una cortesía o una condonación, pero
        // obliga a que sea un acto deliberado y no un descuido.
        $saldo = $this->saldoPendiente($visita);

        if ($saldo > 0.01 && ! $request->boolean('forzar')) {
            return response()->json([
                'message' => 'La cuenta tiene un saldo pendiente de S/ ' . number_format($saldo, 2)
                    . '. Cóbralo antes de cerrar, o confirma que se condona.',
                'saldo_pendiente' => round($saldo, 2),
            ], 422);
        }

        return DB::transaction(function () use ($visita) {
            // Actualizar estado de visita
            $visita->update([
                'estado' => 'completado',
                'fecha_salida' => now(),
            ]);

            // Liberar las llaves, salvo las reportadas como perdidas: por esas ya se cobró
            // una multa y físicamente no están. Devolverlas a 'disponible' hacía que
            // recepción se las asignara al siguiente cliente y no las encontrara.
            // La reposición se hace a mano desde Configuración → Llaves.
            $llaveIds = $visita->llaves()->pluck('llave_id');
            if ($llaveIds->isNotEmpty()) {
                \App\Models\Llave::whereIn('id', $llaveIds)
                    ->where('estado', '!=', 'perdido')
                    ->update(['estado' => 'disponible']);
            }

            return response()->json([
                'message' => 'Visita finalizada y llave liberada con éxito',
                'visita' => $visita
            ]);
        });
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
            Visita::with(['cliente', 'llaves', 'consumos.producto', 'consumos.servicio'])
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
     */
    public function visitasFinalizadas()
    {
        return response()->json(
            Visita::with(['cliente', 'consumos.producto', 'consumos.servicio', 'llaves', 'pagos'])
                ->withSum('consumos', 'subtotal')
                ->withSum('pagos', 'monto_total')
                ->where('estado', 'completado')
                ->orderBy('fecha_salida', 'desc')
                ->take(50)
                ->get()
        );
    }

    /**
     * Gestionar (Añadir/Cambiar) llaves de una visita activa.
     */
    public function gestionarLlaves(Request $request, $id)
    {
        $request->validate([
            'llaves_ids' => 'required|array',
            'llaves_ids.*' => 'exists:llaves,id'
        ]);

        $visita = Visita::findOrFail($id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita no está activa'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $nuevasLlavesIds = $request->llaves_ids;
            $actualesLlavesIds = $visita->llaves()->pluck('llave_id')->toArray();

            // Llaves a quitar (estaban y ya no están)
            $aQuitar = array_diff($actualesLlavesIds, $nuevasLlavesIds);
            if (!empty($aQuitar)) {
                Llave::whereIn('id', $aQuitar)->update(['estado' => 'disponible']);
            }

            // Llaves a poner (no estaban y ahora están)
            $aPoner = array_diff($nuevasLlavesIds, $actualesLlavesIds);
            if (!empty($aPoner)) {
                // Validar que las nuevas estén disponibles
                $ocupadas = Llave::whereIn('id', $aPoner)->where('estado', '!=', 'disponible')->count();
                if ($ocupadas > 0) {
                    throw new \Exception("Una o más llaves seleccionadas ya no están disponibles.");
                }
                Llave::whereIn('id', $aPoner)->update(['estado' => 'en uso']);
            }

            $visita->llaves()->sync($nuevasLlavesIds);

            return response()->json([
                'message' => 'Llaves actualizadas correctamente',
                'visita' => $visita->load('llaves')
            ]);
        });
    }

    /**
     * Añadir una persona extra a una visita activa.
     */
    public function agregarPersona(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:adulto,nino'
        ]);

        $visita = Visita::findOrFail($id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita no está activa'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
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

            return response()->json([
                'message' => 'Persona añadida correctamente a la cuenta',
                'visita' => $visita->refresh()->load(['llaves', 'cliente'])
            ]);
        });
    }

    /**
     * Quitar una persona (adulto/niño) de una visita activa (corrección de error).
     */
    public function quitarPersona(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:adulto,nino'
        ]);

        $visita = Visita::findOrFail($id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita no está activa'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $esAdulto = $request->tipo === 'adulto';
            $campo = $esAdulto ? 'cantidad_adultos' : 'cantidad_ninos';
            $nombreServicio = $esAdulto ? 'Entrada Adulto' : 'Entrada Niño';

            // 1. Verificar que haya al menos una persona de ese tipo
            if ($visita->$campo <= 0) {
                return response()->json(['message' => "No hay registradas personas de tipo " . $request->tipo], 422);
            }

            // 2. Buscar el ÚLTIMO consumo de este tipo de entrada
            // Primero buscamos el servicio_id
            $servicio = \App\Models\Servicio::where('nombre', $nombreServicio)->first();
            if (!$servicio) {
                return response()->json(['message' => "No se encontró el servicio de entrada"], 404);
            }

            $ultimoConsumo = \App\Models\ConsumoVisita::where('visita_id', $visita->id)
                ->where('servicio_id', $servicio->id)
                ->orderBy('created_at', 'desc')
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
        });
    }

    /**
     * Reportar una llave como perdida.
     */
    public function reportarLlavePerdida(Request $request, $id, $llaveId)
    {
        $visita = Visita::findOrFail($id);
        $llave = Llave::findOrFail($llaveId);

        // Verificar que la llave pertenece a la visita
        if (!$visita->llaves->contains($llave->id)) {
            return response()->json(['message' => 'La llave no pertenece a esta visita'], 422);
        }

        return DB::transaction(function () use ($request, $visita, $llave) {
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
                    ->load(['llaves', 'cliente'])
                    ->loadSum('consumos', 'subtotal')
                    ->loadSum('pagos', 'monto_total')
            ]);
        });
    }

    /**
     * Eliminar visita (cancelar ingreso).
     */
    public function destroy($id)
    {
        try {
            $visita = Visita::with(['pagos', 'consumos', 'cliente'])->findOrFail($id);
            
            return DB::transaction(function () use ($visita) {
                
                // 1. Devolver el stock POR EL KARDEX.
                //
                // Antes hacía increment('stock_actual') directo, saltándose
                // InventarioCostoService. Tres problemas encadenados: no quedaba fila en
                // movimientos_inventario (el saldo y el kardex se separaban para siempre),
                // devolvía unidades de consumos que nunca se descontaron, y devolvía
                // unidades de productos de preparación que no llevan existencias. Cada
                // cancelación inflaba el inventario.
                //
                // Sin salida registrada no hay nada que devolver: esas unidades no salieron.
                foreach ($visita->consumos as $consumo) {
                    if (! $consumo->producto_id) {
                        continue;
                    }

                    $salida = $this->costoService->buscarSalida('consumo_visita', $consumo->id);

                    if ($salida) {
                        $this->costoService->revertirSalida(
                            $salida,
                            "Cancelación de la visita #{$visita->id}"
                        );
                    }
                }

                // 2. Liberar las llaves
                $llaveIds = $visita->llaves()->pluck('llave_id');
                if ($llaveIds->isNotEmpty()) {
                    \App\Models\Llave::whereIn('id', $llaveIds)->update([
                        'estado' => 'disponible'
                    ]);
                }

                // 3. Eliminar todo físicamente en cascada
                // Encontrar y eliminar los Movimientos de Caja asociados a los pagos de esta visita
                // Los movimientos se localizan SOLO por `pago_id`.
                //
                // Había un fallback que buscaba por `descripcion LIKE '%nombre del
                // cliente%'` + monto, sin filtrar por visita: con dos visitas del mismo
                // cliente y el mismo importe borraba las dos, y con un nombre corto podía
                // alcanzar a otros clientes. Los históricos sin `pago_id` se repararon con
                // la migración enlazar_movimientos_de_pago_inicial.
                $pagoIds = $visita->pagos()->pluck('id');

                if ($pagoIds->isNotEmpty()) {
                    \App\Models\MovimientoCaja::whereIn('pago_id', $pagoIds)->delete();
                }

                $cliente = $visita->cliente;

                $visita->llaves()->detach();
                $visita->alquileres()->delete();
                $visita->consumos()->delete();
                $visita->pagos()->delete();
                $visita->delete();

                // 4. Retirar la ficha del cliente si se queda sin nada.
                //
                // Un ingreso sin DNI crea SIEMPRE un cliente nuevo. Al cancelarlo, la
                // visita se iba pero la ficha se quedaba: así se habían acumulado 215
                // fichas sin ninguna visita, sin DNI y sin teléfono, que solo hacían
                // ruido en las búsquedas.
                $this->retirarClienteSiQuedoVacio($cliente);

                return response()->json([
                    'message' => 'Cuenta eliminada por completo y stock devuelto con éxito'
                ]);
            });
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'No se pudo eliminar: ' . $e->getMessage()
            ], 500);
        }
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
