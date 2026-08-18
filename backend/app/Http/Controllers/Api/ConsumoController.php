<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ConsumoVisita;
use App\Models\Inventario;
use App\Models\Producto;
use App\Models\Servicio;
use App\Models\Visita;
use App\Services\InventarioCostoService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ConsumoController extends Controller
{
    protected $costoService;

    public function __construct(InventarioCostoService $costoService)
    {
        $this->costoService = $costoService;
    }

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
            // Excluyentes: si llegaban los dos, el consumo se guardaba con ambos
            // identificadores y el reporte de ganancias lo contaba como venta de producto
            // Y como ingreso de servicio.
            'producto_id' => 'nullable|exists:productos,id|prohibited_unless:servicio_id,null',
            'servicio_id' => 'nullable|exists:servicios,id',
            'cantidad' => 'required|integer|min:1',
        ]);

        $visita = Visita::findOrFail($request->visita_id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'No se pueden agregar consumos a una visita finalizada'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $precio = 0;
            $costo = null;
            $producto = null;

            if ($request->producto_id) {
                $producto = Producto::findOrFail($request->producto_id);
                $precio = $producto->precio;
                // Costo congelado, igual que en VentaDetalle: el reporte de ganancias lee
                // este valor y no el vigente del producto.
                $costo = $producto->costo_unitario;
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
                'costo_unitario' => $costo,
                'subtotal' => $precio * $request->cantidad,
                'estado' => ($producto && $producto->requiere_preparacion) ? 'pendiente' : 'entregado',
            ]);

            // Descontar stock si NO requiere preparación (stock infinito para preparados).
            // Va después de crear el consumo para poder referenciarlo desde el kardex; si
            // no alcanza el stock, la excepción revierte toda la transacción.
            if ($producto && $this->costoService->llevaStock($producto)) {
                $this->costoService->registrarSalida(
                    $producto,
                    (int) $request->cantidad,
                    'consumo',
                    'consumo_visita',
                    $consumo->id,
                    "Consumo de la visita #{$visita->id}"
                );
            }

            // SI ES UN PRODUCTO DE CATEGORÍA ALQUILER, REGISTRARLO EN LA TABLA DE ALQUILERES
            if ($producto && $producto->esAlquiler()) {
                \App\Models\Alquiler::create([
                    'cliente_id' => $visita->cliente_id,
                    'visita_id' => $visita->id,
                    'producto_id' => $producto->id,
                    'cantidad' => $request->cantidad,
                    'precio_unitario' => $precio,
                    'estado' => 'en uso',
                ]);
            }

            return response()->json([
                'message' => 'Consumo agregado correctamente',
                'consumo' => $consumo,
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
            if ($consumo->producto_id && ! $consumo->producto->requiere_preparacion) {
                $salida = $this->costoService->buscarSalida('consumo_visita', $consumo->id);

                if ($salida) {
                    // Se repone al costo con el que salió, no al vigente, para no ensuciar
                    // el promedio con un precio que nunca se pagó por estas unidades.
                    $this->costoService->revertirSalida($salida, 'Consumo anulado');
                } else {
                    // Consumo anterior al kardex: solo queda devolver las unidades.
                    Inventario::where('producto_id', $consumo->producto_id)
                        ->increment('stock_actual', $consumo->cantidad);
                }
            }

            if ($consumo->producto_id) {
                $producto = \App\Models\Producto::find($consumo->producto_id);
                if ($producto && $producto->esAlquiler()) {
                    // Se descuenta la cantidad de ESTE consumo, no se borra el alquiler
                    // entero: con dos consumos del mismo producto en la misma visita,
                    // anular uno eliminaba el registro de todas las unidades.
                    $alquiler = \App\Models\Alquiler::where('visita_id', $consumo->visita_id)
                        ->where('producto_id', $consumo->producto_id)
                        ->where('estado', 'en uso')
                        ->orderByDesc('id')
                        ->first();

                    if ($alquiler) {
                        if ($alquiler->cantidad > $consumo->cantidad) {
                            $alquiler->decrement('cantidad', $consumo->cantidad);
                        } else {
                            $alquiler->delete();
                        }
                    }
                }
            }

            if ($consumo->servicio_id) {
                $servicio = \App\Models\Servicio::find($consumo->servicio_id);
                if ($servicio && strcasecmp($servicio->nombre, 'Multa Llave Perdida') === 0) {
                    // (string) porque `descripcion` es nullable y pasar null a preg_match
                    // está deprecado desde PHP 8.1.
                    if (preg_match('/N°\s+(\d+)/', (string) $consumo->descripcion, $matches)) {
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
                ->loadSum('pagos', 'monto_total'),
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
            'descripcion' => 'MULTA/ROTURA: '.strtoupper($request->descripcion),
            'estado' => 'entregado',
        ]);

        return response()->json([
            'message' => 'Cargo por rotura registrado correctamente',
            'consumo' => $consumo,
        ], 201);
    }

    /**
     * Marcar un consumo como entregado
     */
    public function entregar($id)
    {
        $consumo = ConsumoVisita::findOrFail($id);

        // No se marcaba nada: se podía "entregar" dos veces, o entregar el pedido de una
        // visita ya cerrada.
        if ($consumo->estado !== 'pendiente') {
            return response()->json(['message' => 'Este pedido ya estaba entregado.'], 422);
        }

        if ($consumo->visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita ya no está activa.'], 422);
        }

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
            'inicio_tiempo' => $consumo->inicio_tiempo,
        ]);
    }

    /**
     * Listar pedidos pendientes de barra/cocina
     */
    public function pendientes()
    {
        $pendientes = ConsumoVisita::with(['producto', 'servicio', 'visita.cliente', 'visita.llaves'])
            ->where('estado', 'pendiente')
            ->whereHas('visita', function ($q) {
                $q->where('estado', 'activo');
            })
            ->where(function ($q) {
                $q->whereNotNull('producto_id')
                    ->orWhereHas('servicio', function ($sq) {
                        $sq->where('control_tiempo', false);
                    });
            })
            ->orderBy('created_at', 'asc')
            ->get();

        return response()->json($pendientes);
    }
}
