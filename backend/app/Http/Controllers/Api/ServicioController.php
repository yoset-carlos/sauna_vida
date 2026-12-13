<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Servicio;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ServicioController extends Controller
{
    /**
     * Listar servicios disponibles
     */
    public function index()
    {
        return response()->json(Servicio::where('activo', true)->get());
    }

    /**
     * Crear nuevo servicio
     */
    public function store(Request $request)
    {
        app(\App\Authorization\CamposCatalogo::class)->crear($request->user(), array_merge($request->all(), ['tipo' => 'servicio']));
        $request->validate([
            'nombre' => 'required|string|max:255',
            'precio' => 'required|numeric|min:0',
            'duracion_minutos' => 'nullable|integer|min:0',
            'control_tiempo' => 'boolean',
        ]);

        return DB::transaction(function () use ($request) {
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
                'user_id' => $request->user()->id,
            ]);

            return response()->json($servicio, 201);
        });
    }

    /**
     * Actualizar servicio existente (ej: cambiar precio)
     */
    public function update(Request $request, $id)
    {
        $recurso = Servicio::findOrFail($id);
        app(\App\Authorization\CamposCatalogo::class)->actualizar($request->user(), $recurso, $request->all());

        $request->validate([
            'nombre' => 'sometimes|required|string|max:255',
            'precio' => 'sometimes|required|numeric|min:0',
            'duracion_minutos' => 'sometimes|nullable|integer|min:0',
            'control_tiempo' => 'sometimes|boolean',
        ]);

        return DB::transaction(function () use ($request, $id) {
            $servicio = Servicio::whereKey($id)->lockForUpdate()->firstOrFail();
            $precioAnterior = $servicio->precio;

            $servicio->update($request->only(['nombre', 'precio', 'duracion_minutos', 'control_tiempo']));

            // InventarioController::update() sí registraba el cambio de precio y este no,
            // pese a editar exactamente lo mismo desde otra pantalla: el historial guardaba
            // solo la mitad de los cambios de precio de servicios.
            if ($request->filled('precio') && round((float) $precioAnterior, 2) !== round((float) $request->precio, 2)) {
                \App\Models\HistorialPrecio::create([
                    'target_type' => 'servicio',
                    'target_id' => $servicio->id,
                    'precio_anterior' => $precioAnterior,
                    'precio_nuevo' => $request->precio,
                    'user_id' => $request->user()->id,
                ]);
            }

            return response()->json([
                'message' => 'Servicio actualizado',
                'servicio' => $servicio,
            ]);
        });
    }

    /**
     * Eliminar servicio (desactivación conservando historial)
     */
    public function destroy($id)
    {
        app(\App\Actions\Inventario\ConservarCatalogo::class)->establecerActivo(request()->user(), 'servicio', (int) $id, false, 'Desactivación explícita del servicio');

        return response()->json(['message' => 'Servicio desactivado. Su historial se conserva.']);
    }
}
