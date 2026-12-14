<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MovimientoCaja;
use App\Models\Venta;
use App\Models\VentaDetalle;
use App\Services\CajaService;
use App\Services\InventarioCostoService;
use App\Support\ImportesCaja;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class VentaController extends Controller
{
    protected $cajaService;

    protected $costoService;

    public function __construct(CajaService $cajaService, InventarioCostoService $costoService)
    {
        $this->cajaService = $cajaService;
        $this->costoService = $costoService;
    }

    /**
     * Procesar una venta directa de productos.
     */
    public function ventaDirecta(Request $request)
    {
        $reglaDesglose = $request->input('medio_pago') === 'mixto' ? ImportesCaja::REGLA : 'numeric';
        $request->validate([
            'items' => 'required|array|min:1',
            'items.*.producto_id' => 'required|exists:productos,id',
            'items.*.cantidad' => 'required|integer|min:1',
            'items.*.precio_unitario' => 'required|numeric|min:0',
            'medio_pago' => 'required|in:efectivo,yape,mixto',
            'monto_efectivo' => 'nullable|min:0|'.$reglaDesglose,
            'monto_yape' => 'nullable|min:0|'.$reglaDesglose,
            'cliente_id' => 'nullable|exists:clientes,id',
        ]);

        $caja = $this->cajaService->getCajaActiva();
        if (! $caja) {
            return response()->json(['message' => 'Debe abrir caja antes de realizar ventas.'], 422);
        }

        return DB::transaction(function () use ($request, $caja) {
            if (! $this->cajaService->bloquearCajaAbierta($caja->id)) {
                return response()->json(['message' => 'La caja se cerró. La venta no se registró.'], 422);
            }

            $montoTotal = 0;
            foreach ($request->items as $item) {
                $montoTotal += $item['cantidad'] * $item['precio_unitario'];
            }

            if ($request->medio_pago === 'mixto'
                && ! ImportesCaja::coincideDesglose(round($montoTotal, 2), $request->monto_efectivo ?? 0, $request->monto_yape ?? 0)) {
                return response()->json(['message' => 'La suma de efectivo y Yape debe coincidir exactamente con el total de la venta.'], 422);
            }

            // 1. Crear la Venta
            $venta = Venta::create([
                'caja_id' => $caja->id,
                'cliente_id' => $request->cliente_id,
                'usuario_id' => $request->user()->id,
                'monto_total' => $montoTotal,
                'monto_efectivo' => $request->medio_pago === 'mixto' ? ($request->monto_efectivo ?? 0) : ($request->medio_pago === 'efectivo' ? $montoTotal : 0),
                'monto_yape' => $request->medio_pago === 'mixto' ? ($request->monto_yape ?? 0) : ($request->medio_pago === 'yape' ? $montoTotal : 0),
                'medio_pago' => $request->medio_pago,
            ]);

            // 2. Crear detalles y actualizar inventario
            foreach ($request->items as $item) {
                $subtotal = $item['cantidad'] * $item['precio_unitario'];
                $producto = \App\Models\Producto::find($item['producto_id']);

                $detalle = VentaDetalle::create([
                    'venta_id' => $venta->id,
                    'producto_id' => $item['producto_id'],
                    'cantidad' => $item['cantidad'],
                    'precio_unitario' => $item['precio_unitario'],
                    // Costo congelado: el reporte de ganancias lee este valor y no el
                    // vigente, para que la utilidad de un periodo cerrado no se mueva
                    // cuando el proveedor suba de precio.
                    'costo_unitario' => $producto?->costo_unitario,
                    'subtotal' => $subtotal,
                ]);

                // Los productos de preparación no llevan existencias (stock infinito),
                // así que salen del kardex pero igual se les congela el costo arriba.
                if ($producto && $this->costoService->llevaStock($producto)) {
                    $this->costoService->registrarSalida(
                        $producto,
                        (int) $item['cantidad'],
                        'venta',
                        'venta_detalle',
                        $detalle->id,
                        "Venta directa POS - ID: {$venta->id}"
                    );
                }
            }

            // 3. Registrar Movimiento de Caja
            MovimientoCaja::create([
                'caja_id' => $caja->id,
                'usuario_id' => $request->user()?->id,
                'venta_id' => $venta->id,
                'monto' => $montoTotal,
                'tipo' => 'ingreso',
                'descripcion' => "VENTA DIRECTA POS - ID: {$venta->id}",
                'medio_pago' => $request->medio_pago,
                'monto_efectivo' => $request->medio_pago === 'mixto'
                    ? (float) ($request->monto_efectivo ?? 0)
                    : ($request->medio_pago === 'efectivo' ? $montoTotal : 0),
                'monto_yape' => $request->medio_pago === 'mixto'
                    ? (float) ($request->monto_yape ?? 0)
                    : ($request->medio_pago === 'yape' ? $montoTotal : 0),
            ]);

            return response()->json([
                'message' => 'Venta realizada con éxito',
                'venta' => $venta->load('detalles.producto'),
            ]);
        });
    }
}
