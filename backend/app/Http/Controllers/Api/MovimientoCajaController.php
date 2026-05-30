<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MovimientoCaja;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MovimientoCajaController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    public function index()
    {
        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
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
            
            $items = $visita->consumos->map(function($c) {
                return [
                    'id' => $c->id,
                    'nombre' => $c->producto->nombre ?? $c->servicio->nombre ?? $c->descripcion,
                    'precio' => (float)$c->precio_unitario,
                    'cantidad' => (float)$c->cantidad,
                    'tipo' => 'consumo'
                ];
            });

            // Agregar entradas si existen
            if ($visita->cantidad_adultos > 0) {
                $items->push([
                    'id' => 'adulto_' . $visita->id,
                    'nombre' => 'Entrada Adulto',
                    'precio' => 10.00, // TODO: Get from service price constant if possible
                    'cantidad' => $visita->cantidad_adultos,
                    'tipo' => 'entrada'
                ]);
            }
            if ($visita->cantidad_ninos > 0) {
                $items->push([
                    'id' => 'nino_' . $visita->id,
                    'nombre' => 'Entrada Niño',
                    'precio' => 5.00,
                    'cantidad' => $visita->cantidad_ninos,
                    'tipo' => 'entrada'
                ]);
            }

            return response()->json($items);
        }

        if ($tipo === 'venta') {
            $venta = \App\Models\Venta::with(['detalles.producto', 'detalles.servicio'])->findOrFail($id);
            $items = $venta->detalles->map(function($d) {
                return [
                    'id' => $d->id,
                    'nombre' => $d->producto->nombre ?? $d->servicio->nombre,
                    'precio' => (float)$d->precio_unitario,
                    'cantidad' => (float)$d->cantidad,
                    'tipo' => 'venta_detalle'
                ];
            });
            return response()->json($items);
        }

        return response()->json(['message' => 'Tipo de origen no soportado'], 400);
    }

    public function store(Request $request)
    {
        $request->validate([
            'monto' => 'required|numeric',
            'tipo' => 'required|in:ingreso,egreso',
            'descripcion' => 'required|string',
            'medio_pago' => 'nullable|string',
            'monto_efectivo' => 'nullable|numeric',
            'monto_yape' => 'nullable|numeric',
            'items_reajuste' => 'nullable|array'
        ]);

        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
            return response()->json(['message' => 'Caja cerrada'], 400);
        }

        // Validar que la suma coincida si es mixto
        if ($request->medio_pago === 'mixto') {
            $suma = (float)$request->monto_efectivo + (float)$request->monto_yape;
            if (abs($suma - (float)$request->monto) > 0.01) {
                return response()->json(['message' => 'La suma de efectivo y yape debe coincidir con el monto total'], 422);
            }
        }

        return DB::transaction(function() use ($request, $caja) {
            $movimiento = $caja->movimientos()->create([
                'monto' => $request->monto,
                'tipo' => $request->tipo,
                'descripcion' => $request->descripcion,
                'medio_pago' => $request->medio_pago ?? 'efectivo',
                'monto_efectivo' => $request->monto_efectivo,
                'monto_yape' => $request->monto_yape,
            ]);

            // Procesar anulaciones de ítems si es Reajuste tipo Descontar
            if ($request->tipo === 'egreso' && $request->has('items_reajuste')) {
                foreach ($request->items_reajuste as $item) {
                    if ($item['tipo'] === 'consumo') {
                        $consumo = \App\Models\ConsumoVisita::find($item['id']);
                        if ($consumo) {
                            // Devolver stock si es producto
                            if ($consumo->producto_id) {
                                \App\Models\Producto::where('id', $consumo->producto_id)->increment('stock', $item['cantidad']);
                            }
                            $consumo->delete();
                        }
                    } elseif ($item['tipo'] === 'venta_detalle') {
                        $detalle = \App\Models\VentaDetalle::find($item['id']);
                        if ($detalle) {
                            // Devolver stock
                            if ($detalle->producto_id) {
                                \App\Models\Producto::where('id', $detalle->producto_id)->increment('stock', $item['cantidad']);
                            }
                            // NOTA: No decrementamos el total de la venta original para no duplicar el descuento en el balance de caja,
                            // ya que este reajuste ya se registra como un movimiento de egreso por separado.
                            $detalle->delete();
                        }
                    } elseif ($item['tipo'] === 'entrada') {
                        // El ID viene como 'adulto_ID' o 'nino_ID'
                        $parts = explode('_', $item['id']);
                        if (count($parts) >= 2) {
                            $tipoEntrada = $parts[0]; // adulto o nino
                            $visitaId = $parts[1];
                            
                            $visita = \App\Models\Visita::find($visitaId);
                            if ($visita) {
                                if ($tipoEntrada === 'adulto') {
                                    $visita->decrement('cantidad_adultos', (int)$item['cantidad']);
                                } else {
                                    $visita->decrement('cantidad_ninos', (int)$item['cantidad']);
                                }
                            }
                        }
                    }
                }
            }

            return $movimiento;
        });
    }

    public function update(Request $request, $id)
    {
        $request->validate([
            'monto' => 'required|numeric|min:0.01',
            'tipo' => 'required|in:ingreso,egreso',
            'descripcion' => 'required|string|max:255',
            'medio_pago' => 'required|in:efectivo,yape,transferencia,mixto',
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric',
        ]);

        $movimiento = MovimientoCaja::findOrFail($id);

        if ($movimiento->caja->estado !== 'abierta') {
            return response()->json(['message' => 'No se puede editar movimientos de una caja cerrada'], 400);
        }

        // Validar que la suma coincida si es mixto
        if ($request->medio_pago === 'mixto') {
            $suma = (float)$request->monto_efectivo + (float)$request->monto_yape;
            if (abs($suma - (float)$request->monto) > 0.01) {
                return response()->json(['message' => 'La suma de efectivo y yape debe coincidir con el monto total'], 422);
            }
        }

        $movimiento->update([
            'monto' => $request->monto,
            'tipo' => $request->tipo,
            'descripcion' => $request->descripcion,
            'medio_pago' => $request->medio_pago,
            'monto_efectivo' => $request->monto_efectivo,
            'monto_yape' => $request->monto_yape,
        ]);

        return response()->json([
            'message' => 'Movimiento actualizado correctamente',
            'movimiento' => $movimiento
        ]);
    }

    public function cambioMetodoPago(Request $request)
    {
        $request->validate([
            'origen_tipo' => 'required|in:pago,venta,manual',
            'origen_id' => 'required|integer',
            'medio_pago' => 'required|in:efectivo,yape,mixto',
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric',
        ]);

        return DB::transaction(function () use ($request) {
            $montoTotal = 0;
            $movimiento = null;

            if ($request->origen_tipo === 'pago') {
                $pago = \App\Models\Pago::findOrFail($request->origen_id);
                $montoTotal = $pago->monto_total;

                // Validate sum
                if ($request->medio_pago === 'mixto') {
                    $suma = (float)$request->monto_efectivo + (float)$request->monto_yape;
                    if (abs($suma - (float)$montoTotal) > 0.01) {
                        return response()->json(['message' => 'La suma de efectivo y yape debe coincidir con el monto total'], 422);
                    }
                }

                $pagoEfectivo = 0;
                $pagoYape = 0;
                if ($request->medio_pago === 'efectivo') {
                    $pagoEfectivo = $montoTotal;
                } elseif ($request->medio_pago === 'yape') {
                    $pagoYape = $montoTotal;
                } elseif ($request->medio_pago === 'mixto') {
                    $pagoEfectivo = (float)$request->monto_efectivo;
                    $pagoYape = (float)$request->monto_yape;
                }

                $pago->update([
                    'medio_pago' => $request->medio_pago,
                    'monto_efectivo' => $pagoEfectivo,
                    'monto_yape' => $pagoYape,
                ]);

                // Find corresponding movimiento(s) - could be 1 or 2 rows if originally mixto
                $movimiento = MovimientoCaja::where('caja_id', $pago->caja_id)
                    ->where('tipo', 'ingreso')
                    ->where(function($q) {
                        $q->where('descripcion', 'like', 'Pago de %')
                          ->orWhere('descripcion', 'like', 'PAGO INICIAL:%');
                    })
                    ->whereRaw('ABS(TIMESTAMPDIFF(SECOND, created_at, ?)) < 120', [$pago->created_at])
                    ->first();

            } elseif ($request->origen_tipo === 'venta') {
                $venta = \App\Models\Venta::findOrFail($request->origen_id);
                $montoTotal = $venta->monto_total;

                if ($request->medio_pago === 'mixto') {
                    $suma = (float)$request->monto_efectivo + (float)$request->monto_yape;
                    if (abs($suma - (float)$montoTotal) > 0.01) {
                        return response()->json(['message' => 'La suma no coincide con el total'], 422);
                    }
                }

                $ventaEfectivo = 0;
                $ventaYape = 0;
                if ($request->medio_pago === 'efectivo') {
                    $ventaEfectivo = $montoTotal;
                } elseif ($request->medio_pago === 'yape') {
                    $ventaYape = $montoTotal;
                } elseif ($request->medio_pago === 'mixto') {
                    $ventaEfectivo = (float)$request->monto_efectivo;
                    $ventaYape = (float)$request->monto_yape;
                }

                $venta->update([
                    'medio_pago' => $request->medio_pago,
                    'monto_efectivo' => $ventaEfectivo,
                    'monto_yape' => $ventaYape,
                ]);

                // Find corresponding movimiento
                $movimiento = MovimientoCaja::where('caja_id', $venta->caja_id)
                    ->where('descripcion', "VENTA DIRECTA POS - ID: {$venta->id}")
                    ->first();

            } elseif ($request->origen_tipo === 'manual') {
                $movimiento = MovimientoCaja::findOrFail($request->origen_id);
                $montoTotal = $movimiento->monto;

                if ($request->medio_pago === 'mixto') {
                    $suma = (float)$request->monto_efectivo + (float)$request->monto_yape;
                    if (abs($suma - (float)$montoTotal) > 0.01) {
                        return response()->json(['message' => 'La suma no coincide'], 422);
                    }
                }
            }

            if ($movimiento) {
                // Determine the original description to handle mixto updates cleanly.
                // Note: The original payment could have inserted up to two separate movements if it was mixto,
                // but the current implementation mostly creates just ONE for the new payment, or updates an existing one.
                // To keep the balance strictly correct, we simply UPDATE the primary movement matching the transaction.
                // If it was originally mixto and inserted two distinct entries, this could leave an orphaned entry,
                // BUT the backend standard implementation since very recently puts everything in ONE `MovimientoCaja` using `medio_pago='mixto'`!
                // Except PagoController which creates 2 movements for mixto...
                // So if it's changing FROM mixto, we must delete the extra movement.
                // But generally, the simplest and most robust approach is:
                // Just update the first matching one, and update its amounts/type.
                
                $montoEfectivo = null;
                $montoYape = null;

                if ($request->medio_pago === 'mixto') {
                    $montoEfectivo = $request->monto_efectivo;
                    $montoYape = $request->monto_yape;
                } elseif ($request->medio_pago === 'efectivo') {
                    $montoEfectivo = $montoTotal;
                    $montoYape = null;
                } elseif ($request->medio_pago === 'yape') {
                    $montoEfectivo = null;
                    $montoYape = $montoTotal;
                }

                $movimiento->update([
                    'medio_pago' => $request->medio_pago,
                    'monto_efectivo' => $montoEfectivo,
                    'monto_yape' => $montoYape,
                    'monto' => $montoTotal // Ensure it holds the total
                ]);


                // To fix the PagoController multiple movement bug where it created 2 rows for mixto:
                if ($request->origen_tipo === 'pago') {
                    // Try to delete any duplicate related to this payment (e.g. the second part of a mixto payment)
                    MovimientoCaja::where('caja_id', $movimiento->caja_id)
                        ->where('tipo', 'ingreso')
                        ->where(function($q) {
                            $q->where('descripcion', 'like', 'Pago de %')
                              ->orWhere('descripcion', 'like', 'PAGO INICIAL:%');
                        })
                        ->where('id', '!=', $movimiento->id)
                        ->whereRaw('ABS(TIMESTAMPDIFF(SECOND, created_at, ?)) < 120', [$movimiento->created_at])
                        ->delete();
                }
            }

            return response()->json(['message' => 'Método de pago actualizado correctamente']);
        });
    }

    public function destroy($id)
    {
        $movimiento = MovimientoCaja::findOrFail($id);

        if ($movimiento->caja->estado !== 'abierta') {
            return response()->json(['message' => 'No se puede eliminar movimientos de una caja cerrada'], 400);
        }

        $movimiento->delete();

        return response()->json([
            'message' => 'Movimiento eliminado correctamente'
        ]);
    }
}
