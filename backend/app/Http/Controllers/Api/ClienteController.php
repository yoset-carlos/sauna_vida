<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ClienteController extends Controller
{
    /**
     * Listado de clientes con estadísticas básicas.
     */
    public function index(Request $request)
    {
        $query = Cliente::withCount('visitas')
            ->with(['visitas' => function ($q) {
                $q->latest()->limit(1);
            }]);

        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('nombre', 'LIKE', "%$search%")
                  ->orWhere('dni', 'LIKE', "%$search%")
                  ->orWhereHas('visitas', function($vq) use ($search) {
                      $vq->where('estado', 'activo')
                         ->whereHas('llaves', function($lq) use ($search) {
                             $lq->where('numero', 'LIKE', "%$search%");
                         });
                  });
            });
        }

        if ($request->has('tipo') && $request->tipo != 'all') {
            if ($request->tipo === 'vip') {
                $query->having('visitas_count', '>', 5);
            } else if ($request->tipo === 'std') {
                $query->having('visitas_count', '<=', 5);
            }
        }

        if ($request->has('sort')) {
            if ($request->sort === 'recientes') {
                $query->orderBy('created_at', 'desc');
            } else if ($request->sort === 'frecuentes') {
                $query->orderBy('visitas_count', 'desc');
            }
        } else {
            $query->orderBy('visitas_count', 'desc');
        }

        $clientes = $query->get();

        return response()->json($clientes);
    }

    /**
     * Detalle completo de un cliente con historial.
     */
    public function show($id)
    {
        $cliente = Cliente::with([
            'visitas.pagos',
            'visitas.consumos.producto',
            'visitas.consumos.servicio',
        ])->findOrFail($id);

        // Calcular estadísticas avanzadas
        $totalGastado = 0;
        foreach ($cliente->visitas as $visita) {
            $totalGastado += $visita->pagos->sum('monto');
        }

        return response()->json([
            'cliente' => $cliente,
            'stats' => [
                'total_visitas' => $cliente->visitas->count(),
                'total_gastado' => $totalGastado,
                'ultima_visita' => $cliente->visitas->max('created_at'),
            ]
        ]);
    }

    /**
     * Eliminar un cliente y todos sus registros asociados (Forzado).
     */
    public function destroy($id)
    {
        return DB::transaction(function () use ($id) {
            $cliente = Cliente::findOrFail($id);

            // Eliminar registros asociados para evitar errores de llave foránea
            // Primero eliminar MovimientoCaja vinculados a los pagos del cliente
            $pagoIds = DB::table('pagos')->where('cliente_id', $id)->pluck('id');
            if ($pagoIds->count() > 0) {
                // Por pago_id (sistema nuevo)
                DB::table('movimientos_caja')->whereIn('pago_id', $pagoIds)->delete();
                // Fallback: por nombre del cliente en descripcion
                DB::table('movimientos_caja')
                    ->where('descripcion', 'like', '%' . $cliente->nombre . '%')
                    ->where('tipo', 'ingreso')
                    ->delete();
            }

            DB::table('pagos')->where('cliente_id', $id)->delete();
            DB::table('alquileres')->where('cliente_id', $id)->delete();
            
            // Las visitas suelen tener consumos, llaves asociadas, etc.
            $visitasIds = DB::table('visitas')->where('cliente_id', $id)->pluck('id');
            if ($visitasIds->count() > 0) {
                // Liberar las llaves forzadamente para que vuelvan a estar disponibles
                $llavesIds = DB::table('llave_visita')->whereIn('visita_id', $visitasIds)->pluck('llave_id');
                if ($llavesIds->count() > 0) {
                    DB::table('llaves')->whereIn('id', $llavesIds)->update(['estado' => 'disponible']);
                }

                DB::table('consumos_visitas')->whereIn('visita_id', $visitasIds)->delete();
                DB::table('llave_visita')->whereIn('visita_id', $visitasIds)->delete();
                DB::table('visitas')->whereIn('id', $visitasIds)->delete();
            }

            $cliente->delete();

            return response()->json([
                'message' => 'Cliente y todo su historial eliminados permanentemente.'
            ]);
        });
    }

    /**
     * Actualizar datos de un cliente
     */
    public function update(Request $request, $id)
    {
        $cliente = Cliente::findOrFail($id);

        $request->validate([
            'nombre' => 'required|string|max:255',
            'dni' => 'nullable|string|max:20|unique:clientes,dni,' . $id,
            'telefono' => 'nullable|string|max:20',
        ]);

        $cliente->update($request->only(['nombre', 'dni', 'telefono']));

        return response()->json([
            'message' => 'Cliente actualizado exitosamente',
            'cliente' => $cliente
        ]);
    }
}
