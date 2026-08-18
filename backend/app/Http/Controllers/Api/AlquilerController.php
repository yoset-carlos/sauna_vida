<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alquiler;
use App\Models\Visita;
use App\Models\Producto;
use App\Models\ConsumoVisita;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AlquilerController extends Controller
{
    protected $costoService;

    public function __construct(\App\Services\InventarioCostoService $costoService)
    {
        $this->costoService = $costoService;
    }

    /**
     * Registrar un nuevo alquiler
     */
    public function store(Request $request)
    {
        $request->validate([
            'visita_id' => 'required|exists:visitas,id',
            'producto_id' => 'required|exists:productos,id',
            'cantidad' => 'required|integer|min:1',
        ]);

        $visita = Visita::findOrFail($request->visita_id);
        
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'No se pueden registrar alquileres a una visita finalizada'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $producto = Producto::findOrFail($request->producto_id);

            // 1. Crear el Alquiler
            $alquiler = Alquiler::create([
                'cliente_id' => $visita->cliente_id,
                'visita_id' => $visita->id,
                'producto_id' => $producto->id,
                'cantidad' => $request->cantidad,
                'precio_unitario' => $producto->precio,
                'estado' => 'en uso',
            ]);

            // 2. Registrar como Consumo para el cobro
            //
            // Este bloque no descontaba stock ni congelaba el costo, al revés que
            // ConsumoController::store(). Peor aún: reportarPerdida() documenta que NO
            // registra merma "porque esas unidades ya se descontaron al cargarse como
            // consumo" — premisa que era falsa justo para los alquileres creados aquí.
            $consumo = ConsumoVisita::create([
                'visita_id' => $visita->id,
                'producto_id' => $producto->id,
                'cantidad' => $request->cantidad,
                'precio_unitario' => $producto->precio,
                // Costo congelado: el reporte de ganancias lee este valor, no el vigente.
                'costo_unitario' => $producto->costo_unitario,
                'subtotal' => $producto->precio * $request->cantidad,
            ]);

            if ($this->costoService->llevaStock($producto)) {
                $this->costoService->registrarSalida(
                    $producto,
                    (int) $request->cantidad,
                    'consumo',
                    'consumo_visita',
                    $consumo->id,
                    "Alquiler de la visita #{$visita->id}"
                );
            }

            return response()->json([
                'message' => 'Alquiler registrado con éxito',
                'alquiler' => $alquiler
            ], 201);
        });
    }

    /**
     * Retornar un artículo alquilado
     */
    public function retornar($id)
    {
        $alquiler = Alquiler::findOrFail($id);
        
        if ($alquiler->estado !== 'en uso') {
            return response()->json(['message' => 'El artículo ya no está en uso'], 422);
        }

        $alquiler->update(['estado' => 'devuelto']);

        return response()->json([
            'message' => 'Artículo devuelto correctamente',
            'alquiler' => $alquiler
        ]);
    }

    /**
     * Reportar pérdida o daño (genera cargo extra)
     *
     * A propósito no registra merma en el kardex. Los alquileres que llegan aquí se
     * crearon desde ConsumoController::store (categoría "Alquiler"), que ya descontó las
     * unidades del stock y dejó su salida costeada; volver a descontarlas aquí contaría el
     * costo dos veces y hundiría la utilidad del período. Lo único que falta al perderse un
     * artículo es cobrarle la multa al cliente, que es lo que hace este método.
     */
    public function reportarPerdida(Request $request, $id)
    {
        $request->validate([
            'precio_multa' => 'required|numeric|min:0',
            'motivo' => 'required|string',
        ]);

        $alquiler = Alquiler::findOrFail($id);

        // Sin esta comprobación se podía reportar perdido un artículo ya devuelto —o ya
        // reportado— y cada llamada generaba una multa nueva. `retornar()` sí la tenía.
        if ($alquiler->estado !== 'en uso') {
            return response()->json([
                'message' => 'Este artículo ya no está en uso, no se puede reportar como perdido.',
            ], 422);
        }

        return DB::transaction(function () use ($request, $alquiler) {
            // `precio_unitario` guarda lo que se cobró por el alquiler y lo usa
            // ReporteController para valorizarlos: sobrescribirlo con la multa perdía ese
            // dato y distorsionaba el resumen del turno. La multa va en su propia columna.
            $alquiler->update([
                'estado' => 'perdido',
                'multa' => $request->precio_multa,
            ]);

            // Registrar multa como un consumo adicional
            ConsumoVisita::create([
                'visita_id' => $alquiler->visita_id,
                'producto_id' => $alquiler->producto_id,
                'cantidad' => 1,
                'precio_unitario' => $request->precio_multa,
                'subtotal' => $request->precio_multa,
                'descripcion' => 'MULTA POR PERDIDA: ' . $request->motivo
            ]);

            return response()->json([
                'message' => 'Pérdida registrada y cargo aplicado',
                'alquiler' => $alquiler
            ]);
        });
    }

    /**
     * Listar alquileres activos de una visita
     */
    public function activos($visitaId)
    {
        $activos = Alquiler::with('producto')
            ->where('visita_id', $visitaId)
            ->where('estado', 'en uso')
            ->get();
            
        return response()->json($activos);
    }
}
