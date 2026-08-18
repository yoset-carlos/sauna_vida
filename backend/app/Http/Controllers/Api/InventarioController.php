<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Inventario;
use App\Models\Producto;
use App\Services\InventarioCostoService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventarioController extends Controller
{
    protected $costoService;

    public function __construct(InventarioCostoService $costoService)
    {
        $this->costoService = $costoService;
    }

    /**
     * Listar productos con su stock
     */
    public function index()
    {
        $productos = Producto::with('inventario')->get()->map(function ($p) {
            // esAlquiler() y no el flag a secas: los productos antiguos que solo llevan
            // `categoria = 'Alquiler'` ya cuentan como ropero al cargar un consumo, y la
            // tabla del catálogo tiene que decir lo mismo que el resto del sistema.
            $p->tipo = $p->esAlquiler() ? 'alquiler' : 'venta';

            return $p;
        });

        $servicios = \App\Models\Servicio::all()->map(function ($s) {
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
            // Opcional: si no se sabe cuánto costó, el producto queda "sin costo" y el
            // sistema lo lista en el asistente de costos en vez de suponer un margen.
            'costo_unitario' => 'nullable|numeric|min:0',
            'unidades_por_paquete' => 'nullable|integer|min:1',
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
                'costo_unitario' => $request->costo_unitario,
                'unidades_por_paquete' => $request->unidades_por_paquete ?? 1,
                'categoria' => $request->categoria,
                'es_alquiler' => $request->tipo === 'alquiler',
                'requiere_preparacion' => $request->requiere_preparacion ?? false,
            ]);

            $stockInicial = (int) ($request->stock_inicial ?? 0);

            Inventario::create([
                'producto_id' => $producto->id,
                // El stock arranca en cero y entra por el kardex, para que el saldo del
                // producto sea siempre la suma de sus movimientos desde el primer día.
                'stock_actual' => 0,
                'stock_minimo' => $request->stock_minimo ?? 5,
            ]);

            if ($stockInicial > 0) {
                $this->costoService->registrarEntrada(
                    $producto,
                    $stockInicial,
                    $request->costo_unitario !== null ? (float) $request->costo_unitario : null,
                    'inicial',
                    null,
                    null,
                    'Stock inicial al crear el producto'
                );
            }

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
            'unidades_por_paquete' => 'nullable|integer|min:1',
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
                    'unidades_por_paquete' => $request->unidades_por_paquete ?? $producto->unidades_por_paquete,
                ]);

                // El costo no se edita aquí: lo calcula el promedio ponderado con cada
                // compra. Sobrescribirlo a mano desde la ficha del producto rompería la
                // correspondencia entre el valor del inventario y lo que se pagó por él.

                if ($request->has('stock_actual')) {
                    $inventario = Inventario::firstOrCreate(
                        ['producto_id' => $producto->id],
                        ['stock_actual' => 0, 'stock_minimo' => 5]
                    );
                    $delta = (int) $request->stock_actual - (int) $inventario->stock_actual;

                    if ($delta > 0) {
                        $this->costoService->registrarEntrada(
                            $producto, $delta, null, 'ajuste', null, null, 'Corrección desde la ficha del producto'
                        );
                    } elseif ($delta < 0) {
                        $this->costoService->registrarSalida(
                            $producto, abs($delta), 'ajuste', null, null, 'Corrección desde la ficha del producto', false
                        );
                    }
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
                'data' => $request->tipo === 'servicio' ? $item : $producto->load('inventario'),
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

        $historial = $query->orderBy('created_at', 'desc')->get()->map(function ($h) {
            // Resolver el nombre del ítem manualmente para evitar problemas de relación
            $model = $h->target_type === 'servicio' ? \App\Models\Servicio::class : \App\Models\Producto::class;
            $h->item_nombre = $model::find($h->target_id)?->nombre ?? 'Eliminado';

            return $h;
        });

        return response()->json($historial);
    }

    /**
     * Kardex: todas las entradas y salidas, o las de un producto concreto.
     *
     * Es la bitácora que faltaba para poder explicar un descuadre de stock. Se limita a las
     * últimas 300 filas porque la pantalla es una consulta rápida de mostrador, no un
     * export contable.
     */
    public function getKardex(Request $request, $id = null)
    {
        $query = \App\Models\MovimientoInventario::with(['producto:id,nombre', 'usuario:id,name,username'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($id) {
            $query->where('producto_id', $id);
        }

        if ($request->filled('tipo')) {
            $query->where('tipo', $request->query('tipo'));
        }

        $movimientos = $query->limit(300)->get()->map(fn ($m) => [
            'id' => $m->id,
            'fecha' => $m->created_at,
            'producto' => $m->producto?->nombre ?? 'Eliminado',
            'producto_id' => $m->producto_id,
            'tipo' => $m->tipo,
            'cantidad' => (int) $m->cantidad,
            'costo_unitario' => $m->costo_unitario !== null ? (float) $m->costo_unitario : null,
            'valorizado' => round($m->valorizado(), 2),
            'stock_resultante' => (int) $m->stock_resultante,
            'motivo' => $m->motivo,
            'usuario' => $m->usuario?->name ?? $m->usuario?->username ?? '-',
        ]);

        return response()->json($movimientos);
    }

    /**
     * Ajuste manual de existencias (conteo físico, mermas, roturas).
     *
     * Ya no es la vía para ingresar mercadería: las entradas por compra van por
     * CompraController, que es el único punto donde se conoce el precio pagado y por lo
     * tanto el único que puede mover el costo promedio. Un ajuste manual no sabe cuánto
     * costó, así que suma o resta unidades al costo vigente y nunca recalcula el promedio.
     *
     * El motivo es obligatorio: sin él, un descuadre de stock vuelve a ser inexplicable,
     * que es justo el problema que el kardex viene a resolver.
     */
    public function updateStock(Request $request, $id)
    {
        $request->validate([
            'cantidad' => 'required|integer|min:1',
            'tipo' => 'required|in:increment,decrement,set',
            'motivo' => 'required|string|max:255',
            'es_merma' => 'nullable|boolean',
        ]);

        $producto = Producto::findOrFail($id);
        $inventario = Inventario::firstOrCreate(
            ['producto_id' => $producto->id],
            ['stock_actual' => 0, 'stock_minimo' => 5]
        );

        // "set" fija el resultado del conteo físico; se traduce a la diferencia contra el
        // saldo actual para que el kardex registre el movimiento real y no un salto.
        $delta = match ($request->tipo) {
            'increment' => (int) $request->cantidad,
            'decrement' => -(int) $request->cantidad,
            'set' => (int) $request->cantidad - (int) $inventario->stock_actual,
        };

        if ($delta === 0) {
            return response()->json([
                'message' => 'El stock ya tenía ese valor, no se registró ningún movimiento.',
                'stock_actual' => (int) $inventario->stock_actual,
            ]);
        }

        if ($delta > 0) {
            $this->costoService->registrarEntrada(
                $producto, $delta, null, 'ajuste', null, null, $request->motivo
            );
        } else {
            // Una merma o un conteo a la baja registran un hecho consumado, así que no se
            // valida el saldo: si el resultado queda en negativo es porque el sistema tenía
            // de más, y ese descuadre debe verse en vez de recortarse a cero en silencio.
            $this->costoService->registrarSalida(
                $producto,
                abs($delta),
                $request->boolean('es_merma') ? 'merma' : 'ajuste',
                null,
                null,
                $request->motivo,
                false
            );
        }

        return response()->json([
            'message' => 'Stock actualizado',
            'stock_actual' => (int) $inventario->fresh()->stock_actual,
        ]);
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
                    \Illuminate\Support\Facades\Log::info('Servicio encontrado: '.$item->nombre);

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
                    \Illuminate\Support\Facades\Log::info('Servicio eliminado');
                } else {
                    $producto = Producto::findOrFail($id);
                    \Illuminate\Support\Facades\Log::info('Producto encontrado: '.$producto->nombre);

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
                    \Illuminate\Support\Facades\Log::info('Producto eliminado');
                }

                return response()->json(['message' => ucfirst($tipo).' eliminado correctamente']);
            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error("Error eliminando $tipo ($id): ".$e->getMessage());

                // Se relanza para que la transacción REVIERTA. Antes el catch hacía
                // `return response()->json(..., 500)`, y un return desde el closure de
                // DB::transaction hace COMMIT: si fallaba el último paso, quedaban
                // confirmados los cinco anteriores (consumos desvinculados, alquileres y
                // detalles de venta borrados, inventario borrado) y el producto sobrevivía
                // sin nada.
                throw $e;
            }
        });
    }

    /**
     * Contar qué se conserva y qué se pierde al convertir un ítem de producto a
     * servicio (o al revés). Solo lectura: alimenta el aviso previo del formulario.
     */
    public function impactoConversion(Request $request, $id)
    {
        $desde = $this->esServicio($request->query('desde', 'venta')) ? 'servicio' : 'producto';

        if ($desde === 'servicio') {
            \App\Models\Servicio::findOrFail($id);

            return response()->json([
                'consumos' => \App\Models\ConsumoVisita::where('servicio_id', $id)->count(),
                'historial' => \App\Models\HistorialPrecio::where('target_type', 'servicio')
                    ->where('target_id', $id)->count(),
                'alquileres' => 0,
                'ventas' => 0,
                'stock_actual' => null,
            ]);
        }

        Producto::findOrFail($id);

        return response()->json([
            'consumos' => \App\Models\ConsumoVisita::where('producto_id', $id)->count(),
            'historial' => \App\Models\HistorialPrecio::where('target_type', 'producto')
                ->where('target_id', $id)->count(),
            'alquileres' => \App\Models\Alquiler::where('producto_id', $id)->count(),
            'ventas' => \App\Models\VentaDetalle::where('producto_id', $id)->count(),
            'stock_actual' => Inventario::where('producto_id', $id)->value('stock_actual'),
        ]);
    }

    /**
     * Convertir un ítem entre producto y servicio.
     *
     * Producto y Servicio viven en tablas distintas con ids independientes, así que
     * no basta con cambiar un campo: hay que crear la fila destino y reapuntar las
     * referencias. Los consumos y el historial de precios se conservan (es plata ya
     * cobrada); los alquileres y detalles de venta se eliminan porque un servicio no
     * puede tenerlos. Cambiar entre venta y alquiler NO pasa por aquí: eso es solo el
     * flag es_alquiler y lo resuelve update().
     */
    public function convertir(Request $request, $id)
    {
        $request->validate([
            'desde' => 'required|in:venta,alquiler,servicio',
            'a' => 'required|in:venta,alquiler,servicio',
            'nombre' => 'required|string|max:255',
            'precio' => 'required|numeric|min:0',
            'categoria' => 'nullable|string',
            'requiere_preparacion' => 'nullable|boolean',
            'stock_inicial' => 'nullable|integer|min:0',
            'duracion_minutos' => 'nullable|integer|min:0',
        ]);

        $desdeServicio = $this->esServicio($request->desde);
        $aServicio = $this->esServicio($request->a);

        if ($desdeServicio === $aServicio) {
            return response()->json([
                'message' => 'Ese cambio de tipo no necesita conversión; use la edición normal.',
            ], 422);
        }

        return DB::transaction(function () use ($request, $id, $desdeServicio) {
            if ($desdeServicio) {
                return $this->convertirServicioAProducto($request, $id);
            }

            return $this->convertirProductoAServicio($request, $id);
        });
    }

    /**
     * Un tipo del frontend ('venta' | 'alquiler' | 'servicio') vive en la tabla
     * servicios solo cuando es 'servicio'; los otros dos son filas de productos.
     */
    private function esServicio(?string $tipo): bool
    {
        return $tipo === 'servicio';
    }

    private function convertirProductoAServicio(Request $request, $id)
    {
        $producto = Producto::findOrFail($id);

        $servicio = \App\Models\Servicio::create([
            'nombre' => $request->nombre,
            'descripcion' => $request->descripcion ?? $producto->descripcion,
            'precio' => $request->precio,
            'control_tiempo' => (int) $request->duracion_minutos > 0,
            'duracion_minutos' => (int) $request->duracion_minutos,
        ]);

        // El histórico de consumo se conserva: solo cambia de columna.
        \App\Models\ConsumoVisita::where('producto_id', $id)->update([
            'producto_id' => null,
            'servicio_id' => $servicio->id,
        ]);

        \App\Models\HistorialPrecio::where('target_type', 'producto')
            ->where('target_id', $id)
            ->update(['target_type' => 'servicio', 'target_id' => $servicio->id]);

        // Un servicio no tiene stock ni se alquila, así que esto no sobrevive.
        \App\Models\Alquiler::where('producto_id', $id)->delete();
        \App\Models\VentaDetalle::where('producto_id', $id)->delete();
        Inventario::where('producto_id', $id)->delete();

        $producto->delete();

        return response()->json([
            'message' => 'Convertido a servicio correctamente',
            'id' => $servicio->id,
            'tipo' => 'servicio',
        ]);
    }

    private function convertirServicioAProducto(Request $request, $id)
    {
        $servicio = \App\Models\Servicio::findOrFail($id);

        $producto = Producto::create([
            'nombre' => $request->nombre,
            'descripcion' => $request->descripcion ?? $servicio->descripcion,
            'precio' => $request->precio,
            'categoria' => $request->categoria ?? 'General',
            'es_alquiler' => $request->a === 'alquiler',
            'requiere_preparacion' => $request->requiere_preparacion ?? false,
        ]);

        // El inventario arranca en cero y el stock entra por el kardex, igual que en
        // store(): así el saldo del producto es siempre la suma de sus movimientos desde
        // el primer día. Fijarlo aquí a mano dejaba un saldo que el kardex no explicaba.
        Inventario::create([
            'producto_id' => $producto->id,
            'stock_actual' => 0,
            'stock_minimo' => 5,
        ]);

        if ((int) $request->stock_inicial > 0) {
            $this->costoService->registrarEntrada(
                $producto,
                (int) $request->stock_inicial,
                null,
                'inicial',
                null,
                null,
                'Stock inicial por conversión de servicio a producto'
            );
        }

        \App\Models\ConsumoVisita::where('servicio_id', $id)->update([
            'servicio_id' => null,
            'producto_id' => $producto->id,
        ]);

        \App\Models\HistorialPrecio::where('target_type', 'servicio')
            ->where('target_id', $id)
            ->update(['target_type' => 'producto', 'target_id' => $producto->id]);

        $servicio->delete();

        return response()->json([
            'message' => 'Convertido a producto correctamente',
            'id' => $producto->id,
            'tipo' => $producto->esAlquiler() ? 'alquiler' : 'venta',
        ]);
    }

    /**
     * Estadísticas financieras del inventario.
     *
     * Tres correcciones sobre la versión que reportaba S/ 14 013.50 de ganancia potencial
     * sobre un almacén con S/ 75.50 de costo conocido:
     *
     *  1. `costo_unitario ?? 0` convertía cada producto sin costear en margen del 100 %
     *     (infringía R2.6, que el modelo y el frontend sí respetan). El 99.9 % del número
     *     salía de ahí. Ahora la ganancia se calcula SOLO sobre los productos costeados y
     *     se informa aparte sobre cuántos se calculó: una ganancia sin su cobertura al
     *     lado no se puede interpretar.
     *  2. El ropero se valorizaba como venta única: 507 toallas de S/ 3 entraban como
     *     S/ 1 521 por cobrar. Un alquiler se presta y vuelve, y el stock no se repone al
     *     devolver (docs/flujos/05-llaves-y-alquileres.md), así que precio − costo no es
     *     la ganancia de un préstamo. Sale del cálculo y se informa por lo único que sí
     *     significa algo: cuánto costaría reponerlo.
     *  3. El bucle sumaba los insumos de preparación aunque los contadores de sin costo,
     *     stock bajo y agotados ya los excluían. Ahora se excluyen en un solo sitio.
     */
    public function getStats()
    {
        // Solo lo que lleva existencias: un café que se arma al momento no tiene unidades
        // que valorizar.
        $productos = Producto::with('inventario')
            ->where('requiere_preparacion', false)
            ->get();

        [$deAlquiler, $deVenta] = $productos->partition(fn (Producto $p) => $p->esAlquiler());

        // ── Venta ────────────────────────────────────────────────────────────────────
        $valorVenta = 0.0;          // precio de lista de TODO el stock de venta
        $valorVentaCosteado = 0.0;  // ... solo de la parte de la que se sabe el costo
        $valorStockVenta = 0.0;     // lo que costó esa misma parte
        $ventaCosteados = 0;
        $unidadesVentaSinCosto = 0;

        foreach ($deVenta as $p) {
            $unidades = $this->unidadesValorizables($p);
            $valorVenta += (float) $p->precio * $unidades;

            if (! $p->tieneCosto()) {
                $unidadesVentaSinCosto += $unidades;

                continue;
            }

            $ventaCosteados++;
            $valorVentaCosteado += (float) $p->precio * $unidades;
            $valorStockVenta += (float) $p->costo_unitario * $unidades;
        }

        // ── Ropero ───────────────────────────────────────────────────────────────────
        $valorRopero = 0.0;
        $unidadesRopero = 0;
        $alquilerCosteados = 0;

        foreach ($deAlquiler as $p) {
            $unidades = $this->unidadesValorizables($p);
            $unidadesRopero += $unidades;

            if ($p->tieneCosto()) {
                $alquilerCosteados++;
                $valorRopero += (float) $p->costo_unitario * $unidades;
            }
        }

        $enAlquiler = \App\Models\Alquiler::where('estado', 'en uso')->sum('cantidad');

        // Bajas del mes (multas por pérdida)
        $bajasMes = \App\Models\ConsumoVisita::where('descripcion', 'LIKE', 'MULTA POR PERDIDA%')
            ->whereMonth('created_at', now()->month)
            ->whereYear('created_at', now()->year)
            ->sum('subtotal');

        // Mismo criterio que GET /inventario/costos-pendientes, para que el número del chip
        // sea exactamente el de las filas que abre el modal.
        $sinCosto = $productos->filter(fn ($p) => ! $p->tieneCosto())->count();

        $stockBajo = $productos->filter(function ($p) {
            $actual = (int) ($p->inventario?->stock_actual ?? 0);

            return $actual > 0 && $actual <= (int) ($p->inventario?->stock_minimo ?? 5);
        })->count();

        $agotados = $productos->filter(
            fn ($p) => (int) ($p->inventario?->stock_actual ?? 0) <= 0
        )->count();

        // Costos y márgenes solo para quien puede verlos. El frontend ya los ocultaba, pero
        // la ruta vive fuera del grupo `rol:Administrador` y cualquier token los leía.
        $esAdmin = in_array(
            strtolower((string) (auth()->user()->rol ?? '')),
            ['administrador', 'admin'],
            true
        );

        $cifrasDeCosto = [
            // `valor_total` conserva el nombre y el significado ya documentados: lo que
            // costó el stock. Ahora se puede desglosar en sus dos mitades.
            'valor_total' => round($valorStockVenta + $valorRopero, 2),
            'ganancia_potencial' => round($valorVentaCosteado - $valorStockVenta, 2),

            // La ganancia vale lo que valga su cobertura: 4 de 53 productos no es un dato
            // para decidir, y la franja tiene que poder decirlo junto al número.
            'valor_stock_venta' => round($valorStockVenta, 2),
            'valor_venta_costeado' => round($valorVentaCosteado, 2),
            'valor_ropero' => round($valorRopero, 2),
        ];

        return response()->json(array_merge($esAdmin ? $cifrasDeCosto : [], [
            // Precio de lista del stock de venta. Se informa aunque falten costos porque
            // es un hecho verificable: no hace falta inventar ningún costo para saberlo.
            'valor_venta' => round($valorVenta, 2),
            'productos_venta' => $deVenta->count(),
            'productos_venta_costeados' => $ventaCosteados,
            'unidades_venta_sin_costo' => $unidadesVentaSinCosto,

            'unidades_ropero' => $unidadesRopero,
            'productos_alquiler' => $deAlquiler->count(),
            'productos_alquiler_costeados' => $alquilerCosteados,

            'productos_sin_costo' => $sinCosto,
            'en_alquiler' => $enAlquiler,
            'bajas_mes' => $bajasMes,
            'stock_bajo' => $stockBajo,
            'agotados' => $agotados,
            'fecha' => now()->translatedFormat('d F Y'),
        ]));
    }

    /**
     * Un saldo negativo es un descuadre pendiente de investigar, no inventario en contra:
     * valorizarlo restaría dinero del total y taparía el problema con un número.
     */
    private function unidadesValorizables(Producto $producto): int
    {
        return max((int) ($producto->inventario?->stock_actual ?? 0), 0);
    }
}
