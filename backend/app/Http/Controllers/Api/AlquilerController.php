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
            ConsumoVisita::create([
                'visita_id' => $visita->id,
                'producto_id' => $producto->id,
                'cantidad' => $request->cantidad,
                'precio_unitario' => $producto->precio,
                'subtotal' => $producto->precio * $request->cantidad,
            ]);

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
     */
    public function reportarPerdida(Request $request, $id)
    {
        $request->validate([
            'precio_multa' => 'required|numeric|min:0',
            'motivo' => 'required|string',
        ]);

        $alquiler = Alquiler::findOrFail($id);
        
        return DB::transaction(function () use ($request, $alquiler) {
            $alquiler->update([
                'estado' => 'perdido',
                'precio_unitario' => $request->precio_multa // Actualizamos o guardamos la multa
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
