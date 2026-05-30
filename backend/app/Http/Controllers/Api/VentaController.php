<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Venta;
use App\Models\VentaDetalle;
use App\Models\Inventario;
use App\Models\MovimientoCaja;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class VentaController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    /**
     * Procesar una venta directa de productos.
     */
    public function ventaDirecta(Request $request)
    {
        $request->validate([
            'items' => 'required|array|min:1',
            'items.*.producto_id' => 'required|exists:productos,id',
            'items.*.cantidad' => 'required|integer|min:1',
            'items.*.precio_unitario' => 'required|numeric|min:0',
            'medio_pago' => 'required|in:efectivo,yape,mixto',
            'monto_efectivo' => 'nullable|numeric|min:0',
            'monto_yape' => 'nullable|numeric|min:0',
            'cliente_id' => 'nullable|exists:clientes,id',
        ]);

        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
            return response()->json(['message' => 'Debe abrir caja antes de realizar ventas.'], 422);
        }

        return DB::transaction(function () use ($request, $caja) {
            $montoTotal = 0;
            foreach ($request->items as $item) {
                $montoTotal += $item['cantidad'] * $item['precio_unitario'];
            }

            if ($request->medio_pago === 'mixto') {
                $suma = (float)($request->monto_efectivo ?? 0) + (float)($request->monto_yape ?? 0);
                if (abs($suma - $montoTotal) > 0.01) {
                    throw new \Exception("La suma de efectivo y yape debe coincidir con el total de la venta (S/ " . number_format($montoTotal, 2) . ")");
                }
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
                VentaDetalle::create([
                    'venta_id' => $venta->id,
                    'producto_id' => $item['producto_id'],
                    'cantidad' => $item['cantidad'],
                    'precio_unitario' => $item['precio_unitario'],
                    'subtotal' => $subtotal,
                ]);

                // Descontar inventario si NO requiere preparación
                $producto = \App\Models\Producto::find($item['producto_id']);
                if ($producto && !$producto->requiere_preparacion) {
                    $inv = Inventario::where('producto_id', $item['producto_id'])->first();
                    if ($inv) {
                        if ($inv->stock_actual < $item['cantidad']) {
                            throw new \Exception("Stock insuficiente para el producto: " . $producto->nombre);
                        }
                        $inv->decrement('stock_actual', $item['cantidad']);
                    }
                }
            }

            // 3. Registrar Movimiento de Caja
            MovimientoCaja::create([
                'caja_id' => $caja->id,
                'venta_id' => $venta->id,
                'monto' => $montoTotal,
                'tipo' => 'ingreso',
                'descripcion' => "VENTA DIRECTA POS - ID: {$venta->id}",
                'medio_pago' => $request->medio_pago,
                'monto_efectivo' => $request->medio_pago === 'mixto'
                    ? (float)($request->monto_efectivo ?? 0)
                    : ($request->medio_pago === 'efectivo' ? $montoTotal : 0),
                'monto_yape' => $request->medio_pago === 'mixto'
                    ? (float)($request->monto_yape ?? 0)
                    : ($request->medio_pago === 'yape' ? $montoTotal : 0),
            ]);

            return response()->json([
                'message' => 'Venta realizada con éxito',
                'venta' => $venta->load('detalles.producto')
            ]);
        });
    }
}
