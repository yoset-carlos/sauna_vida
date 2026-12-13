<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ClienteController extends Controller
{
    /** Clientes por página cuando la petición no pide otra cosa. */
    private const POR_PAGINA = 50;

    /**
     * Listado de clientes, paginado.
     *
     * Devolvía las 1607 filas de golpe, cada una con su última visita. Nadie lo notaba
     * porque ninguna pantalla lo llamaba, pero la pantalla de búsqueda de clientes que
     * está prevista habría nacido lenta.
     *
     * Respuesta: el envoltorio estándar de Laravel — `data`, `current_page`, `last_page`,
     * `total`, `per_page`. El frontend lee `data` y usa `last_page` para el botón de
     * siguiente página.
     *
     * Parámetros: `search` (nombre, DNI o número de llave de una visita activa),
     * `tipo` (`vip` = más de 5 visitas, `std` = 5 o menos), `sort` (`recientes` |
     * `frecuentes`), `per_page` y `page`.
     */
    public function index(Request $request)
    {
        $request->validate([
            'search' => 'nullable|string|max:100',
            'tipo' => 'nullable|in:all,vip,std',
            'sort' => 'nullable|in:recientes,frecuentes',
            'per_page' => 'nullable|integer|min:1|max:200',
        ]);

        $query = Cliente::withCount('visitas')
            ->with(['visitas' => function ($q) {
                $q->latest()->limit(1);
            }]);

        if ($request->filled('search')) {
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

        // `withCount` mete `visitas_count` como subconsulta en el SELECT, y HAVING sobre
        // un alias así no es fiable al paginar (el COUNT de la paginación descarta el
        // SELECT). Se repite la condición como subconsulta en el WHERE.
        if ($request->filled('tipo') && $request->tipo !== 'all') {
            $comparador = $request->tipo === 'vip' ? '>' : '<=';

            $query->whereRaw(
                "(SELECT COUNT(*) FROM visitas WHERE visitas.cliente_id = clientes.id) {$comparador} ?",
                [5]
            );
        }

        if ($request->sort === 'recientes') {
            $query->orderBy('created_at', 'desc');
        } else {
            $query->orderBy('visitas_count', 'desc');
        }

        // Desempate estable: sin él, dos clientes con el mismo número de visitas pueden
        // salir en distinto orden entre páginas y alguno aparecer dos veces o ninguna.
        $query->orderBy('clientes.id', 'desc');

        return response()->json(
            $query->paginate((int) $request->query('per_page', self::POR_PAGINA))
        );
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

        // La columna es `monto_total`, no `monto`; sum('monto') sobre un atributo ausente
        // devuelve 0 sin error, así que total_gastado siempre salía en cero.
        // Solo cuentan los pagos completados: uno anulado no es dinero gastado.
        $totalGastado = 0;
        foreach ($cliente->visitas as $visita) {
            $totalGastado += $visita->pagos->where('estado', 'completado')->sum('monto_total');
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
        return $this->establecerEstado((int) $id, 'inactivo');
    }

    public function reactivar(int $id)
    {
        return $this->establecerEstado($id, 'activo');
    }

    private function establecerEstado(int $id, string $estado)
    {
        return DB::transaction(function () use ($id, $estado) {
            $cliente = Cliente::whereKey($id)->lockForUpdate()->firstOrFail();
            $this->authorize($estado === 'activo' ? 'reactivar' : 'desactivar', $cliente);
            $antes = $cliente->only(['estado']);
            $cliente->update(['estado' => $estado]);
            app(\App\Services\AuditoriaOperativa::class)->registrar(request()->user(), 'cliente', $id, $estado === 'activo' ? 'reactivar' : 'desactivar', $antes, ['estado' => $estado], 'Cambio de acceso del cliente; historial financiero conservado');
            return response()->json(['message' => 'Estado actualizado sin borrar historial.', 'cliente' => $cliente]);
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
