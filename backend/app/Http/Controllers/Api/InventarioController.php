<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Producto;
use App\Models\Inventario;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventarioController extends Controller
{
    /**
     * Listar productos con su stock
     */
    public function index()
    {
        $productos = Producto::with('inventario')->get()->map(function($p) {
            $p->tipo = $p->es_alquiler ? 'alquiler' : 'venta';
            return $p;
        });

        $servicios = \App\Models\Servicio::all()->map(function($s) {
            $s->tipo = 'servicio';
            // Mocking inventario structure for frontend compatibility
            $s->inventario = ['stock_actual' => 'N/A', 'stock_minimo' => 0];
            return $s;
        });

        return response()->json($productos->concat($servicios));
    }

    /**
     * Crear nuevo producto e inicializar stock
     */
    public function store(Request $request)
    {
        $request->validate([
            'tipo' => 'required|in:venta,alquiler,servicio',
            'nombre' => 'required|string|max:255',
            'precio' => 'required|numeric|min:0',
            'stock_inicial' => 'required_if:tipo,venta,alquiler|integer|min:0',
            'duracion_minutos' => 'required_if:tipo,servicio|integer|min:0',
            'categoria' => 'nullable|string',
            'requiere_preparacion' => 'nullable|boolean',
        ]);

        return DB::transaction(function () use ($request) {
            if ($request->tipo === 'servicio') {
                $item = \App\Models\Servicio::create([
                    'nombre' => $request->nombre,
                    'descripcion' => $request->descripcion,
                    'precio' => $request->precio,
                    'control_tiempo' => $request->duracion_minutos > 0,
                    'duracion_minutos' => $request->duracion_minutos,
                ]);

                \App\Models\HistorialPrecio::create([
                    'target_type' => 'servicio',
                    'target_id' => $item->id,
                    'precio_anterior' => $item->precio,
                    'precio_nuevo' => $item->precio,
                    'user_id' => auth()->id() ?? 1,
                ]);

                return response()->json(['tipo' => 'servicio', 'data' => $item], 201);
            }

            $producto = Producto::create([
                'nombre' => $request->nombre,
                'descripcion' => $request->descripcion,
                'precio' => $request->precio,
                'categoria' => $request->categoria,
                'es_alquiler' => $request->tipo === 'alquiler',
                'requiere_preparacion' => $request->requiere_preparacion ?? false,
            ]);
            
            Inventario::create([
                'producto_id' => $producto->id,
                'stock_actual' => $request->stock_inicial ?? 0,
                'stock_minimo' => $request->stock_minimo ?? 5,
            ]);

            \App\Models\HistorialPrecio::create([
                'target_type' => 'producto',
                'target_id' => $producto->id,
                'precio_anterior' => $producto->precio,
                'precio_nuevo' => $producto->precio,
                'user_id' => auth()->id() ?? 1,
            ]);

            return response()->json(['tipo' => 'producto', 'data' => $producto->load('inventario')], 201);
        });
    }

    public function update(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:venta,alquiler,servicio',
            'nombre' => 'required|string|max:255',
            'precio' => 'required|numeric|min:0',
            'categoria' => 'nullable|string',
            'requiere_preparacion' => 'nullable|boolean',
            'stock_actual' => 'nullable|integer|min:0',
        ]);

        return DB::transaction(function () use ($request, $id) {
            $item = null;
            $producto = null;

            if ($request->tipo === 'servicio') {
                $item = \App\Models\Servicio::findOrFail($id);
            } else {
                $producto = Producto::findOrFail($id);
            }

            $oldPrecio = $request->tipo === 'servicio' ? $item->precio : $producto->precio;

            if ($request->tipo === 'servicio') {
                $item->update([
                    'nombre' => $request->nombre,
                    'descripcion' => $request->descripcion,
                    'precio' => $request->precio,
                    'control_tiempo' => $request->duracion_minutos > 0,
                    'duracion_minutos' => $request->duracion_minutos,
                ]);
            } else {
                $producto->update([
                    'nombre' => $request->nombre,
                    'descripcion' => $request->descripcion,
                    'precio' => $request->precio,
                    'categoria' => $request->categoria,
                    'es_alquiler' => $request->tipo === 'alquiler',
                    'requiere_preparacion' => $request->requiere_preparacion ?? false,
                ]);

                if ($request->has('stock_actual')) {
                    Inventario::updateOrCreate(
                        ['producto_id' => $producto->id],
                        ['stock_actual' => $request->stock_actual]
                    );
                }
            }

            // Registrar historial si el precio cambió
            if (round($oldPrecio, 2) != round($request->precio, 2)) {
                \App\Models\HistorialPrecio::create([
                    'target_type' => $request->tipo === 'servicio' ? 'servicio' : 'producto',
                    'target_id' => $id,
                    'precio_anterior' => $oldPrecio,
                    'precio_nuevo' => $request->precio,
                    'user_id' => auth()->id() ?? 1, // Fallback a admin si no hay sesión
                ]);
            }

            return response()->json([
                'message' => 'Ítem actualizado correctamente',
                'data' => $request->tipo === 'servicio' ? $item : $producto->load('inventario')
            ]);
        });
    }

    /**
     * Obtener historial de precios
     */
    public function getHistorial(Request $request, $id = null)
    {
        $tipo = $request->query('tipo');
        
        $query = \App\Models\HistorialPrecio::with(['user']);

        if ($id) {
            // Mapear tipos de frontend a tipos de base de datos para la consulta específica
            if ($tipo === 'venta' || $tipo === 'alquiler') {
                $tipo = 'producto';
            }
            $query->where('target_id', $id);
            if ($tipo) {
                $query->where('target_type', $tipo);
            }
        }

        $historial = $query->orderBy('created_at', 'desc')->get()->map(function($h) {
            // Resolver el nombre del ítem manualmente para evitar problemas de relación
            $model = $h->target_type === 'servicio' ? \App\Models\Servicio::class : \App\Models\Producto::class;
            $h->item_nombre = $model::find($h->target_id)?->nombre ?? 'Eliminado';
            return $h;
        });

        return response()->json($historial);
    }

    /**
     * Actualizar stock manualmente (Entradas por compra)
     */
    public function updateStock(Request $request, $id)
    {
        $request->validate([
            'cantidad' => 'required|integer',
            'tipo' => 'required|in:increment,decrement,set',
        ]);

        $inventario = Inventario::where('producto_id', $id)->firstOrFail();
        
        if ($request->tipo === 'increment') {
            $inventario->increment('stock_actual', $request->cantidad);
        } elseif ($request->tipo === 'decrement') {
            $nuevoStock = max(0, $inventario->stock_actual - $request->cantidad);
            $inventario->update(['stock_actual' => $nuevoStock]);
        } else {
            $inventario->update(['stock_actual' => $request->cantidad]);
        }

        return response()->json(['message' => 'Stock actualizado', 'stock_actual' => $inventario->fresh()->stock_actual]);
    }

    /**
     * Eliminar un producto o servicio del inventario (fuerza eliminación)
     */
    public function destroy(Request $request, $id)
    {
        $tipo = $request->query('tipo', 'producto');
        \Illuminate\Support\Facades\Log::info("Iniciando eliminación de $tipo con ID: $id");

        return DB::transaction(function () use ($id, $tipo) {
            try {
                if ($tipo === 'servicio') {
                    $item = \App\Models\Servicio::findOrFail($id);
                    \Illuminate\Support\Facades\Log::info("Servicio encontrado: " . $item->nombre);
                    
                    // 1. Limpiar referencias en consumos: poner servicio_id a null
                    $consumosCount = \App\Models\ConsumoVisita::where('servicio_id', $id)->count();
                    \App\Models\ConsumoVisita::where('servicio_id', $id)->update(['servicio_id' => null]);
                    \Illuminate\Support\Facades\Log::info("Desvinculados $consumosCount consumos");
                    
                    // 2. Eliminar historial de precios
                    \App\Models\HistorialPrecio::where('target_id', $id)
                        ->where('target_type', 'servicio')
                        ->delete();
                    
                    // 3. Eliminar el servicio
                    $item->delete();
                    \Illuminate\Support\Facades\Log::info("Servicio eliminado");
                } else {
                    $producto = Producto::findOrFail($id);
                    \Illuminate\Support\Facades\Log::info("Producto encontrado: " . $producto->nombre);
                    
                    // 1. Limpiar referencias en consumos: poner producto_id a null
                    $consumosCount = \App\Models\ConsumoVisita::where('producto_id', $id)->count();
                    \App\Models\ConsumoVisita::where('producto_id', $id)->update(['producto_id' => null]);
                    \Illuminate\Support\Facades\Log::info("Desvinculados $consumosCount consumos");
                    
                    // 2. Eliminar alquileres relacionados
                    $alquileresCount = \App\Models\Alquiler::where('producto_id', $id)->count();
                    \App\Models\Alquiler::where('producto_id', $id)->delete();
                    \Illuminate\Support\Facades\Log::info("Eliminados $alquileresCount alquileres");
                    
                    // 3. Eliminar detalles de venta relacionados
                    $ventasCount = \App\Models\VentaDetalle::where('producto_id', $id)->count();
                    \App\Models\VentaDetalle::where('producto_id', $id)->delete();
                    \Illuminate\Support\Facades\Log::info("Eliminados $ventasCount detalles de venta");
                    
                    // 4. Eliminar historial de precios
                    \App\Models\HistorialPrecio::where('target_id', $id)
                        ->where('target_type', 'producto')
                        ->delete();
                    
                    // 5. Eliminar inventario
                    Inventario::where('producto_id', $id)->delete();
                    
                    // 6. Eliminar el producto
                    $producto->delete();
                    \Illuminate\Support\Facades\Log::info("Producto eliminado");
                }

                return response()->json(['message' => ucfirst($tipo) . ' eliminado correctamente']);
            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error("Error eliminando $tipo ($id): " . $e->getMessage());
                return response()->json([
                    'message' => 'Error al eliminar: ' . $e->getMessage()
                ], 500);
            }
        });
    }

    /**
     * Obtener estadísticas financieras del inventario
     */
    public function getStats()
    {
        // 1. Valor total en stock
        $valorTotal = Producto::with('inventario')
            ->get()
            ->sum(function($p) {
                return ($p->precio ?? 0) * ($p->inventario?->stock_actual ?? 0);
            });

        // 2. En alquiler ahora mismo
        $enAlquiler = \App\Models\Alquiler::where('estado', 'en uso')->sum('cantidad');

        // 3. Bajas del mes (multas por pérdida)
        $bajasMes = \App\Models\ConsumoVisita::where('descripcion', 'LIKE', 'MULTA POR PERDIDA%')
            ->whereMonth('created_at', now()->month)
            ->whereYear('created_at', now()->year)
            ->sum('subtotal');

        // 4. Stock bajo y agotados
        $productos = Producto::with('inventario')->get();
        $stockBajo = $productos->filter(function($p) {
            return !$p->requiere_preparacion && ($p->inventario?->stock_actual ?? 0) <= ($p->inventario?->stock_minimo ?? 5) && ($p->inventario?->stock_actual ?? 0) > 0;
        })->count();
        
        $agotados = $productos->filter(function($p) {
            return !$p->requiere_preparacion && ($p->inventario?->stock_actual ?? 0) <= 0;
        })->count();

        return response()->json([
            'valor_total' => $valorTotal,
            'en_alquiler' => $enAlquiler,
            'bajas_mes' => $bajasMes,
            'stock_bajo' => $stockBajo,
            'agotados' => $agotados,
            'fecha' => now()->translatedFormat('d F Y')
        ]);
    }
}
