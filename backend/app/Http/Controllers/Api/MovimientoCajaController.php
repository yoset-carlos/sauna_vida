<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MovimientoCaja;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MovimientoCajaController extends Controller
{
    /**
     * Los tres únicos valores que admite `movimientos_caja.medio_pago`, que en la base
     * es enum('efectivo','yape','mixto'). Enviar cualquier otra cosa provocaba un
     * "Data truncated for column 'medio_pago'" y un 500.
     */
    private const MEDIOS_DE_PAGO = 'efectivo,yape,mixto';

    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    public function index()
    {
        $caja = $this->cajaService->getCajaActiva();
        if (! $caja) {
            return response()->json(['message' => 'Caja cerrada'], 400);
        }

        return response()->json($caja->movimientos()->latest()->get());
    }

    public function detalleOrigen(Request $request)
    {
        $tipo = $request->query('tipo');
        $id = $request->query('id');

        if ($tipo === 'pago') {
            $pago = \App\Models\Pago::with(['visita.consumos.producto', 'visita.consumos.servicio'])->findOrFail($id);
            $visita = $pago->visita;

            // Los consumos anulados por una corrección anterior no vuelven a listarse:
            // siguen en la tabla para conservar el rastro, pero ya no forman parte de la
            // cuenta y volver a "quitarlos" descontaría dos veces.
            $items = $visita->consumos
                ->where('estado', '!=', 'anulado')
                ->map(function ($c) {
                    return [
                        'id' => $c->id,
                        'nombre' => $c->producto->nombre ?? $c->servicio->nombre ?? $c->descripcion,
                        'precio' => (float) $c->precio_unitario,
                        'cantidad' => (float) $c->cantidad,
                        'tipo' => 'consumo',
                        // De qué catálogo salió. Lo necesita la corrección para poder
                        // AGREGAR unidades de este mismo ítem: subir una línea existente
                        // no vale, porque las unidades nuevas se costean al costo de hoy.
                        'catalogo_id' => $c->producto_id ?? $c->servicio_id,
                        'catalogo_tipo' => $c->producto_id ? 'producto' : ($c->servicio_id ? 'servicio' : null),
                    ];
                })
                ->values();

            // Las entradas de adulto y niño NO se añaden aquí: ya vienen en
            // $visita->consumos, creadas por ClienteIngresoController::store(). Añadirlas
            // otra vez las listaba dos veces, y la segunda con un precio codificado de
            // 10/5 que no es el cobrado cuando la visita es de cortesía (is_invitado).

            return response()->json($items);
        }

        if ($tipo === 'venta') {
            // Una venta de barra es siempre de productos: `venta_detalles` no tiene
            // servicio_id y VentaDetalle no define la relación. Cargar 'detalles.servicio'
            // reventaba con RelationNotFoundException y este endpoint devolvía 500.
            $venta = \App\Models\Venta::with('detalles.producto')->findOrFail($id);
            $items = $venta->detalles
                ->where('cantidad', '>', 0)
                ->map(function ($d) {
                    return [
                        'id' => $d->id,
                        'nombre' => $d->producto->nombre ?? 'Producto eliminado',
                        'precio' => (float) $d->precio_unitario,
                        'cantidad' => (float) $d->cantidad,
                        'tipo' => 'venta_detalle',
                        'catalogo_id' => $d->producto_id,
                        'catalogo_tipo' => 'producto',
                    ];
                })
                ->values();

            return response()->json($items);
        }

        return response()->json(['message' => 'Tipo de origen no soportado'], 400);
    }

    public function store(Request $request)
    {
        $this->authorize($request->input('tipo') === 'ingreso' ? 'caja.ingreso_manual' : 'caja.egreso_manual');
        // `monto` lleva mínimo porque un ingreso negativo restaba del saldo sin parecerlo
        // en el listado, y `medio_pago` lleva lista cerrada porque un valor fuera del enum
        // se guardaba como cadena vacía: ninguna de las sumas de CajaService la cuenta,
        // así que ese dinero quedaba invisible.
        $request->validate([
            'monto' => 'required|numeric|min:0.01',
            'tipo' => 'required|in:ingreso,egreso',
            'descripcion' => 'required|string|max:255',
            'medio_pago' => 'nullable|in:'.self::MEDIOS_DE_PAGO,
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
        ]);

        $caja = $this->cajaService->getCajaActiva();
        if (! $caja) {
            return response()->json(['message' => 'Caja cerrada'], 400);
        }

        // Validar que la suma coincida si es mixto
        if ($request->medio_pago === 'mixto') {
            $suma = (float) $request->monto_efectivo + (float) $request->monto_yape;
            if (abs($suma - (float) $request->monto) > 0.01) {
                return response()->json(['message' => 'La suma de efectivo y yape debe coincidir con el monto total'], 422);
            }
        }

        return DB::transaction(function () use ($request, $caja) {
            $movimiento = $caja->movimientos()->create([
                'usuario_id' => $request->user()?->id,
                'monto' => $request->monto,
                'tipo' => $request->tipo,
                'descripcion' => $request->descripcion,
                'medio_pago' => $request->medio_pago ?? 'efectivo',
                'monto_efectivo' => $request->monto_efectivo,
                'monto_yape' => $request->monto_yape,
            ]);

            return $movimiento;
        });
    }

    public function update(Request $request, $id)
    {
        // 'transferencia' estaba en esta lista y NO existe en el enum de la base, así que
        // guardarlo devolvía un 500 "Data truncated for column 'medio_pago'".
        $request->validate([
            'monto' => 'required|numeric|min:0.01',
            'tipo' => 'required|in:ingreso,egreso',
            'descripcion' => 'required|string|max:255',
            'medio_pago' => 'required|in:'.self::MEDIOS_DE_PAGO,
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'motivo' => 'required|string|min:5|max:500',
        ]);

        return DB::transaction(function () use ($request, $id) {
            $movimiento = MovimientoCaja::whereKey($id)->lockForUpdate()->firstOrFail();

            if ($movimiento->caja->estado !== 'abierta') {
                return response()->json(['message' => 'No se puede editar movimientos de una caja cerrada'], 400);
            }

            if ($error = $this->movimientoProtegido($movimiento, 'editar')) {
                return $error;
            }

            if (str_starts_with((string) $movimiento->descripcion, '[ANULADO]')) {
                return response()->json(['message' => 'No se puede editar un movimiento ya anulado.'], 422);
            }

            if ($request->tipo !== $movimiento->tipo) {
                $this->authorize($request->tipo === 'ingreso' ? 'caja.ingreso_manual' : 'caja.egreso_manual');
            }

            // Validar que la suma coincida si es mixto
            if ($request->medio_pago === 'mixto') {
                $suma = (float) $request->monto_efectivo + (float) $request->monto_yape;
                if (abs($suma - (float) $request->monto) > 0.01) {
                    return response()->json(['message' => 'La suma de efectivo y yape debe coincidir con el monto total'], 422);
                }
            }

            $antes = $movimiento->only(['monto', 'tipo', 'descripcion', 'medio_pago', 'monto_efectivo', 'monto_yape']);
            $movimiento->update([
                'monto' => $request->monto,
                'tipo' => $request->tipo,
                'descripcion' => $request->descripcion,
                'medio_pago' => $request->medio_pago,
                'monto_efectivo' => $request->medio_pago === 'yape' ? null : $request->monto_efectivo,
                'monto_yape' => $request->medio_pago === 'efectivo' ? null : $request->monto_yape,
                'motivo_ajuste' => $request->motivo,
                'correcciones_count' => (int) $movimiento->correcciones_count + 1,
            ]);

            app(\App\Services\AuditoriaOperativa::class)->registrar(
                $request->user(),
                'movimiento_caja',
                $movimiento->id,
                'editar_manual',
                $antes,
                $movimiento->fresh()->only(['monto', 'tipo', 'descripcion', 'medio_pago', 'monto_efectivo', 'monto_yape']),
                $request->motivo
            );

            return response()->json([
                'message' => 'Movimiento actualizado correctamente',
                'movimiento' => $movimiento,
            ]);
        });
    }

    /**
     * Cambiar el medio de pago de un cobro ya registrado.
     *
     * Los movimientos se localizan por su enlace (`pago_id` / `venta_id`), NO por
     * descripcion y una ventana de tiempo. La version anterior buscaba
     * `descripcion LIKE 'Pago de %'` dentro de +-120 segundos y despues BORRABA todo lo
     * demas que cayera en esa ventana: con dos cobros seguidos --lo normal en una
     * recepcion con movimiento-- actualizaba el equivocado y borraba el otro sin dejar
     * rastro. Era la causa mas probable de los descuadres de caja.
     *
     * Un pago mixto genera dos filas (una efectivo y otra yape), asi que aqui se
     * reescriben TODAS las de ese pago en vez de actualizar una y borrar el resto.
     */
    public function cambioMetodoPago(Request $request)
    {
        $datos = $request->validate([
            'origen_tipo' => 'required|in:pago,venta,manual', 'origen_id' => 'required|integer',
            'medio_pago' => 'required|in:efectivo,yape,mixto',
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'motivo' => 'required|string|min:5|max:500',
        ]);
        app(\App\Actions\Caja\CambiarMetodoCobro::class)->ejecutar($request->user(), $datos);
        return response()->json(['message' => 'Medio de pago actualizado sin alterar el importe ni borrar historial.']);
    }

    /**
     * Reparte el total entre efectivo y yape segun el medio elegido.
     * Devuelve [null, null] si un mixto no cuadra.
     *
     * @return array{0: float|null, 1: float|null}
     */
    private function repartir(Request $request, float $montoTotal): array
    {
        if ($request->medio_pago === 'mixto') {
            $efectivo = (float) $request->monto_efectivo;
            $yape = (float) $request->monto_yape;

            if (abs($efectivo + $yape - $montoTotal) > 0.01) {
                return [null, null];
            }

            return [$efectivo, $yape];
        }

        return $request->medio_pago === 'efectivo'
            ? [$montoTotal, 0.0]
            : [0.0, $montoTotal];
    }

    private function reescribirMovimiento(
        MovimientoCaja $movimiento,
        string $medioPago,
        float $montoTotal,
        float $efectivo,
        float $yape
    ): void {
        $movimiento->update([
            'medio_pago' => $medioPago,
            'monto' => $montoTotal,
            'monto_efectivo' => $medioPago === 'yape' ? null : $efectivo,
            'monto_yape' => $medioPago === 'efectivo' ? null : $yape,
        ]);
    }

    public function destroy(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $movimiento = MovimientoCaja::whereKey($id)->lockForUpdate()->firstOrFail();

            if ($movimiento->caja->estado !== 'abierta') {
                return response()->json(['message' => 'No se puede anular movimientos de una caja cerrada'], 400);
            }

            if ($error = $this->movimientoProtegido($movimiento, 'eliminar')) {
                return $error;
            }

            if (str_starts_with((string) $movimiento->descripcion, '[ANULADO]')) {
                return response()->json(['message' => 'Este movimiento ya fue anulado.'], 422);
            }

            $datos = $request->validate([
                'motivo' => 'required|string|min:5|max:500',
            ]);

            $antes = $movimiento->only(['monto', 'tipo', 'descripcion', 'medio_pago', 'monto_efectivo', 'monto_yape']);
            $descripcionAnulada = mb_substr('[ANULADO] '.(string) $movimiento->descripcion, 0, 255);
            $movimiento->update([
                'monto' => 0,
                'monto_efectivo' => 0,
                'monto_yape' => 0,
                'descripcion' => $descripcionAnulada,
                'motivo_ajuste' => $datos['motivo'],
                'correcciones_count' => (int) $movimiento->correcciones_count + 1,
            ]);

            app(\App\Services\AuditoriaOperativa::class)->registrar(
                $request->user(),
                'movimiento_caja',
                $movimiento->id,
                'anular_manual',
                $antes,
                $movimiento->fresh()->only(['monto', 'tipo', 'descripcion', 'medio_pago', 'monto_efectivo', 'monto_yape']),
                $datos['motivo']
            );

            return response()->json([
                'message' => 'Movimiento anulado sin eliminar su registro histórico',
                'movimiento' => $movimiento,
            ]);
        });
    }

    /**
     * Dos clases de movimiento no se tocan a mano, y el endpoint tiene que impedirlo:
     * la interfaz los marca `editable: false`, pero ocultar un botón no es una restricción.
     *
     *  - La apertura: calcularBalance() la incluye a propósito porque es dinero físico en
     *    el cajón. Borrarla resta el fondo fijo y el arqueo marca un sobrante que no existe.
     *  - Los que llevan pago_id / venta_id / compra_id: pertenecen a un documento. Si se
     *    borra el movimiento, el documento sigue existiendo y el saldo deja de contarlo.
     *    Lo que se anula es el documento de origen, no su rastro en caja.
     */
    private function movimientoProtegido(MovimientoCaja $movimiento, string $accion)
    {
        if ($movimiento->descripcion === 'Apertura de caja') {
            return response()->json([
                'message' => "No se puede {$accion} la apertura de caja. Si el monto inicial "
                    .'estaba mal, registra un movimiento de ajuste con su motivo.',
            ], 422);
        }

        if ($movimiento->pago_id || $movimiento->venta_id || $movimiento->compra_id) {
            return response()->json([
                'message' => "No se puede {$accion} este movimiento: pertenece a un pago, "
                    .'una venta o una compra. Anula el documento de origen.',
            ], 422);
        }

        return null;
    }
}
