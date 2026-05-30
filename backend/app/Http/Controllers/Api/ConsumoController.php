<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Visita;
use App\Models\Producto;
use App\Models\Servicio;
use App\Models\ConsumoVisita;
use App\Models\Inventario;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ConsumoController extends Controller
{
    /**
     * Listar consumos de una visita
     */
    public function index($visitaId)
    {
        $consumos = ConsumoVisita::with(['producto', 'servicio'])
            ->where('visita_id', $visitaId)
            ->get();
        return response()->json($consumos);
    }

    /**
     * Agregar un consumo (producto o servicio) a una visita
     */
    public function store(Request $request)
    {
        $request->validate([
            'visita_id' => 'required|exists:visitas,id',
            'producto_id' => 'nullable|exists:productos,id',
            'servicio_id' => 'nullable|exists:servicios,id',
            'cantidad' => 'required|integer|min:1',
        ]);

        $visita = Visita::findOrFail($request->visita_id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'No se pueden agregar consumos a una visita finalizada'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $precio = 0;
            
            if ($request->producto_id) {
                $producto = Producto::findOrFail($request->producto_id);
                $precio = $producto->precio;
                
                // Validar y descontar stock si NO requiere preparación (stock infinito para preparados)
                if (!$producto->requiere_preparacion) {
                    $inventario = Inventario::where('producto_id', $producto->id)->lockForUpdate()->first();
                    if (!$inventario || $inventario->stock_actual < $request->cantidad) {
                        throw new \Exception('Stock insuficiente para el producto: ' . $producto->nombre);
                    }
                    $inventario->decrement('stock_actual', $request->cantidad);
                }
            } elseif ($request->servicio_id) {
                $servicio = Servicio::findOrFail($request->servicio_id);
                $precio = $servicio->precio;
            } else {
                return response()->json(['message' => 'Debe especificar un producto o servicio'], 422);
            }

            $consumo = ConsumoVisita::create([
                'visita_id' => $visita->id,
                'producto_id' => $request->producto_id,
                'servicio_id' => $request->servicio_id,
                'cantidad' => $request->cantidad,
                'precio_unitario' => $precio,
                'subtotal' => $precio * $request->cantidad,
                'estado' => ($request->producto_id && Producto::find($request->producto_id)->requiere_preparacion) ? 'pendiente' : 'entregado',
            ]);

            // SI ES UN PRODUCTO DE CATEGORÍA ALQUILER, REGISTRARLO EN LA TABLA DE ALQUILERES
            if ($request->producto_id) {
                $producto = \App\Models\Producto::find($request->producto_id);
                if ($producto && strcasecmp($producto->categoria, 'Alquiler') === 0) {
                    \App\Models\Alquiler::create([
                        'cliente_id' => $visita->cliente_id,
                        'visita_id' => $visita->id,
                        'producto_id' => $producto->id,
                        'cantidad' => $request->cantidad,
                        'precio_unitario' => $precio,
                        'estado' => 'en uso',
                    ]);
                }
            }

            return response()->json([
                'message' => 'Consumo agregado correctamente',
                'consumo' => $consumo
            ], 201);
        });
    }

    /**
     * Eliminar un consumo (devuelve stock si es producto)
     */
    public function destroy($id)
    {
        $consumo = ConsumoVisita::findOrFail($id);
        
        if ($consumo->visita->estado !== 'activo') {
            return response()->json(['message' => 'No se pueden modificar consumos de visitas finalizadas'], 422);
        }

        $visitaReal = DB::transaction(function () use ($consumo) {
            if ($consumo->producto_id && !$consumo->producto->requiere_preparacion) {
                Inventario::where('producto_id', $consumo->producto_id)
                    ->increment('stock_actual', $consumo->cantidad);
            }

            if ($consumo->producto_id) {
                $producto = \App\Models\Producto::find($consumo->producto_id);
                if ($producto && strcasecmp($producto->categoria, 'Alquiler') === 0) {
                    $alquiler = \App\Models\Alquiler::where('visita_id', $consumo->visita_id)
                        ->where('producto_id', $consumo->producto_id)
                        ->where('estado', 'en uso')
                        ->first();
                    if ($alquiler) {
                        $alquiler->delete();
                    }
                }
            }

            if ($consumo->servicio_id) {
                $servicio = \App\Models\Servicio::find($consumo->servicio_id);
                if ($servicio && strcasecmp($servicio->nombre, 'Multa Llave Perdida') === 0) {
                    if (preg_match('/N°\s+(\d+)/', $consumo->descripcion, $matches)) {
                        $numeroLlave = (int) $matches[1];
                        $llave = \App\Models\Llave::where('numero', $numeroLlave)->first();
                        if ($llave && $llave->estado === 'perdido') {
                            $llave->update(['estado' => 'en uso']);
                        }
                    }
                }
            }

            $visita = $consumo->visita;
            $consumo->delete();
            return $visita;
        });

        return response()->json([
            'message' => 'Consumo eliminado',
            'visita' => $visitaReal->refresh()
                ->load(['llaves', 'cliente'])
                ->loadSum('consumos', 'subtotal')
                ->loadSum('pagos', 'monto_total')
        ]);
    }

    /**
     * Registrar una multa o cargo por rotura
     */
    public function registrarMulta(Request $request)
    {
        $request->validate([
            'visita_id' => 'required|exists:visitas,id',
            'monto' => 'required|numeric|min:0',
            'descripcion' => 'required|string|max:255',
        ]);

        $visita = Visita::findOrFail($request->visita_id);
        
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'No se pueden agregar cargos a una visita finalizada'], 422);
        }

        $consumo = ConsumoVisita::create([
            'visita_id' => $visita->id,
            'producto_id' => null,
            'servicio_id' => null,
            'cantidad' => 1,
            'precio_unitario' => $request->monto,
            'subtotal' => $request->monto,
            'descripcion' => 'MULTA/ROTURA: ' . strtoupper($request->descripcion),
            'estado' => 'entregado'
        ]);

        return response()->json([
            'message' => 'Cargo por rotura registrado correctamente',
            'consumo' => $consumo
        ], 201);
    }

    /**
     * Marcar un consumo como entregado
     */
    public function entregar($id)
    {
        $consumo = ConsumoVisita::findOrFail($id);
        $consumo->update(['estado' => 'entregado']);
        
        return response()->json(['message' => 'Pedido entregado correctamente']);
    }

    /**
     * Iniciar el temporizador de un servicio
     */
    public function iniciarTimer($id)
    {
        $consumo = ConsumoVisita::findOrFail($id);
        
        if ($consumo->inicio_tiempo) {
            return response()->json(['message' => 'El temporizador ya ha sido iniciado'], 422);
        }

        $consumo->update(['inicio_tiempo' => now()]);
        
        return response()->json([
            'message' => 'Temporizador iniciado correctamente',
            'inicio_tiempo' => $consumo->inicio_tiempo
        ]);
    }

    /**
     * Listar pedidos pendientes de barra/cocina
     */
    public function pendientes()
    {
        $pendientes = ConsumoVisita::with(['producto', 'servicio', 'visita.cliente', 'visita.llaves'])
            ->where('estado', 'pendiente')
            ->whereHas('visita', function($q) {
                $q->where('estado', 'activo');
            })
            ->where(function($q) {
                $q->whereNotNull('producto_id')
                  ->orWhereHas('servicio', function($sq) {
                      $sq->where('control_tiempo', false);
                  });
            })
            ->orderBy('created_at', 'asc')
            ->get();
            
        return response()->json($pendientes);
    }
}
