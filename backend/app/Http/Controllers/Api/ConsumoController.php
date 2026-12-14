<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ConsumoVisita;
use App\Models\Inventario;
use App\Models\Producto;
use App\Models\Servicio;
use App\Models\Visita;
use App\Services\InventarioCostoService;
use Closure;
use Illuminate\Http\JsonResponse;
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
        $consumos = ConsumoVisita::with(['producto:id,nombre,descripcion,precio,unidades_por_paquete,categoria,requiere_preparacion,es_alquiler,activo', 'servicio'])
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

        return DB::transaction(function () use ($request) {
            $visita = Visita::whereKey($request->visita_id)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'activo') {
                return response()->json(['message' => 'No se pueden agregar consumos a una visita finalizada'], 422);
            }

            $precio = 0;
            $costo = null;
            $producto = null;

            if ($request->producto_id) {
                $producto = Producto::where('activo', true)->findOrFail($request->producto_id);
                $precio = $producto->precio;
                // Costo congelado, igual que en VentaDetalle: el reporte de ganancias lee
                // este valor y no el vigente del producto.
                $costo = $producto->costo_unitario;
            } elseif ($request->servicio_id) {
                $servicio = Servicio::where('activo', true)->findOrFail($request->servicio_id);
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
        }, 3);
    }

    /**
     * Eliminar un consumo (devuelve stock si es producto)
     */
    public function destroy($id)
    {
        request()->validate(['motivo' => 'required|string|min:5|max:500', 'reposicion_fisica' => 'sometimes|boolean']);
        $visita = app(\App\Actions\Visitas\RetirarConsumo::class)->ejecutar(request()->user(), (int) $id, request()->input('motivo'), request()->boolean('reposicion_fisica'));
        return response()->json(['message' => 'Consumo anulado con trazabilidad.', 'visita' => $visita->refresh()->load(['llaves', 'cliente'])->loadSum('consumos', 'subtotal')->loadSum('pagos', 'monto_total')]);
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

        return DB::transaction(function () use ($request) {
            $visita = Visita::whereKey($request->visita_id)->lockForUpdate()->firstOrFail();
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
        }, 3);
    }

    /**
     * Marcar un consumo como entregado
     */
    public function entregar($id)
    {
        return $this->operarConsumoActivo($id, function (ConsumoVisita $consumo) {
            if ($consumo->estado !== 'pendiente') {
                return response()->json(['message' => 'Este pedido ya estaba entregado.'], 422);
            }

            $consumo->update(['estado' => 'entregado']);

            return response()->json(['message' => 'Pedido entregado correctamente']);
        });
    }

    /**
     * Iniciar el temporizador de un servicio
     */
    public function iniciarTimer($id)
    {
        return $this->operarConsumoActivo($id, function (ConsumoVisita $consumo) {
            if ($consumo->inicio_tiempo) {
                return response()->json(['message' => 'El temporizador ya ha sido iniciado'], 422);
            }

            $consumo->update(['inicio_tiempo' => now()]);

            return response()->json([
                'message' => 'Temporizador iniciado correctamente',
                'inicio_tiempo' => $consumo->inicio_tiempo,
            ]);
        });
    }

    /**
     * Listar pedidos pendientes de barra/cocina
     */
    public function pendientes()
    {
        $pendientes = ConsumoVisita::with(['producto:id,nombre,descripcion,precio,unidades_por_paquete,categoria,requiere_preparacion,es_alquiler,activo', 'servicio', 'visita.cliente', 'visita.llaves'])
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

    private function operarConsumoActivo(int $id, Closure $operacion): JsonResponse
    {
        $visitaId = ConsumoVisita::findOrFail($id, ['visita_id'])->visita_id;

        return DB::transaction(function () use ($id, $visitaId, $operacion) {
            // Finalizar, cancelar y retirar consumos usan el bloqueo de la visita.
            $visita = Visita::whereKey($visitaId)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'activo') {
                return response()->json(['message' => 'La visita ya no está activa.'], 422);
            }

            $consumo = $visita->consumos()->whereKey($id)->lockForUpdate()->firstOrFail();

            return $operacion($consumo);
        }, 3);
    }
}
