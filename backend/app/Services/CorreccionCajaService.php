<?php

namespace App\Services;

use App\Models\Caja;
use App\Models\ConsumoVisita;
use App\Models\CorreccionCaja;
use App\Models\MovimientoCaja;
use App\Models\Pago;
use App\Models\Producto;
use App\Models\Servicio;
use App\Models\Venta;
use App\Models\VentaDetalle;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Corrección de un cobro ya registrado.
 *
 * Única vía para modificar lo que se le cobró a un cliente después de haber cobrado.
 * La regla que la define: **una corrección es una versión nueva del cobro, no un
 * movimiento nuevo**. Se recalcula el documento (pago o venta), se reescribe el
 * movimiento de caja que ya tenía, y se deja un asiento firmado en `correcciones_caja`.
 *
 * Lo que reemplaza —`MovimientoCajaController::store` con `items_reajuste`— hacía justo
 * lo contrario y por eso se retira:
 *
 *  - Creaba un movimiento suelto y dejaba el pago con su importe viejo, así que el
 *    documento y la caja decían cosas distintas.
 *  - Solo procesaba ítems al DESCONTAR: al agregar un producto olvidado entraba el
 *    dinero pero no se descontaba stock ni se costeaba, y el inventario quedaba inflado.
 *  - Borraba el consumo con `delete()`, sin rastro de qué se quitó ni de quién lo hizo.
 *
 * Tres invariantes que sostienen esto:
 *
 *  1. **Turno cerrado no se corrige.** Un arqueo firmado es un hecho. Si el error viene
 *     de ayer, se registra como movimiento del turno de hoy citando el cobro original.
 *  2. **El importe lo calcula el servidor**, nunca el cliente. El navegador manda qué
 *     líneas tocar; los precios salen de la base.
 *  3. **Una devolución sale por donde entró el dinero.** Devolver en efectivo un cobro
 *     por Yape saca plata real del cajón contra un ingreso que nunca fue efectivo, y el
 *     arqueo cierra corto.
 */
class CorreccionCajaService
{
    /**
     * Tarifas de entrada. Son las mismas que ClienteIngresoController aplica por su
     * cuenta ignorando el precio del catálogo; si se agrega una entrada olvidada hay que
     * cobrarla al precio de la puerta, no al del catálogo.
     */
    private const TARIFA_ADULTO = 10.0;

    private const TARIFA_NINO = 5.0;

    public function __construct(
        private CajaService $cajaService,
        private InventarioCostoService $costoService,
    ) {}

    /**
     * Aplica la corrección completa dentro de una transacción.
     *
     * @param  array  $datos  origen_tipo, origen_id, motivo, medio_pago_delta,
     *                        delta_efectivo, delta_yape, lineas[]
     */
    public function aplicar(array $datos, ?int $usuarioId): CorreccionCaja
    {
        $caja = $this->cajaService->getCajaActiva();

        if (! $caja) {
            throw new RuntimeException('No hay una caja abierta: no se puede corregir un cobro.');
        }

        return DB::transaction(function () use ($datos, $usuarioId, $caja) {
            if (! $this->cajaService->bloquearCajaAbierta($caja->id)) {
                throw new RuntimeException('La caja se cerró: no se puede corregir el cobro.');
            }
            $origen = $this->origenBloqueado($datos['origen_tipo'], (int) $datos['origen_id'], $caja);

            $montoAntes = (float) $origen->monto_total;

            // El detalle se arma aplicando línea por línea: cada método devuelve lo que
            // realmente hizo, con el precio que salió de la base.
            $detalle = [];
            $delta = 0.0;

            foreach ($datos['lineas'] as $linea) {
                $aplicada = match ($linea['accion']) {
                    'anular', 'ajustar' => $this->ajustarLineaExistente($linea, $datos['origen_tipo']),
                    'agregar' => $this->agregarLinea($linea, $datos['origen_tipo'], $origen),
                    default => throw new RuntimeException("Acción de corrección desconocida: {$linea['accion']}"),
                };

                $delta += $aplicada['importe'];
                $detalle[] = $aplicada;
            }

            $delta = round($delta, 2);
            $montoDespues = round($montoAntes + $delta, 2);

            if ($montoDespues < 0) {
                throw new RuntimeException(
                    'La corrección dejaría el cobro en negativo (S/ '.number_format($montoDespues, 2).').'
                );
            }

            [$efectivo, $yape] = $this->repartirTotal($origen, $delta, $datos);

            $this->reescribirDocumento($origen, $datos['origen_tipo'], $montoDespues, $efectivo, $yape);
            $this->reescribirMovimientos($origen, $datos['origen_tipo'], $montoDespues, $efectivo, $yape);

            return CorreccionCaja::create([
                'caja_id' => $caja->id,
                'origen_tipo' => $datos['origen_tipo'],
                'origen_id' => $origen->id,
                'usuario_id' => $usuarioId,
                'monto_antes' => $montoAntes,
                'monto_despues' => $montoDespues,
                'delta' => $delta,
                'medio_pago_delta' => $delta == 0.0 ? null : ($datos['medio_pago_delta'] ?? null),
                'motivo' => trim($datos['motivo']),
                'detalle' => $detalle,
            ]);
        });
    }

    /**
     * Localiza el documento y comprueba que se pueda tocar.
     *
     * El bloqueo evita que dos recepciones corrijan el mismo cobro a la vez y una pise
     * el importe de la otra; el cheque de caja es la invariante 1.
     */
    private function origenBloqueado(string $tipo, int $id, Caja $caja): Pago|Venta
    {
        $origen = $tipo === 'pago'
            ? Pago::whereKey($id)->lockForUpdate()->first()
            : Venta::whereKey($id)->lockForUpdate()->first();

        if (! $origen) {
            throw new RuntimeException('El cobro que intentas corregir ya no existe.');
        }

        if ((int) $origen->caja_id !== (int) $caja->id) {
            throw new RuntimeException(
                'Este cobro pertenece a un turno ya cerrado y no se puede corregir. '
                .'Registra el ajuste como movimiento del turno actual indicando el cobro original.'
            );
        }

        if ($tipo === 'pago' && $origen->estado === 'anulado') {
            throw new RuntimeException('Este pago está anulado: no hay nada que corregir.');
        }

        return $origen;
    }

    /**
     * Baja o sube la cantidad de una línea que ya existía.
     *
     * Las líneas NO se borran. Un consumo anulado queda con `estado = 'anulado'` y
     * subtotal cero: así todas las sumas de la visita siguen cuadrando sin tocarlas, y
     * el rastro de qué se había cargado no desaparece del ticket.
     */
    private function ajustarLineaExistente(array $linea, string $origenTipo): array
    {
        $nuevaCantidad = $linea['accion'] === 'anular' ? 0 : (int) $linea['cantidad'];

        if ($origenTipo === 'pago') {
            $fila = ConsumoVisita::whereKey($linea['id'])->lockForUpdate()->first();
            $referenciaKardex = 'consumo_visita';
        } else {
            $fila = VentaDetalle::whereKey($linea['id'])->lockForUpdate()->first();
            $referenciaKardex = 'venta_detalle';
        }

        if (! $fila) {
            throw new RuntimeException('Una de las líneas que intentas corregir ya no existe.');
        }

        $cantidadAntes = (int) $fila->cantidad;
        $precio = (float) $fila->precio_unitario;

        if ($nuevaCantidad > $cantidadAntes) {
            throw new RuntimeException(
                'Para aumentar la cantidad de un ítem se agrega una línea nueva, '
                .'no se sube la existente: el costo de las unidades nuevas es el de hoy.'
            );
        }

        $devueltas = $cantidadAntes - $nuevaCantidad;

        if ($devueltas > 0 && $fila->producto_id) {
            $this->devolverAlKardex($fila, $referenciaKardex, $devueltas);
        }

        $cambios = ['subtotal' => round($precio * $nuevaCantidad, 2)];

        if ($nuevaCantidad === 0 && $origenTipo === 'pago') {
            // Se conserva la cantidad original y se marca anulada: el subtotal en cero ya
            // saca la línea de todas las sumas, y el ticket sigue contando qué se había
            // cargado. `venta_detalles` no tiene columna de estado, así que allí la
            // cantidad sí baja a cero y el rastro queda en `correcciones_caja.detalle`.
            $cambios['estado'] = 'anulado';
        } else {
            $cambios['cantidad'] = $nuevaCantidad;
        }

        $fila->update($cambios);

        return [
            'accion' => $linea['accion'],
            'tipo' => $referenciaKardex,
            'id' => $fila->id,
            'nombre' => $this->nombreDeLinea($fila),
            'precio_unitario' => $precio,
            'cantidad_antes' => $cantidadAntes,
            'cantidad_despues' => $nuevaCantidad,
            'importe' => round(-$precio * $devueltas, 2),
        ];
    }

    /**
     * Agrega al cobro algo que no se registró. Descuenta stock y congela el costo, que es
     * exactamente lo que el reajuste viejo no hacía: el dinero entraba pero el producto
     * seguía figurando en el almacén.
     */
    private function agregarLinea(array $linea, string $origenTipo, Pago|Venta $origen): array
    {
        $cantidad = (int) $linea['cantidad'];
        $esServicio = ($linea['tipo'] ?? 'producto') === 'servicio';

        if ($esServicio && $origenTipo === 'venta') {
            throw new RuntimeException('Una venta de barra solo admite productos.');
        }

        $item = $esServicio
            ? Servicio::findOrFail($linea['id'])
            : Producto::findOrFail($linea['id']);

        $precio = $this->precioDeVenta($item, $esServicio);

        if ($origenTipo === 'pago') {
            $fila = ConsumoVisita::create([
                'visita_id' => $origen->visita_id,
                'producto_id' => $esServicio ? null : $item->id,
                'servicio_id' => $esServicio ? $item->id : null,
                'cantidad' => $cantidad,
                'precio_unitario' => $precio,
                'costo_unitario' => $esServicio ? null : $item->costo_unitario,
                'subtotal' => round($precio * $cantidad, 2),
                'estado' => 'entregado',
            ]);
            $referenciaKardex = 'consumo_visita';
        } else {
            $fila = VentaDetalle::create([
                'venta_id' => $origen->id,
                'producto_id' => $item->id,
                'cantidad' => $cantidad,
                'precio_unitario' => $precio,
                'costo_unitario' => $item->costo_unitario,
                'subtotal' => round($precio * $cantidad, 2),
            ]);
            $referenciaKardex = 'venta_detalle';
        }

        if (! $esServicio && $this->costoService->llevaStock($item)) {
            // Sin validar stock: la venta ya ocurrió en el mostrador, forzarla a cero
            // escondería el descuadre en vez de mostrarlo.
            $this->costoService->registrarSalida(
                $item,
                $cantidad,
                'consumo',
                $referenciaKardex,
                $fila->id,
                'Corrección de cobro: ítem que no se había registrado',
                false
            );
        }

        return [
            'accion' => 'agregar',
            'tipo' => $referenciaKardex,
            'id' => $fila->id,
            'nombre' => $item->nombre,
            'precio_unitario' => $precio,
            'cantidad_antes' => 0,
            'cantidad_despues' => $cantidad,
            'importe' => round($precio * $cantidad, 2),
        ];
    }

    /**
     * Las entradas se cobran a tarifa fija en la puerta (adulto S/10, niño S/5) sin mirar
     * el catálogo. El modal de reajuste tomaba el precio del catálogo y por eso podía
     * agregar una entrada a un importe distinto del que se cobró.
     */
    private function precioDeVenta(Producto|Servicio $item, bool $esServicio): float
    {
        if ($esServicio) {
            $nombre = mb_strtolower($item->nombre);

            if (str_contains($nombre, 'entrada') && str_contains($nombre, 'adulto')) {
                return self::TARIFA_ADULTO;
            }

            if (str_contains($nombre, 'entrada') && (str_contains($nombre, 'niñ') || str_contains($nombre, 'nin'))) {
                return self::TARIFA_NINO;
            }
        }

        return (float) $item->precio;
    }

    private function devolverAlKardex(ConsumoVisita|VentaDetalle $fila, string $referenciaTipo, int $unidades): void
    {
        $producto = Producto::find($fila->producto_id);

        if (! $producto || ! $this->costoService->llevaStock($producto)) {
            return;
        }

        $salida = $this->costoService->buscarSalida($referenciaTipo, $fila->id);

        if (! $salida) {
            // Línea anterior al kardex: esas unidades nunca se descontaron, así que
            // tampoco hay nada que devolver. Reponerlas inventaría stock.
            return;
        }

        $this->costoService->revertirUnidades(
            $salida,
            min($unidades, abs($salida->cantidad)),
            'Corrección de cobro: ítem retirado de la cuenta'
        );
    }

    private function nombreDeLinea(ConsumoVisita|VentaDetalle $fila): string
    {
        if ($fila instanceof VentaDetalle) {
            return $fila->producto->nombre ?? 'Producto';
        }

        return $fila->producto->nombre
            ?? $fila->servicio->nombre
            ?? $fila->descripcion
            ?? 'Cargo';
    }

    /**
     * Reparte el importe corregido entre efectivo y Yape.
     *
     * Parte del reparto que ya tenía el cobro y le suma (o resta) la diferencia por el
     * medio indicado. Si al final hay importe en los dos, el cobro pasa a ser mixto:
     * un cliente que pagó S/50 en Yape y añade S/10 en efectivo tiene un cobro mixto,
     * y esa es la única forma de que el arqueo del efectivo cuadre.
     *
     * @return array{0: float, 1: float}
     */
    private function repartirTotal(Pago|Venta $origen, float $delta, array $datos): array
    {
        $efectivo = (float) ($origen->monto_efectivo ?? 0);
        $yape = (float) ($origen->monto_yape ?? 0);

        // Los cobros no mixtos guardan el reparto en null; se reconstruye desde el medio.
        if ($efectivo == 0.0 && $yape == 0.0) {
            if ($origen->medio_pago === 'yape') {
                $yape = (float) $origen->monto_total;
            } else {
                $efectivo = (float) $origen->monto_total;
            }
        }

        if ($delta == 0.0) {
            return [round($efectivo, 2), round($yape, 2)];
        }

        $medio = $datos['medio_pago_delta'] ?? 'efectivo';

        if ($medio === 'mixto') {
            $efectivo += (float) ($datos['delta_efectivo'] ?? 0);
            $yape += (float) ($datos['delta_yape'] ?? 0);
        } elseif ($medio === 'yape') {
            $yape += $delta;
        } else {
            $efectivo += $delta;
        }

        if ($efectivo < -0.01 || $yape < -0.01) {
            throw new RuntimeException(
                'La devolución no cabe en el medio de pago elegido: el cliente no pagó '
                .'esa cantidad por esa vía.'
            );
        }

        return [round(max($efectivo, 0), 2), round(max($yape, 0), 2)];
    }

    private function medioDe(float $efectivo, float $yape): string
    {
        if ($efectivo > 0 && $yape > 0) {
            return 'mixto';
        }

        return $yape > 0 ? 'yape' : 'efectivo';
    }

    private function reescribirDocumento(Pago|Venta $origen, string $tipo, float $total, float $efectivo, float $yape): void
    {
        $medio = $this->medioDe($efectivo, $yape);

        $origen->update([
            'monto_total' => $total,
            'medio_pago' => $medio,
            // `pagos` deja el reparto en null cuando no es mixto; `ventas` tiene las
            // columnas NOT NULL con default 0, así que ahí siempre van los dos importes.
            'monto_efectivo' => $tipo === 'venta' ? $efectivo : ($medio === 'yape' ? null : $efectivo),
            'monto_yape' => $tipo === 'venta' ? $yape : ($medio === 'efectivo' ? null : $yape),
        ]);
    }

    /**
     * Deja UN movimiento por cobro con el importe corregido.
     *
     * Un pago mixto nace con dos filas (una de efectivo y otra de Yape); tras corregir se
     * conserva la primera y se retiran las demás, igual que hace el cambio de medio de
     * pago. Filtrando por `pago_id` esto solo alcanza a los movimientos de ESTE cobro.
     */
    private function reescribirMovimientos(Pago|Venta $origen, string $tipo, float $total, float $efectivo, float $yape): void
    {
        $columna = $tipo === 'pago' ? 'pago_id' : 'venta_id';
        $movimientos = MovimientoCaja::where($columna, $origen->id)->orderBy('id')->get();

        if ($movimientos->isEmpty()) {
            throw new RuntimeException(
                'Este cobro no tiene movimiento de caja asociado, así que corregirlo '
                .'descuadraría el arqueo. Revísalo con php artisan caja:diagnosticar.'
            );
        }

        $medio = $this->medioDe($efectivo, $yape);
        $principal = $movimientos->shift();

        $principal->update([
            'monto' => $total,
            'medio_pago' => $medio,
            'monto_efectivo' => $medio === 'yape' ? null : $efectivo,
            'monto_yape' => $medio === 'efectivo' ? null : $yape,
            'correcciones_count' => (int) $principal->correcciones_count + 1,
        ]);

        foreach ($movimientos as $sobrante) {
            $sobrante->delete();
        }
    }

    /**
     * Historial de un cobro, para mostrarlo desplegando su fila en el feed de caja.
     */
    public function historialDe(string $origenTipo, int $origenId)
    {
        return CorreccionCaja::with('usuario:id,name')
            ->where('origen_tipo', $origenTipo)
            ->where('origen_id', $origenId)
            ->orderBy('id')
            ->get();
    }
}
