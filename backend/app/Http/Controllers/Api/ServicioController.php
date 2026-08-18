<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Servicio;
use Illuminate\Http\Request;

class ServicioController extends Controller
{
    /**
     * Listar servicios disponibles
     */
    public function index()
    {
        return response()->json(Servicio::all());
    }

    /**
     * Crear nuevo servicio
     */
    public function store(Request $request)
    {
        $request->validate([
            'nombre' => 'required|string|max:255',
            'precio' => 'required|numeric|min:0',
            'duracion_minutos' => 'nullable|integer|min:0',
            'control_tiempo' => 'boolean'
        ]);

        // Lista explícita en vez de $request->all(): con la asignación masiva abierta,
        // cualquier campo que se añada al modelo queda escribible desde fuera sin
        // decidirlo. El resto del proyecto usa listas explícitas.
        $servicio = Servicio::create($request->only([
            'nombre', 'descripcion', 'precio', 'control_tiempo', 'duracion_minutos',
        ]));

        \App\Models\HistorialPrecio::create([
            'target_type' => 'servicio',
            'target_id' => $servicio->id,
            'precio_anterior' => $servicio->precio,
            'precio_nuevo' => $servicio->precio,
            'user_id' => auth()->id() ?? 1,
        ]);

        return response()->json($servicio, 201);
    }
    /**
     * Actualizar servicio existente (ej: cambiar precio)
     */
    public function update(Request $request, $id)
    {
        $servicio = Servicio::findOrFail($id);

        $request->validate([
            'nombre' => 'sometimes|required|string|max:255',
            'precio' => 'sometimes|required|numeric|min:0',
            'duracion_minutos' => 'sometimes|nullable|integer|min:0',
            'control_tiempo' => 'sometimes|boolean'
        ]);

        $precioAnterior = $servicio->precio;

        $servicio->update($request->only(['nombre', 'precio', 'duracion_minutos', 'control_tiempo']));

        // InventarioController::update() sí registraba el cambio de precio y este no,
        // pese a editar exactamente lo mismo desde otra pantalla: el historial guardaba
        // solo la mitad de los cambios de precio de servicios.
        if ($request->filled('precio') && round($precioAnterior, 2) != round($request->precio, 2)) {
            \App\Models\HistorialPrecio::create([
                'target_type' => 'servicio',
                'target_id' => $servicio->id,
                'precio_anterior' => $precioAnterior,
                'precio_nuevo' => $request->precio,
                'user_id' => auth()->id() ?? 1,
            ]);
        }

        return response()->json([
            'message' => 'Servicio actualizado',
            'servicio' => $servicio
        ]);
    }

    /**
     * Eliminar servicio (Soft delete de preferencia, o comprobación de relación)
     */
    public function destroy($id)
    {
        $servicio = Servicio::findOrFail($id);
        
        // Comprobar si tiene usos en ConsumoVisita para no romper historial
        $enUso = \App\Models\ConsumoVisita::where('servicio_id', $id)->exists();
        if ($enUso) {
            return response()->json(['message' => 'No se puede eliminar porque tiene consumos registrados. En su lugar, edita su nombre.'], 422);
        }

        $servicio->delete();

        return response()->json(['message' => 'Servicio eliminado permanentemente']);
    }
}
