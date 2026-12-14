<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Compra;
use App\Models\CompraDetalle;
use App\Models\MovimientoCaja;
use App\Models\Producto;
use App\Models\Proveedor;
use App\Services\CajaService;
use App\Services\InventarioCostoService;
use App\Support\ImportesCaja;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Compras a proveedor: la única entrada de mercadería que conoce el precio pagado y, por
 * lo tanto, la única que puede mover el costo promedio de un producto.
 *
 * El proveedor factura en su presentación (2 cajas de 24 latas a S/60 la caja) y el
 * sistema deriva las unidades y el costo unitario. Se guardan las dos formas: la
 * presentación para poder cuadrar contra la factura, y las unidades porque es lo único que
 * el inventario sabe contar.
 */
class CompraController extends Controller
{
    protected $costoService;

    protected $cajaService;

    public function __construct(InventarioCostoService $costoService, CajaService $cajaService)
    {
        $this->costoService = $costoService;
        $this->cajaService = $cajaService;
    }

    public function index(Request $request)
    {
        $desde = $request->query('desde');
        $hasta = $request->query('hasta');

        $query = Compra::with(['proveedor', 'usuario:id,name,username', 'detalles.producto:id,nombre'])
            ->orderByDesc('fecha')
            ->orderByDesc('id');

        if ($desde) {
            $query->whereDate('fecha', '>=', $desde);
        }

        if ($hasta) {
            $query->whereDate('fecha', '<=', $hasta);
        }

        if ($request->filled('proveedor_id')) {
            $query->where('proveedor_id', $request->query('proveedor_id'));
        }

        $compras = $query->limit(200)->get();

        return response()->json([
            'compras' => $compras,
            // Las anuladas siguen listadas para que quede el rastro, pero no suman.
            'total_periodo' => round((float) $compras->whereNull('anulada_en')->sum('total'), 2),
            'cantidad' => $compras->count(),
        ]);
    }

    public function show($id)
    {
        $compra = Compra::with(['proveedor', 'usuario:id,name,username', 'detalles.producto:id,nombre', 'movimientoCaja'])
            ->findOrFail($id);

        return response()->json($compra);
    }

    public function store(Request $request)
    {
        $request->validate([
            'proveedor_id' => 'nullable|exists:proveedores,id',
            'fecha' => 'required|date',
            'documento' => 'nullable|string|max:255',
            'observacion' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.producto_id' => 'required|exists:productos,id',
            'items.*.presentacion' => 'required|in:unidad,paquete,caja',
            'items.*.unidades_por_paquete' => 'required|integer|min:1',
            'items.*.cantidad_paquetes' => 'required|integer|min:1',
            'items.*.precio_paquete' => 'required|numeric|min:0',
            'pagado_de_caja' => 'nullable|boolean',
            'medio_pago' => 'required_if:pagado_de_caja,true|nullable|in:efectivo,yape,mixto',
            'monto_efectivo' => 'nullable|min:0|'.ImportesCaja::REGLA,
            'monto_yape' => 'nullable|min:0|'.ImportesCaja::REGLA,
        ]);

        $pagadoDeCaja = $request->boolean('pagado_de_caja');
        $caja = null;

        if ($pagadoDeCaja) {
            $caja = $this->cajaService->getCajaActiva();
            if (! $caja) {
                return response()->json([
                    'message' => 'Debe abrir caja para registrar una compra pagada con dinero de caja. '
                        .'También puede desmarcar esa opción y registrar solo el ingreso de mercadería.',
                ], 422);
            }
        }

        return DB::transaction(function () use ($request, $pagadoDeCaja, $caja) {
            if ($caja && ! $this->cajaService->bloquearCajaAbierta($caja->id)) {
                return response()->json(['message' => 'La caja se cerró. La compra no se registró.'], 422);
            }

            $total = 0;
            $lineas = [];

            foreach ($request->items as $item) {
                $unidadesPorPaquete = (int) $item['unidades_por_paquete'];
                $cantidadPaquetes = (int) $item['cantidad_paquetes'];
                $precioPaquete = (float) $item['precio_paquete'];

                $cantidadUnidades = $cantidadPaquetes * $unidadesPorPaquete;
                $costoUnitario = $precioPaquete / $unidadesPorPaquete;
                $subtotal = $cantidadPaquetes * $precioPaquete;

                $total += $subtotal;
                $lineas[] = compact('item', 'unidadesPorPaquete', 'cantidadPaquetes', 'precioPaquete', 'cantidadUnidades', 'costoUnitario', 'subtotal');
            }

            $total = round($total, 2);

            if ($pagadoDeCaja && $request->medio_pago === 'mixto'
                && ! ImportesCaja::coincideDesglose($total, $request->monto_efectivo ?? 0, $request->monto_yape ?? 0)) {
                return response()->json(['message' => 'La suma de efectivo y Yape debe coincidir exactamente con el total de la compra.'], 422);
            }

            $compra = Compra::create([
                'proveedor_id' => $request->proveedor_id,
                'usuario_id' => $request->user()->id,
                'fecha' => $request->fecha,
                'documento' => $request->documento,
                'total' => $total,
                'pagado_de_caja' => $pagadoDeCaja,
                'observacion' => $request->observacion,
            ]);

            foreach ($lineas as $linea) {
                $producto = Producto::findOrFail($linea['item']['producto_id']);

                $detalle = CompraDetalle::create([
                    'compra_id' => $compra->id,
                    'producto_id' => $producto->id,
                    'presentacion' => $linea['item']['presentacion'],
                    'unidades_por_paquete' => $linea['unidadesPorPaquete'],
                    'cantidad_paquetes' => $linea['cantidadPaquetes'],
                    'precio_paquete' => $linea['precioPaquete'],
                    'cantidad_unidades' => $linea['cantidadUnidades'],
                    'costo_unitario' => round($linea['costoUnitario'], 4),
                    'subtotal' => round($linea['subtotal'], 2),
                ]);

                // Aquí es donde se recalcula el costo promedio ponderado del producto.
                $this->costoService->registrarEntrada(
                    $producto,
                    $linea['cantidadUnidades'],
                    round($linea['costoUnitario'], 4),
                    'compra',
                    'compra_detalle',
                    $detalle->id,
                    "Compra #{$compra->id}"
                );

                // Recordar la presentación para prellenar la próxima compra.
                if ($linea['unidadesPorPaquete'] > 1) {
                    $producto->update(['unidades_por_paquete' => $linea['unidadesPorPaquete']]);
                }
            }

            if ($pagadoDeCaja) {
                $this->registrarEgresoDeCaja($compra, $caja, $request, $total);
            }

            return response()->json([
                'message' => 'Compra registrada correctamente',
                'compra' => $compra->load(['proveedor', 'detalles.producto:id,nombre']),
            ], 201);
        });
    }

    /**
     * Anula una compra: descuenta sus unidades del stock y quita su aporte al costo
     * promedio, dejando intacto el valor del inventario restante.
     *
     * Se exige que el producto tenga hoy al menos tantas unidades como trajo la compra.
     * No es lo mismo que exigir que sigan estas unidades concretas —el stock es un saldo,
     * no lotes identificables—, pero es la condición que impide dejar existencias en
     * negativo y hace que la resta del promedio sea aritméticamente consistente.
     *
     * Lo que la anulación NO deshace: el costo que ya se congeló en las ventas anteriores.
     * Eso es deliberado; esas ventas ocurrieron con la información que había entonces y
     * reescribirlas cambiaría la utilidad de un período ya reportado.
     */
    public function destroy($id)
    {
        $compra = Compra::with('detalles')->findOrFail($id);

        if ($compra->estaAnulada()) {
            return response()->json(['message' => 'Esta compra ya estaba anulada.'], 422);
        }

        foreach ($compra->detalles as $detalle) {
            $stock = (int) (\App\Models\Inventario::where('producto_id', $detalle->producto_id)->value('stock_actual') ?? 0);

            if ($stock < $detalle->cantidad_unidades) {
                $nombre = Producto::find($detalle->producto_id)?->nombre ?? 'el producto';

                return response()->json([
                    'message' => "No se puede anular: quedan {$stock} unidades de {$nombre} y esta compra trajo "
                        ."{$detalle->cantidad_unidades}. Registra un ajuste de inventario con el motivo correspondiente.",
                ], 422);
            }
        }

        // Si la compra salió de caja hay que devolver el dinero, y para eso hace falta un
        // turno abierto donde anotarlo. Antes esta condición vivía dentro de la
        // transacción como `if ($movimiento && $cajaActiva)`: sin caja abierta no entraba,
        // la devolución no se registraba, la compra se anulaba igual y la respuesta era un
        // 200. El dinero salía del arqueo y no volvía nunca.
        $egreso = $compra->pagado_de_caja
            ? MovimientoCaja::where('compra_id', $compra->id)->where('tipo', 'egreso')->first()
            : null;
        $caja = $egreso ? $this->cajaService->getCajaActiva() : null;
        if ($egreso && ! $caja) {
            return response()->json([
                'message' => 'Esta compra se pagó con dinero de caja. Abre caja antes de anularla, '
                    .'para que la devolución quede registrada en un turno.',
            ], 422);
        }

        return DB::transaction(function () use ($compra, $egreso, $caja) {
            $turno = $caja ? $this->cajaService->bloquearCajaAbierta($caja->id) : null;
            if ($egreso && ! $turno) {
                return response()->json([
                    'message' => 'La caja se cerró. La compra no se anuló y la devolución no se registró.',
                ], 422);
            }

            $compra = Compra::with('detalles')->whereKey($compra->id)->lockForUpdate()->firstOrFail();
            if ($compra->estaAnulada()) {
                return response()->json(['message' => 'Esta compra ya estaba anulada.'], 422);
            }

            foreach ($compra->detalles as $detalle) {
                $producto = Producto::findOrFail($detalle->producto_id);

                $this->costoService->descontarDelPromedio(
                    $producto,
                    (int) $detalle->cantidad_unidades,
                    (float) $detalle->costo_unitario
                );

                $this->costoService->registrarSalida(
                    $producto,
                    (int) $detalle->cantidad_unidades,
                    'ajuste',
                    'compra_detalle',
                    $detalle->id,
                    "Anulación de la compra #{$compra->id}",
                    false
                );
            }

            // El egreso de caja se revierte con un ingreso, no borrando el movimiento: el
            // saldo de caja se calcula sumando movimientos_caja y borrar filas dejaría el
            // arqueo del turno sin explicación.
            if ($egreso && $turno) {
                MovimientoCaja::create([
                    'caja_id' => $turno->id,
                    'usuario_id' => auth('web')->id() ?? auth()->id(),
                    'compra_id' => $compra->id,
                    'monto' => $egreso->monto,
                    'tipo' => 'ingreso',
                    'descripcion' => "DEVOLUCION POR ANULACION DE COMPRA #{$compra->id}",
                    'medio_pago' => $egreso->medio_pago,
                    'monto_efectivo' => $egreso->monto_efectivo,
                    'monto_yape' => $egreso->monto_yape,
                ]);
            }

            $compra->update(['anulada_en' => now()]);

            return response()->json(['message' => 'Compra anulada y stock revertido.']);
        });
    }

    /** Productos que todavía no tienen costo cargado: sin ellos la ganancia es incompleta. */
    public function costosPendientes()
    {
        $productos = Producto::with('inventario')
            ->whereNull('costo_unitario')
            ->where('requiere_preparacion', false)
            // El ropero primero: son la mayor parte de las unidades sin costear y donde
            // está el dinero inmovilizado.
            ->orderByDesc('es_alquiler')
            ->orderBy('nombre')
            ->get()
            ->map(fn ($p) => [
                'id' => $p->id,
                'nombre' => $p->nombre,
                'categoria' => $p->categoria,
                'precio' => (float) $p->precio,
                'stock_actual' => (int) ($p->inventario?->stock_actual ?? 0),
                // Una prenda de ropero se costea por lo que cuesta comprarla, no por lo que
                // se cobra por prestarla. Sin esta marca en la pantalla, quien carga los
                // costos escribe la tarifa de préstamo y el valor del ropero sale tan
                // ficticio como la ganancia que este cambio vino a arreglar.
                'es_alquiler' => $p->esAlquiler(),
            ]);

        return response()->json($productos);
    }

    /**
     * Carga inicial de costos. Registra un movimiento `inicial` por producto para que el
     * kardex explique de dónde salió el costo y no aparezca de la nada.
     */
    public function guardarCostosPendientes(Request $request)
    {
        $request->validate([
            'costos' => 'required|array|min:1',
            'costos.*.producto_id' => 'required|exists:productos,id',
            'costos.*.costo_unitario' => 'required|numeric|min:0',
        ]);

        return DB::transaction(function () use ($request) {
            $actualizados = 0;

            foreach ($request->costos as $fila) {
                $producto = Producto::findOrFail($fila['producto_id']);
                $producto->update(['costo_unitario' => round((float) $fila['costo_unitario'], 4)]);

                \App\Models\MovimientoInventario::create([
                    'producto_id' => $producto->id,
                    'tipo' => 'inicial',
                    'cantidad' => 0,
                    'costo_unitario' => round((float) $fila['costo_unitario'], 4),
                    'stock_resultante' => (int) ($producto->inventario?->stock_actual ?? 0),
                    'usuario_id' => auth('web')->id() ?? auth()->id(),
                    'motivo' => 'Carga inicial de costo',
                ]);

                $actualizados++;
            }

            return response()->json([
                'message' => "Se guardaron {$actualizados} costos.",
                'actualizados' => $actualizados,
            ]);
        });
    }

    public function proveedores()
    {
        return response()->json(Proveedor::where('activo', true)->orderBy('nombre')->get());
    }

    public function guardarProveedor(Request $request)
    {
        $request->validate([
            'nombre' => 'required|string|max:255',
            'ruc' => 'nullable|string|max:20',
            'telefono' => 'nullable|string|max:30',
        ]);

        $proveedor = Proveedor::create($request->only(['nombre', 'ruc', 'telefono']));

        return response()->json($proveedor, 201);
    }

    private function registrarEgresoDeCaja(Compra $compra, $caja, Request $request, float $total): void
    {
        $medio = $request->medio_pago ?? 'efectivo';

        MovimientoCaja::create([
            'caja_id' => $caja->id,
            'usuario_id' => auth('web')->id() ?? auth()->id(),
            // Esta marca es la que impide contar el costo dos veces en el reporte de
            // ganancias: el egreso sale de caja, pero no es gasto del período.
            'compra_id' => $compra->id,
            'monto' => $total,
            'tipo' => 'egreso',
            'descripcion' => 'COMPRA DE MERCADERIA #'.$compra->id
                .($compra->proveedor_id ? ' - '.optional($compra->proveedor)->nombre : ''),
            'medio_pago' => $medio,
            'monto_efectivo' => $medio === 'mixto'
                ? (float) ($request->monto_efectivo ?? 0)
                : ($medio === 'efectivo' ? $total : 0),
            'monto_yape' => $medio === 'mixto'
                ? (float) ($request->monto_yape ?? 0)
                : ($medio === 'yape' ? $total : 0),
        ]);
    }
}
