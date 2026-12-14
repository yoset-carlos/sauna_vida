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
            'inicio' => 'required|integer|min:1|max:9999',
            'fin' => 'required|integer|min:1|max:9999|gte:inicio',
        ]);

        if (($request->fin - $request->inicio + 1) > 200) {
            return response()->json([
                'message' => 'Solo se pueden crear hasta 200 llaves por operación.',
                'errors' => ['fin' => ['Solo se pueden crear hasta 200 llaves por operación.']],
            ], 422);
        }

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
        $request->validate([
            'numero' => 'sometimes|required|integer|min:1|unique:llaves,numero,'.$id,
            'estado' => 'sometimes|required|in:disponible,en uso,mantenimiento,perdido',
            'motivo' => 'nullable|string|min:5|max:500',
        ]);

        return \Illuminate\Support\Facades\DB::transaction(function () use ($request, $id) {
            $llave = Llave::whereKey($id)->lockForUpdate()->firstOrFail();
            $cambiaNumero = $request->filled('numero') && (int) $request->numero !== (int) $llave->numero;
            $cambiaEstado = $request->filled('estado') && $request->estado !== $llave->estado;

            if (! $cambiaNumero && ! $cambiaEstado) {
                $this->authorize('llaves.editar');
            }
            if ($cambiaNumero) {
                $this->authorize('llaves.editar');
            }
            if ($cambiaEstado) {
                $enVisitaActiva = $llave->visitasConLlave()->where('visitas.estado', 'activo')->exists();
                if ($enVisitaActiva || $llave->estado === 'en uso') {
                    return response()->json([
                        'message' => 'No se puede cambiar manualmente el estado de una llave asignada a una visita activa.',
                    ], 422);
                }
                if ($request->estado === 'en uso') {
                    return response()->json([
                        'message' => 'Las llaves solo pasan a "en uso" al asignarse a una visita activa.',
                    ], 422);
                }
                if ($llave->estado === 'perdido' && $request->estado === 'disponible') {
                    $this->authorize('llaves.reponer');
                } else {
                    $this->authorize('llaves.administrar_estado');
                }
            }

            $antes = $llave->only(['numero', 'estado']);
            $llave->update($request->only(['numero', 'estado']));

            if ($cambiaNumero || $cambiaEstado) {
                app(\App\Services\AuditoriaOperativa::class)->registrar(
                    $request->user(),
                    'llave',
                    $llave->id,
                    $llave->wasChanged('estado') && $antes['estado'] === 'perdido' && $llave->estado === 'disponible' ? 'reponer' : 'actualizar',
                    $antes,
                    $llave->only(['numero', 'estado']),
                    $request->input('motivo') ?: 'Administración de llave #'.$llave->numero
                );
            }

            return response()->json([
                'message' => 'Llave actualizada exitosamente',
                'llave' => $llave,
            ]);
        });
    }

    /**
     * Eliminar llave del sistema (solo si no está en uso ni tiene historial de visitas)
     */
    public function destroy(Request $request, $id)
    {
        $this->authorize('llaves.administrar_estado');

        return \Illuminate\Support\Facades\DB::transaction(function () use ($request, $id) {
            $llave = Llave::whereKey($id)->lockForUpdate()->firstOrFail();

            if ($llave->estado === 'en uso' || $llave->visitasConLlave()->where('visitas.estado', 'activo')->exists()) {
                return response()->json(['message' => 'No se puede eliminar una llave que está en uso'], 422);
            }

            if ($llave->visitas()->exists()) {
                return response()->json([
                    'message' => 'La llave tiene visitas históricas registradas. Cámbiala a mantenimiento para conservar la trazabilidad.',
                ], 422);
            }

            $antes = $llave->only(['numero', 'estado']);
            $llave->delete();

            app(\App\Services\AuditoriaOperativa::class)->registrar(
                $request->user(),
                'llave',
                (int) $id,
                'eliminar_sin_historial',
                $antes,
                [],
                $request->input('motivo') ?: 'Retiro de llave sin historial #'.$antes['numero']
            );

            return response()->json(['message' => 'Llave eliminada']);
        });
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
            ->get()->unique('id')->values();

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
