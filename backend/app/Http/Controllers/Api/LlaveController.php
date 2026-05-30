<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;

use App\Models\Llave;

class LlaveController extends Controller
{
    /**
     * Listar todas las llaves (Dashboard de Configuración)
     */
    public function index()
    {
        $llaves = Llave::orderBy('numero', 'asc')
            ->with(['visitas' => function($q) {
                $q->orderBy('visitas.created_at', 'desc')->with('cliente');
            }])
            ->get();
        return response()->json($llaves);
    }

    /**
     * Crear llaves individuales o en rango
     */
    public function store(Request $request)
    {
        $request->validate([
            'inicio' => 'required|integer|min:1',
            'fin' => 'required|integer|min:1|gte:inicio',
        ]);

        $creadas = 0;
        $omitidas = 0;

        for ($i = $request->inicio; $i <= $request->fin; $i++) {
            $existe = Llave::where('numero', $i)->exists();
            if (!$existe) {
                Llave::create([
                    'numero' => $i,
                    'estado' => 'disponible' // 'disponible', 'en uso', 'mantenimiento', 'perdido'
                ]);
                $creadas++;
            } else {
                $omitidas++;
            }
        }

        return response()->json([
            'message' => "Se crearon $creadas llaves ($omitidas omitidas por ya existir).",
            'creadas' => $creadas,
            'omitidas' => $omitidas
        ], 201);
    }

    /**
     * Actualizar estado o número de una llave (ej: Reponer)
     */
    public function update(Request $request, $id)
    {
        $llave = Llave::findOrFail($id);

        $request->validate([
            'numero' => 'sometimes|required|integer|unique:llaves,numero,' . $llave->id,
            'estado' => 'sometimes|required|in:disponible,en uso,mantenimiento,perdido',
        ]);

        $llave->update($request->only(['numero', 'estado']));

        return response()->json([
            'message' => 'Llave actualizada exitosamente',
            'llave' => $llave
        ]);
    }

    /**
     * Eliminar llave del sistema
     */
    public function destroy($id)
    {
        $llave = Llave::findOrFail($id);
        
        if ($llave->estado === 'en uso') {
            return response()->json(['message' => 'No se puede eliminar una llave que está en uso'], 422);
        }

        $llave->delete();

        return response()->json(['message' => 'Llave eliminada']);
    }

    /**
     * Obtener historial de dueños de una llave por su número
     */
    public function buscarHistorial($numero)
    {
        $llave = Llave::where('numero', $numero)->first();

        if (!$llave) {
            return response()->json(['message' => 'La llave no existe en el sistema.'], 404);
        }

        // Obtener todas las visitas asociadas a esta llave ordenadas por fecha reciente
        $historialVisitas = $llave->visitas()
            ->with('cliente')
            ->orderBy('visitas.created_at', 'desc')
            ->get();

        if ($historialVisitas->isEmpty()) {
            return response()->json([
                'llave' => $llave,
                'ultimo_dueno' => null,
                'historial_anterior' => []
            ]);
        }

        $ultimaVisita = $historialVisitas->first();
        $ultimoDueno = [
            'nombre' => $ultimaVisita->cliente->nombre ?? 'Cliente sin nombre',
            'dni' => $ultimaVisita->cliente->dni ?? 'N/A',
            'telefono' => $ultimaVisita->cliente->telefono ?? 'N/A',
            'fecha' => $ultimaVisita->created_at ? $ultimaVisita->created_at->setTimezone('America/Lima')->format('d/m/Y h:i A') : 'N/A',
            'estado_visita' => $ultimaVisita->estado
        ];

        $historialAnterior = $historialVisitas->slice(1)->map(function ($visita) {
            return [
                'nombre' => $visita->cliente->nombre ?? 'Cliente sin nombre',
                'dni' => $visita->cliente->dni ?? 'N/A',
                'fecha' => $visita->created_at ? $visita->created_at->setTimezone('America/Lima')->format('d/m/Y h:i A') : 'N/A'
            ];
        })->values();

        return response()->json([
            'llave' => $llave,
            'ultimo_dueno' => $ultimoDueno,
            'historial_anterior' => $historialAnterior
        ]);
    }
}
