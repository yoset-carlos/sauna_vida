<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Visita;
use App\Models\ConsumoVisita;
use App\Models\Inventario;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    /**
     * Obtener estadísticas resumidas para el Dashboard.
     */
    public function stats()
    {
        $usuario = request()->user();
        $puedeIngresos = $usuario->can('reportes.ver_ingresos');
        $puedeEgresos = $usuario->can('reportes.ver_egresos');
        $puedeVentas = $usuario->can('reportes.ver_ventas');
        $puedeHistoricos = $usuario->can('reportes.ver_historicos');
        $puedeClientes = $usuario->can('clientes.buscar');
        $caja = $this->cajaService->getCajaActiva();
        $visitasTurno = fn () => DB::table('visitas')->where('caja_id', $caja?->id ?? -1)->select('id');
        
        // 1. Balance actual (Efectivo en caja)
        $balance = $usuario->can('caja.ver_balance') && $caja ? $this->cajaService->calcularBalance($caja) : null;

        // 2. Servicios realizados hoy (acotados al turno actual si no hay permiso histórico)
        $serviciosHoy = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->when(! $puedeHistoricos, fn ($q) => $q->whereIn('consumos_visitas.visita_id', $visitasTurno()))
            ->whereNotNull('servicio_id')
            ->whereDate('created_at', now()->toDateString())
            ->count();

        // 3. Alertas de Stock (Productos con stock_actual < stock_minimo y que no sean de preparación)
        $alertasStock = Inventario::whereHas('producto', function($q) {
                $q->where('requiere_preparacion', false);
            })
            ->whereColumn('stock_actual', '<=', 'stock_minimo')
            ->count();

        // 4. Clientes activos 
        $clientesActivos = Visita::where('estado', 'activo')->count();

        // --- NUEVO: Datos para Widgets del Dashboard ---
        
        // Alertas detalladas
        $alertasStockDetalle = Inventario::with('producto:id,nombre')
            ->whereHas('producto', function($q) {
                $q->where('requiere_preparacion', false);
            })
            ->whereColumn('stock_actual', '<=', 'stock_minimo')
            ->take(6)
            ->get()
            ->map(function($inv) {
                return [
                    'id' => $inv->id,
                    'nombre' => $inv->producto->nombre ?? 'Producto Borrado',
                    'stock_actual' => $inv->stock_actual,
                    'stock_minimo' => $inv->stock_minimo
                ];
            });

        // Actividad Reciente (Visitas y Pagos)
        $visitas_recientes = Visita::with('cliente:id,nombre')->when(!$puedeHistoricos, fn ($q) => $q->where('estado', 'activo'))
            ->orderBy('updated_at', 'desc')
            ->take(6)
            ->get(['id', 'cliente_id', 'estado', 'created_at', 'updated_at']);
            
        $pagos_recientes = $puedeIngresos ? (\App\Models\Pago::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->with('visita.cliente:id,nombre')
            ->orderBy('created_at', 'desc')
            ->take(8)
            ->get(['id', 'visita_id', 'monto_total', 'medio_pago', 'created_at'])) : collect();

        $actividad = collect();
        
        foreach($visitas_recientes as $v) {
            $actividad->push([
                'id' => 'v' . $v->id,
                'tipo' => $v->estado === 'activo' ? 'ingreso' : 'salida',
                'descripcion' => $v->estado === 'activo' ? 'Nuevo ingreso registrado' : 'Visita finalizada',
                'cliente' => $v->cliente->nombre ?? 'Desconocido',
                'fecha' => ($v->estado === 'activo' || !$v->updated_at) ? $v->created_at : $v->updated_at,
                'monto' => null
            ]);
        }
        
        foreach($pagos_recientes as $p) {
            $actividad->push([
                'id' => 'p' . $p->id,
                'tipo' => 'pago',
                'descripcion' => 'Pago por ' . ucfirst($p->medio_pago),
                'cliente' => ($p->visita && $p->visita->cliente) ? $p->visita->cliente->nombre : 'Cliente Directo',
                'fecha' => $p->created_at,
                'monto' => $p->monto_total
            ]);
        }

        // 5. Egresos (Gastos)
        $egresos_recientes = $puedeEgresos ? (\App\Models\MovimientoCaja::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->where('tipo', 'egreso')
            ->orderBy('created_at', 'desc')
            ->take(5)
            ->get()) : collect();

        foreach($egresos_recientes as $e) {
            $actividad->push([
                'id' => 'e' . $e->id,
                'tipo' => 'gasto',
                'descripcion' => $e->descripcion,
                'cliente' => 'Gasto Administrativo',
                'fecha' => $e->created_at,
                'monto' => -$e->monto
            ]);
        }

        // 6. Ventas Directas (POS)
        $ventas_recientes = $puedeIngresos ? (\App\Models\Venta::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->with('cliente:id,nombre')
            ->orderBy('created_at', 'desc')
            ->take(5)
            ->get()) : collect();

        foreach($ventas_recientes as $vt) {
            $actividad->push([
                'id' => 'vt' . $vt->id,
                'tipo' => 'pago',
                'descripcion' => "Venta POS rápida",
                'cliente' => $vt->cliente->nombre ?? 'Venta Directa',
                'fecha' => $vt->created_at,
                'monto' => $vt->monto_total
            ]);
        }
        
        // Ordenar combinados por fecha desc y tomar 8
        $actividad_reciente = $actividad->sortByDesc('fecha')->take(8)->values();

        // 7. Datos para Gráfico de Ingresos (Últimos 7 días)
        \Carbon\Carbon::setLocale('es');
        $grafico_ingresos = collect();
        for ($i = 6; $i >= 0; $i--) {
            $date = now()->subDays($i)->toDateString();
            
            // Sin filtrar por estado, el gráfico contaba pagos anulados y pendientes como
            // ingresos. Es la primera cifra que ve el dueño al abrir el sistema y no
            // coincidía con el arqueo ni con el acta de turno.
            $ingresos_visitas = $puedeIngresos ? (\App\Models\Pago::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->where('estado', 'completado')
                ->whereDate('created_at', $date)->sum('monto_total')) : 0;
            $ingresos_ventas_directas = $puedeIngresos ? (\App\Models\Venta::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->whereDate('created_at', $date)->sum('monto_total')) : 0;
            $gastos = $puedeEgresos ? (\App\Models\MovimientoCaja::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->where('tipo', 'egreso')
                ->whereDate('created_at', $date)
                ->sum('monto')) : 0;

            $grafico_ingresos->push([
                'name' => now()->subDays($i)->isoFormat('ddd'), // Mie, Jue, Vie...
                'ingresos' => $ingresos_visitas + $ingresos_ventas_directas,
                'gastos' => $gastos,
                'fecha' => $date
            ]);
        }

        // 8. Datos para Gráfico de Categorías (Top productos/servicios hoy)
        $grafico_categorias = collect();
        
        $cat_servicios = $puedeVentas ? (DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->when(! $puedeHistoricos, fn ($q) => $q->whereIn('consumos_visitas.visita_id', $visitasTurno()))
            ->whereNotNull('servicio_id')
            ->whereDate('created_at', now()->toDateString())
            ->sum('subtotal')) : 0;
            
        $cat_productos_visitas = $puedeVentas ? (DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->when(! $puedeHistoricos, fn ($q) => $q->whereIn('consumos_visitas.visita_id', $visitasTurno()))
            ->whereNotNull('producto_id')
            ->whereDate('created_at', now()->toDateString())
            ->sum('subtotal')) : 0;
            
        $cat_ventas_directas = $puedeVentas ? (\App\Models\Venta::when(!$puedeHistoricos, fn ($q) => $q->where('caja_id', $caja?->id ?? -1))->whereDate('created_at', now()->toDateString())
            ->sum('monto_total')) : 0;

        $grafico_categorias = [
            ['name' => 'Servicios', 'value' => (float)$cat_servicios],
            ['name' => 'Productos', 'value' => (float)($cat_productos_visitas + $cat_ventas_directas)],
        ];

        // 9. Desglose detallado para paneles inferiores
        $servicios_breakdown = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->when(! $puedeHistoricos, fn ($q) => $q->whereIn('consumos_visitas.visita_id', $visitasTurno()))
            ->join('servicios', 'consumos_visitas.servicio_id', '=', 'servicios.id')
            ->whereNotNull('consumos_visitas.servicio_id')
            ->whereDate('consumos_visitas.created_at', now()->toDateString())
            ->select('servicios.nombre', DB::raw('count(*) as cantidad'))
            ->groupBy('servicios.id', 'servicios.nombre')
            ->orderByDesc('cantidad')
            ->take(3)
            ->get();

        // Mostrar TODOS los productos de categoría "Alquiler" con cuántos están alquilados
        $productosAlquiler = \App\Models\Producto::where('categoria', 'Alquiler')
            ->with('inventario:id,producto_id,stock_actual')
            ->get();

        $alquileresActivos = \App\Models\Alquiler::where('estado', 'en uso')
            ->select('producto_id', DB::raw('sum(cantidad) as total_alquilado'))
            ->groupBy('producto_id')
            ->pluck('total_alquilado', 'producto_id');

        $alquileres_resumen = $productosAlquiler->map(function($prod) use ($alquileresActivos) {
            $enUso = $alquileresActivos[$prod->id] ?? 0;
            $stockTotal = ($prod->inventario->stock_actual ?? 0) + $enUso;
            return [
                'nombre' => $prod->nombre,
                'alquilados' => (int) $enUso,
                'stock_total' => $stockTotal > 0 ? $stockTotal : 1,
            ];
        });


        $ventas_prod_visitas = $puedeVentas ? (DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->when(! $puedeHistoricos, fn ($q) => $q->whereIn('consumos_visitas.visita_id', $visitasTurno()))
            ->join('productos', 'consumos_visitas.producto_id', '=', 'productos.id')
            ->join('visitas', 'consumos_visitas.visita_id', '=', 'visitas.id')
            ->join('clientes', 'visitas.cliente_id', '=', 'clientes.id')
            ->whereNotNull('consumos_visitas.producto_id')
            ->whereDate('consumos_visitas.created_at', now()->toDateString())
            ->select('productos.nombre', 'consumos_visitas.subtotal', 'clientes.nombre as cliente_nombre')
            ->get()) : collect();

        $ventas_prod_directas = $puedeVentas ? (DB::table('venta_detalles')
            ->join('ventas', 'venta_detalles.venta_id', '=', 'ventas.id')
            ->when(! $puedeHistoricos, fn ($q) => $q->where('ventas.caja_id', $caja?->id ?? -1))
            ->join('productos', 'venta_detalles.producto_id', '=', 'productos.id')
            ->leftJoin('clientes', 'ventas.cliente_id', '=', 'clientes.id')
            ->whereDate('ventas.created_at', now()->toDateString())
            ->select('productos.nombre', 'venta_detalles.subtotal', DB::raw("COALESCE(clientes.nombre, 'Venta Directa') as cliente_nombre"))
            ->get()) : collect();

        $all_merged_ventas = $ventas_prod_visitas->concat($ventas_prod_directas)
            ->groupBy('nombre')
            ->map(function ($rows) use ($puedeClientes) {
                $clientes = $puedeClientes ? $rows->pluck('cliente_nombre')->unique()->values()->toArray() : [];
                return [
                    'nombre' => $rows->first()->nombre,
                    'total' => $rows->sum('subtotal'),
                    'clientes' => $clientes,
                ];
            });
            
        $ventas_productos_top = $all_merged_ventas->sortByDesc('total')->take(5)->values();

        $ventas_productos_total = $all_merged_ventas->sum('total');

        $resumen_caja = $usuario->can('caja.ver_resumen') && $caja ? $this->cajaService->obtenerResumen($caja) : null;
        $efectivoCajaActual = $resumen_caja ? (float) ($resumen_caja['desglose']['efectivo'] ?? 0) : 0;
        $yapeCajaActual = $resumen_caja ? (float) ($resumen_caja['desglose']['digital'] ?? 0) : 0;
        $ingresosCajaActual = $resumen_caja ? (float) $resumen_caja['ingresos_ventas'] : 0;

        $operacionesHoy = $caja
            ? (\App\Models\Pago::where('caja_id', $caja->id)->where('estado', 'completado')->count()
                + \App\Models\Venta::where('caja_id', $caja->id)->count())
            : 0;
        $ticketPromedioHoy = $operacionesHoy > 0 ? round($ingresosCajaActual / $operacionesHoy, 2) : 0;

        // Promedio de los 6 días previos con actividad (excluye hoy para no diluir la meta del día).
        $diasPreviosConVenta = $grafico_ingresos->slice(0, 6)->filter(fn ($d) => ($d['ingresos'] ?? 0) > 0);
        $promedioDiario7d = $diasPreviosConVenta->count() > 0
            ? round($diasPreviosConVenta->avg('ingresos'), 2)
            : 0;

        $visitasHoyRows = DB::table('visitas')
            ->when($caja, fn ($q) => $q->where('caja_id', $caja->id), fn ($q) => $q->whereDate('created_at', now()->toDateString()))
            ->get(['created_at', 'cantidad_adultos', 'cantidad_ninos']);
        $visitasHoy = $visitasHoyRows->count();
        $personasHoy = (int) $visitasHoyRows->sum(fn ($v) => (int) ($v->cantidad_adultos ?? 0) + (int) ($v->cantidad_ninos ?? 0));

        // Afluencia horaria y hora pico (hoy + últimos 30 días si tiene permiso histórico).
        $visitas30d = $puedeHistoricos
            ? DB::table('visitas')->where('created_at', '>=', now()->subDays(30))->get(['created_at', 'cantidad_adultos', 'cantidad_ninos'])
            : collect();

        $conteoHoyHora = [];
        foreach ($visitasHoyRows as $v) {
            if (!$v->created_at) continue;
            $h = (int) \Carbon\Carbon::parse($v->created_at)->format('G');
            $conteoHoyHora[$h] = ($conteoHoyHora[$h] ?? 0) + max(1, (int) ($v->cantidad_adultos ?? 0) + (int) ($v->cantidad_ninos ?? 0));
        }

        $conteoHistHora = [];
        foreach ($visitas30d as $v) {
            if (!$v->created_at) continue;
            $h = (int) \Carbon\Carbon::parse($v->created_at)->format('G');
            $conteoHistHora[$h] = ($conteoHistHora[$h] ?? 0) + max(1, (int) ($v->cantidad_adultos ?? 0) + (int) ($v->cantidad_ninos ?? 0));
        }

        $horasPresentes = array_merge(range(8, 22), array_keys($conteoHoyHora), array_keys($conteoHistHora));
        $horaMin = min($horasPresentes);
        $horaMax = max($horasPresentes);

        $afluenciaHoraria = collect(range($horaMin, $horaMax))->map(fn ($h) => [
            'hora' => sprintf('%02d:00', $h),
            'etiqueta' => sprintf('%02dh', $h),
            'hoy' => $conteoHoyHora[$h] ?? 0,
            'historico' => $conteoHistHora[$h] ?? 0,
        ])->values();

        $picoHist = $afluenciaHoraria->sortByDesc('historico')->first();
        $picoHoy = $afluenciaHoraria->sortByDesc('hoy')->first();
        $usarHistParaPico = $puedeHistoricos && $picoHist && $picoHist['historico'] > 0;
        $picoRef = $usarHistParaPico ? $picoHist : ($picoHoy && $picoHoy['hoy'] > 0 ? $picoHoy : null);
        $horaPico = $picoRef ? [
            'hora' => $picoRef['hora'],
            'rango' => $picoRef['hora'] . ' – ' . sprintf('%02d:00', ((int) substr($picoRef['hora'], 0, 2) + 1) % 24),
            'personas_hoy' => $picoRef['hoy'],
            'personas_30d' => $picoRef['historico'],
            'fuente' => $usarHistParaPico ? '30d' : 'hoy',
        ] : null;

        return response()->json((new \App\Http\Resources\DashboardResource([
            'balance' => $balance,
            'ingresos_caja_actual' => $ingresosCajaActual,
            'efectivo_caja_actual' => $efectivoCajaActual,
            'yape_caja_actual' => $yapeCajaActual,
            'egresos_caja_actual' => $resumen_caja ? (float)$resumen_caja['egresos'] : 0,
            'operaciones_hoy' => $operacionesHoy,
            'ticket_promedio_hoy' => $ticketPromedioHoy,
            'promedio_diario_7d' => $promedioDiario7d,
            'visitas_hoy' => $visitasHoy,
            'personas_hoy' => $personasHoy,
            'afluencia_horaria' => $afluenciaHoraria,
            'hora_pico' => $horaPico,
            'servicios_hoy' => $serviciosHoy,
            'alertas_stock' => $alertasStock,
            'clientes_activos' => $clientesActivos,
            'alertas_stock_detalle' => $alertasStockDetalle,
            'actividad_reciente' => $actividad_reciente,
            'grafico_ingresos' => $grafico_ingresos,
            'grafico_categorias' => $grafico_categorias,
            'servicios_breakdown' => $servicios_breakdown,
            'alquileres_resumen' => $alquileres_resumen,
            'ventas_productos_top' => $ventas_productos_top,
            'ventas_productos_all' => $all_merged_ventas->sortByDesc('total')->values(),
            'ventas_productos_total' => $ventas_productos_total,
            'llaves_pendientes' => DB::table('llave_visita')
                ->join('visitas', 'llave_visita.visita_id', '=', 'visitas.id')
                ->where('visitas.estado', 'activo')
                ->whereNull('llave_visita.devuelta_at')
                ->distinct()->count('llave_visita.llave_id'),
            'pedidos_pendientes' => \App\Models\ConsumoVisita::with(['producto:id,nombre,descripcion,precio,unidades_por_paquete,categoria,requiere_preparacion,es_alquiler,activo', 'servicio', 'visita.cliente', 'visita.llaves'])
                ->where('estado', 'pendiente')
                ->whereHas('visita', function($q) {
                    $q->where('estado', 'activo');
                })
                ->where(function($q) {
                    $q->whereNotNull('producto_id')
                      ->orWhereHas('servicio', function($sq) {
                          $sq->where('control_tiempo', false);
                      });
                })
                ->orderBy('created_at', 'asc')
                ->get(),
            'duchas_activas' => \App\Models\ConsumoVisita::with(['servicio', 'visita.cliente', 'visita.llaves'])
                ->whereNotNull('servicio_id')
                ->whereHas('servicio', function($q) {
                    $q->where('control_tiempo', true);
                })
                ->whereHas('visita', function($q) {
                    $q->where('estado', 'activo');
                })
                ->get()
                ->map(function($c) {
                    return [
                        'id' => $c->id,
                        'visitaId' => $c->visita_id,
                        'clienteNombre' => $c->visita->cliente->nombre ?? 'Cliente',
                        'llave' => $c->visita->llaves->first()->numero ?? 'N/A',
                        'startTime' => ($c->inicio_tiempo instanceof \Carbon\CarbonInterface) ? $c->inicio_tiempo->timestamp * 1000 : null,
                        'duration' => ($c->servicio->duracion_minutos ?? 15) * 60
                    ];
                }),
        ]))->resolve(request()));
    }
}
