<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Visita;
use App\Models\Llave;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ServicioClienteController extends Controller
{
    /**
     * Finalizar una visita y liberar la llave.
     */
    public function finalizarVisita(Request $request, $id)
    {
        $visita = Visita::findOrFail($id);

        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita ya no está activa'], 400);
        }

        // Validar alquileres pendientes (Hito 1.6)
        $pendientes = $visita->alquileres()->where('estado', 'en uso')->count();
        if ($pendientes > 0) {
            return response()->json([
                'message' => 'No se puede finalizar la visita. Hay ' . $pendientes . ' artículos pendientes de devolución.'
            ], 422);
        }

        return DB::transaction(function () use ($visita) {
            // Actualizar estado de visita
            $visita->update([
                'estado' => 'completado',
                'fecha_salida' => now(),
            ]);

            // Liberar todas las llaves (incluso si se reportaron como perdidas, ahora las restablecemos)
            $llaveIds = $visita->llaves()->pluck('llave_id');
            if ($llaveIds->isNotEmpty()) {
                \App\Models\Llave::whereIn('id', $llaveIds)->update([
                    'estado' => 'disponible'
                ]);
            }

            return response()->json([
                'message' => 'Visita finalizada y llave liberada con éxito',
                'visita' => $visita
            ]);
        });
    }

    /**
     * Listar visitas activas (quienes están en la sauna).
     */
    public function visitasActivas()
    {
        return response()->json(
            Visita::with(['cliente', 'llaves', 'consumos.producto', 'consumos.servicio'])
                ->withSum('consumos', 'subtotal')
                ->withSum('pagos', 'monto_total')
                ->withCount(['consumos as consumos_pendientes_count' => function($q) {
                    $q->where('estado', 'pendiente');
                }])
                ->where('estado', 'activo')
                ->get()
        );
    }

    /**
     * Listar historial de visitas finalizadas (personas que ya cancelaron su cuenta).
     */
    public function visitasFinalizadas()
    {
        return response()->json(
            Visita::with(['cliente', 'consumos.producto', 'consumos.servicio', 'llaves', 'pagos'])
                ->withSum('consumos', 'subtotal')
                ->withSum('pagos', 'monto_total')
                ->where('estado', 'completado')
                ->orderBy('fecha_salida', 'desc')
                ->take(50)
                ->get()
        );
    }

    /**
     * Gestionar (Añadir/Cambiar) llaves de una visita activa.
     */
    public function gestionarLlaves(Request $request, $id)
    {
        $request->validate([
            'llaves_ids' => 'required|array',
            'llaves_ids.*' => 'exists:llaves,id'
        ]);

        $visita = Visita::findOrFail($id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita no está activa'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $nuevasLlavesIds = $request->llaves_ids;
            $actualesLlavesIds = $visita->llaves()->pluck('llave_id')->toArray();

            // Llaves a quitar (estaban y ya no están)
            $aQuitar = array_diff($actualesLlavesIds, $nuevasLlavesIds);
            if (!empty($aQuitar)) {
                Llave::whereIn('id', $aQuitar)->update(['estado' => 'disponible']);
            }

            // Llaves a poner (no estaban y ahora están)
            $aPoner = array_diff($nuevasLlavesIds, $actualesLlavesIds);
            if (!empty($aPoner)) {
                // Validar que las nuevas estén disponibles
                $ocupadas = Llave::whereIn('id', $aPoner)->where('estado', '!=', 'disponible')->count();
                if ($ocupadas > 0) {
                    throw new \Exception("Una o más llaves seleccionadas ya no están disponibles.");
                }
                Llave::whereIn('id', $aPoner)->update(['estado' => 'en uso']);
            }

            $visita->llaves()->sync($nuevasLlavesIds);

            return response()->json([
                'message' => 'Llaves actualizadas correctamente',
                'visita' => $visita->load('llaves')
            ]);
        });
    }

    /**
     * Añadir una persona extra a una visita activa.
     */
    public function agregarPersona(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:adulto,nino'
        ]);

        $visita = Visita::findOrFail($id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita no está activa'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $esAdulto = $request->tipo === 'adulto';
            $campo = $esAdulto ? 'cantidad_adultos' : 'cantidad_ninos';
            $nombreServicio = $esAdulto ? 'Entrada Adulto' : 'Entrada Niño';
            $precio = $esAdulto ? 10.00 : 5.00;

            // 1. Incrementar contador en visita
            $visita->increment($campo);

            // 2. Buscar o crear el servicio
            $servicio = \App\Models\Servicio::firstOrCreate(
                ['nombre' => $nombreServicio],
                ['descripcion' => 'Acceso general ' . $request->tipo, 'precio' => $precio]
            );

            // 3. Crear el consumo
            \App\Models\ConsumoVisita::create([
                'visita_id' => $visita->id,
                'servicio_id' => $servicio->id,
                'cantidad' => 1,
                'precio_unitario' => $precio,
                'subtotal' => $precio,
                'descripcion' => 'ADICIONAL: ' . strtoupper($nombreServicio)
            ]);

            return response()->json([
                'message' => 'Persona añadida correctamente a la cuenta',
                'visita' => $visita->refresh()->load(['llaves', 'cliente'])
            ]);
        });
    }

    /**
     * Quitar una persona (adulto/niño) de una visita activa (corrección de error).
     */
    public function quitarPersona(Request $request, $id)
    {
        $request->validate([
            'tipo' => 'required|in:adulto,nino'
        ]);

        $visita = Visita::findOrFail($id);
        if ($visita->estado !== 'activo') {
            return response()->json(['message' => 'La visita no está activa'], 422);
        }

        return DB::transaction(function () use ($request, $visita) {
            $esAdulto = $request->tipo === 'adulto';
            $campo = $esAdulto ? 'cantidad_adultos' : 'cantidad_ninos';
            $nombreServicio = $esAdulto ? 'Entrada Adulto' : 'Entrada Niño';

            // 1. Verificar que haya al menos una persona de ese tipo
            if ($visita->$campo <= 0) {
                return response()->json(['message' => "No hay registradas personas de tipo " . $request->tipo], 422);
            }

            // 2. Buscar el ÚLTIMO consumo de este tipo de entrada
            // Primero buscamos el servicio_id
            $servicio = \App\Models\Servicio::where('nombre', $nombreServicio)->first();
            if (!$servicio) {
                return response()->json(['message' => "No se encontró el servicio de entrada"], 404);
            }

            $ultimoConsumo = \App\Models\ConsumoVisita::where('visita_id', $visita->id)
                ->where('servicio_id', $servicio->id)
                ->orderBy('created_at', 'desc')
                ->first();

            if (!$ultimoConsumo) {
                return response()->json(['message' => "No se encontró un registro de consumo para revertir"], 404);
            }

            // 3. Decrementar contador en visita
            $visita->decrement($campo);

            // 4. Revertir el consumo
            if ($ultimoConsumo->cantidad > 1) {
                $ultimoConsumo->decrement('cantidad', 1, [
                    'subtotal' => ($ultimoConsumo->cantidad - 1) * $ultimoConsumo->precio_unitario
                ]);
            } else {
                $ultimoConsumo->delete();
            }

            return response()->json([
                'message' => 'Persona retirada y cobro revertido correctamente',
                'visita' => $visita->refresh()->load(['llaves', 'cliente'])
            ]);
        });
    }

    /**
     * Reportar una llave como perdida.
     */
    public function reportarLlavePerdida(Request $request, $id, $llaveId)
    {
        $visita = Visita::findOrFail($id);
        $llave = Llave::findOrFail($llaveId);

        // Verificar que la llave pertenece a la visita
        if (!$visita->llaves->contains($llave->id)) {
            return response()->json(['message' => 'La llave no pertenece a esta visita'], 422);
        }

        return DB::transaction(function () use ($request, $visita, $llave) {
            // 1. Marcar llave como perdida
            $llave->update(['estado' => 'perdido']);

            $precioMulta = $request->input('precio_multa', 20.00); // Default 20.00 if not provided

            // 2. Registrar multa (Consumo)
            // Buscamos o creamos un servicio de "Multa Llave"
            $servicio = \App\Models\Servicio::firstOrCreate(
                ['nombre' => 'Multa Llave Perdida'],
                ['descripcion' => 'Cargo por pérdida de llave/brazalete', 'precio' => 20.00]
            );

            \App\Models\ConsumoVisita::create([
                'visita_id' => $visita->id,
                'servicio_id' => $servicio->id,
                'cantidad' => 1,
                'precio_unitario' => $precioMulta,
                'subtotal' => $precioMulta,
                'descripcion' => 'MULTA: LLAVE N° ' . $llave->numero . ' PERDIDA',
                'estado' => 'entregado'
            ]);

            return response()->json([
                'message' => 'Llave reportada como perdida y multa aplicada',
                'llave' => $llave,
                'visita' => $visita->refresh()
                    ->load(['llaves', 'cliente'])
                    ->loadSum('consumos', 'subtotal')
                    ->loadSum('pagos', 'monto_total')
            ]);
        });
    }

    /**
     * Eliminar visita (cancelar ingreso).
     */
    public function destroy($id)
    {
        try {
            $visita = Visita::with(['pagos', 'consumos', 'cliente'])->findOrFail($id);
            
            return DB::transaction(function () use ($visita) {
                
                // 1. Devolver Stock de Inventario
                foreach ($visita->consumos as $consumo) {
                    if ($consumo->producto_id) {
                        $inv = \App\Models\Inventario::where('producto_id', $consumo->producto_id)->first();
                        if ($inv) {
                            $inv->increment('stock_actual', $consumo->cantidad);
                        }
                    }
                }

                // 2. Liberar las llaves
                $llaveIds = $visita->llaves()->pluck('llave_id');
                if ($llaveIds->isNotEmpty()) {
                    \App\Models\Llave::whereIn('id', $llaveIds)->update([
                        'estado' => 'disponible'
                    ]);
                }

                // 3. Eliminar todo físicamente en cascada
                // Encontrar y eliminar los Movimientos de Caja asociados a los pagos de esta visita
                $pagos = $visita->pagos()->get();
                foreach ($pagos as $pago) {
                    // Primero intentar por pago_id (nuevo sistema robusto)
                    $deleted = \App\Models\MovimientoCaja::where('pago_id', $pago->id)->delete();
                    
                    // Fallback para registros antiguos sin pago_id
                    if ($deleted === 0) {
                        \App\Models\MovimientoCaja::where('caja_id', $pago->caja_id)
                            ->where('tipo', 'ingreso')
                            ->where('monto', $pago->monto_total)
                            ->where(function($q) use ($pago) {
                                $clienteNombre = $pago->visita->cliente->nombre ?? '';
                                $q->where('descripcion', 'like', "%{$clienteNombre}%");
                            })
                            ->delete();
                    }
                }

                $visita->llaves()->detach();
                $visita->alquileres()->delete();
                $visita->consumos()->delete();
                $visita->pagos()->delete();
                $visita->delete();

                return response()->json([
                    'message' => 'Cuenta eliminada por completo y stock devuelto con éxito'
                ]);
            });
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'No se pudo eliminar: ' . $e->getMessage()
            ], 500);
        }
    }
}
