<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MovimientoCaja;
use App\Models\ConsumoVisita;
use App\Models\Pago;
use App\Models\Caja;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReporteController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    /**
     * Obtener el resumen de la sesión de caja actual.
     */
    public function sessionReport()
    {
        $caja = $this->cajaService->getCajaActiva() ?? Caja::latest()->first();
        
        if (!$caja) {
            return response()->json(['message' => 'No hay registros de caja'], 404);
        }

        $this->authorize('ver', $caja);
        return $this->generateFullReport($caja);
    }

    /**
     * Obtener el resumen de una caja (sesión) específica (histórica).
     */
    public function cajaReport($id)
    {
        $caja = Caja::with('user')->find($id);
        
        if (!$caja) {
            return response()->json(['message' => 'Caja no encontrada'], 404);
        }

        $this->authorize('ver', $caja);
        return $this->generateFullReport($caja);
    }

    /**
     * Ayudante para generar el reporte completo de una sesión.
     */
    private function generateFullReport(Caja $caja)
    {
        // 1. Resumen por medio de pago (Ingresos)
        $pagosPorMetodo = MovimientoCaja::where('caja_id', $caja->id)
            ->where('tipo', 'ingreso')
            ->select('medio_pago', DB::raw('SUM(monto) as total'))
            ->groupBy('medio_pago')
            ->get();

        // 2. Resumen por tipo de movimiento (Ingresos vs Egresos)
        $resumenFlujo = MovimientoCaja::where('caja_id', $caja->id)
            ->select('tipo', DB::raw('SUM(monto) as total'))
            ->groupBy('tipo')
            ->get();

        // 3. Detalle de consumos realizados en esta sesión
        $consumosRaw = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->join('visitas', 'consumos_visitas.visita_id', '=', 'visitas.id')
            ->leftJoin('productos', 'consumos_visitas.producto_id', '=', 'productos.id')
            ->leftJoin('servicios', 'consumos_visitas.servicio_id', '=', 'servicios.id')
            ->where('visitas.caja_id', $caja->id)
            ->select(
                DB::raw('COALESCE(productos.nombre, servicios.nombre) as item'),
                'consumos_visitas.cantidad',
                'consumos_visitas.subtotal',
                DB::raw("CASE WHEN servicios.id IS NOT NULL THEN 'servicio' WHEN productos.categoria = 'alquiler' THEN 'alquiler' ELSE 'producto' END as categoria")
            )
            ->get();

        $ventasRaw = DB::table('venta_detalles')
            ->join('ventas', 'venta_detalles.venta_id', '=', 'ventas.id')
            ->join('productos', 'venta_detalles.producto_id', '=', 'productos.id')
            ->where('ventas.caja_id', $caja->id)
            ->select(
                'productos.nombre as item',
                'venta_detalles.cantidad',
                'venta_detalles.subtotal',
                DB::raw("'producto' as categoria")
            )
            ->get();

        $consumosDetalle = $consumosRaw->concat($ventasRaw)->groupBy(function($item) {
            return $item->item . '|' . $item->categoria;
        })->map(function($group) {
            $first = $group->first();
            return [
                'item' => $first->item,
                'categoria' => $first->categoria,
                'total_cantidad' => $group->sum('cantidad'),
                'total_monto' => $group->sum('subtotal')
            ];
        })->values();

        // 4. Resumen de Alquileres
        $alquileresResumen = DB::table('alquileres')
            ->join('productos', 'alquileres.producto_id', '=', 'productos.id')
            ->whereIn('alquileres.visita_id', function($query) use ($caja) {
                $query->select('id')->from('visitas')->where('caja_id', $caja->id);
            })
            ->select(
                'alquileres.estado',
                DB::raw('COUNT(*) as cantidad'),
                DB::raw('SUM(alquileres.precio_unitario * alquileres.cantidad) as total_estimado')
            )
            ->groupBy('alquileres.estado')
            ->get();

        $resumenBasico = $this->cajaService->obtenerResumen($caja);

        // 5. Resumen de Visitas
        $visitasResumen = DB::table('visitas')
            ->where('caja_id', $caja->id)
            ->select(
                DB::raw('SUM(cantidad_adultos) as adultos'),
                DB::raw('SUM(cantidad_ninos) as ninos'),
                DB::raw('COUNT(*) as total_visitas')
            )
            ->first();

        // 6. Detalle de Egresos
        $egresosDetalle = MovimientoCaja::where('caja_id', $caja->id)
            ->where('tipo', 'egreso')
            ->select('descripcion', 'monto', 'created_at')
            ->get();

        // 7. Listado cronológico de pagos (cuentas + ventas directas)
        $pagosCuentas = Pago::with('cliente')
            ->where('caja_id', $caja->id)
            ->where('estado', 'completado')
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(function($p) {
                return [
                    'hora' => $p->created_at ? $p->created_at->format('H:i') : '--:--',
                    'cliente' => $p->cliente ? $p->cliente->nombre : 'Anónimo',
                    'metodo' => $p->medio_pago,
                    'monto' => (float)$p->monto_total,
                    'created_at' => $p->created_at,
                ];
            });

        $ventasDirectas = \App\Models\Venta::with('detalles.producto')
            ->where('caja_id', $caja->id)
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(function($v) {
                $items = $v->detalles->map(fn($d) => $d->producto->nombre ?? 'Producto')->join(', ');
                return [
                    'hora' => $v->created_at ? $v->created_at->format('H:i') : '--:--',
                    'cliente' => 'Venta Rápida: ' . $items,
                    'metodo' => $v->medio_pago,
                    'monto' => (float)$v->monto_total,
                    'created_at' => $v->created_at,
                ];
            });

        $pagosDia = $pagosCuentas->concat($ventasDirectas)
            ->sortBy('created_at')
            ->values()
            ->map(function($item) {
                unset($item['created_at']);
                return $item;
            });

        // 8. Listado de Anulaciones
        $anulacionesDia = Pago::with(['cliente', 'visita.llavesHistoricas', 'usuarioAnulador'])
            ->where('caja_id', $caja->id)
            ->where('estado', 'anulado')
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(function($p) {
                return [
                    'hora' => $p->created_at ? $p->created_at->format('H:i') : '--:--',
                    'llave' => $p->visita && $p->visita->llavesHistoricas->isNotEmpty() ? '#' . $p->visita->llavesHistoricas->pluck('numero')->unique()->join(', #') : '---',
                    'cliente' => $p->cliente ? $p->cliente->nombre : 'Anónimo',
                    'monto' => (float)$p->monto_total,
                    'motivo' => $p->motivo_anulacion ?? 'Sin motivo registrado',
                    'usuario' => $p->usuarioAnulador ? $p->usuarioAnulador->name : 'N/A'
                ];
            });

        // 9. Detalle de ventas por cliente (Ventas de turno por persona)
        $ventasCliente = Pago::with(['cliente', 'visita.llavesHistoricas'])
            ->where('caja_id', $caja->id)
            ->where('estado', 'completado')
            ->get()
            ->groupBy(function($p) {
                return $p->visita_id ?? ('p-' . $p->id);
            })
            ->map(function($group) {
                $first = $group->first();
                return [
                    'cliente' => $first->cliente ? $first->cliente->nombre : 'Anónimo',
                    'llave' => $first->visita && $first->visita->llavesHistoricas->isNotEmpty() ? '#' . $first->visita->llavesHistoricas->pluck('numero')->unique()->join(', #') : '---',
                    'total_gastado' => (float)$group->sum('monto_total')
                ];
            })
            ->values();

        $turnoUnico = [
            [
                'id' => $caja->id,
                'cajero' => $caja->user->name ?? 'Admin',
                'apertura' => $caja->fecha_apertura,
                'cierre' => $caja->fecha_cierre,
                'monto_inicial' => (float)$caja->monto_inicial,
                'ventas_efectivo' => (float)$resumenBasico['desglose']['efectivo'],
                'ventas_digital' => (float)$resumenBasico['desglose']['digital'],
                'egresos' => (float)$resumenBasico['egresos'],
                'diferencia' => $caja->diferencia !== null ? (float)$caja->diferencia : null,
                'estado' => $caja->estado
            ]
        ];

        return response()->json([
            'caja_info' => [
                'id' => $caja->id,
                'fecha_apertura' => $caja->fecha_apertura,
                'fecha_cierre' => $caja->fecha_cierre,
                'monto_inicial' => (float)$caja->monto_inicial,
                'admin_name' => $caja->user ? $caja->user->name : 'admin',
                'estado' => $caja->estado,
                'monto_final' => (float)$caja->monto_final,
                'saldo_fisico' => $caja->saldo_fisico !== null ? (float)$caja->saldo_fisico : null,
                // Null en los cierres anteriores al conteo por denominaciones.
                'desglose_efectivo' => $caja->desglose_efectivo,
                'diferencia' => (float)$caja->diferencia,
                'observaciones' => $caja->observaciones,
            ],
            'pagos_metodo' => $pagosPorMetodo,
            'flujo_caja' => $resumenFlujo,
            'visitas_resumen' => $visitasResumen,
            'egresos_detalle' => $egresosDetalle,
            'consumos_resumen' => $consumosDetalle,
            'alquileres_resumen' => $alquileresResumen,
            'pagos_dia' => $pagosDia,
            'anulaciones_dia' => $anulacionesDia,
            'ventas_cliente' => $ventasCliente,
            'ventas_total' => (float)($resumenBasico['desglose']['efectivo'] + $resumenBasico['desglose']['digital']),
            'egresos_total' => (float)$resumenBasico['egresos'],
            'balance_actual' => (float)(($resumenBasico['desglose']['efectivo'] + $resumenBasico['desglose']['digital']) - $resumenBasico['egresos']),
            'desglose_auditoria' => [
                'tipo' => 'turnos',
                'datos' => $turnoUnico
            ]
        ]);
    }

    /**
     * Obtener un reporte consolidado por rango de fechas.
     */
    public function rangeReport(Request $request)
    {
        $request->validate([
            'desde' => 'required|date',
            'hasta' => 'required|date',
        ]);

        $usuario = $request->user();
        $puedeIngresos = $usuario->can('reportes.ver_ingresos');
        $puedeEgresos = $usuario->can('reportes.ver_egresos');
        $puedeVentas = $usuario->can('reportes.ver_ventas');

        $desde = $request->query('desde') . ' 00:00:00';
        $hasta = $request->query('hasta') . ' 23:59:59';

        // 1. Resumen por medio de pago (Ingresos)
        $pagosPorMetodo = $puedeIngresos ? MovimientoCaja::whereBetween('created_at', [$desde, $hasta])
            ->where('tipo', 'ingreso')
            ->select('medio_pago', DB::raw('SUM(monto) as total'))
            ->groupBy('medio_pago')
            ->get() : collect();

        // 2. Resumen por tipo de movimiento (Ingresos vs Egresos)
        $resumenFlujo = MovimientoCaja::whereBetween('created_at', [$desde, $hasta])
            ->select('tipo', DB::raw('SUM(monto) as total'))
            ->groupBy('tipo')
            ->get()
            ->filter(fn ($fila) => ($fila->tipo === 'ingreso' && $puedeIngresos) || ($fila->tipo === 'egreso' && $puedeEgresos))
            ->values();

        // 3. Detalle de consumos realizados
        $consumosDetalle = collect();
        if ($puedeVentas) {
            $consumosRaw = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
                ->leftJoin('productos', 'consumos_visitas.producto_id', '=', 'productos.id')
                ->leftJoin('servicios', 'consumos_visitas.servicio_id', '=', 'servicios.id')
                ->whereBetween('consumos_visitas.created_at', [$desde, $hasta])
                ->select(
                    DB::raw('COALESCE(productos.nombre, servicios.nombre) as item'),
                    'consumos_visitas.cantidad',
                    'consumos_visitas.subtotal'
                )
                ->get();

            $ventasRaw = DB::table('venta_detalles')
                ->leftJoin('productos', 'venta_detalles.producto_id', '=', 'productos.id')
                ->whereBetween('venta_detalles.created_at', [$desde, $hasta])
                ->select(
                    'productos.nombre as item',
                    'venta_detalles.cantidad',
                    'venta_detalles.subtotal'
                )
                ->get();

            $consumosDetalle = $consumosRaw->concat($ventasRaw)->groupBy('item')->map(function($group) {
                $first = $group->first();
                return [
                    'item' => $first->item,
                    'total_cantidad' => $group->sum('cantidad'),
                    'total_monto' => $group->sum('subtotal')
                ];
            })->values();
        }

        // 4. Resumen de Alquileres
        $alquileresResumen = DB::table('alquileres')
            ->whereBetween('created_at', [$desde, $hasta])
            ->select(
                'estado',
                DB::raw('COUNT(*) as cantidad'),
                DB::raw('SUM(precio_unitario * cantidad) as total_estimado')
            )
            ->groupBy('estado')
            ->get();

        // 5. Resumen de Visitas
        $visitasResumen = DB::table('visitas')
            ->whereBetween('created_at', [$desde, $hasta])
            ->select(
                DB::raw('SUM(cantidad_adultos) as adultos'),
                DB::raw('SUM(cantidad_ninos) as ninos'),
                DB::raw('COUNT(*) as total_visitas')
            )
            ->first();

        // 6. Detalle de Egresos
        $egresosDetalle = $puedeEgresos ? MovimientoCaja::whereBetween('created_at', [$desde, $hasta])
            ->where('tipo', 'egreso')
            ->select('descripcion', 'monto', 'created_at')
            ->get() : collect();

        // Se excluyen los movimientos con `compra_id`: la "DEVOLUCION POR ANULACION DE
        // COMPRA" es un ingreso de caja, pero no es una venta — es la reversión de un
        // egreso. Contarla inflaba las ventas del período.
        $ventasTotal = $puedeIngresos ? MovimientoCaja::whereBetween('created_at', [$desde, $hasta])
            ->where('tipo', 'ingreso')
            ->where('descripcion', '!=', 'Apertura de caja')
            ->whereNull('compra_id')
            ->sum('monto') : null;

        $egresosTotal = $puedeEgresos ? MovimientoCaja::whereBetween('created_at', [$desde, $hasta])
            ->where('tipo', 'egreso')
            ->sum('monto') : null;

        // 7. Detalle por cliente en rango
        $ventasCliente = ($puedeIngresos && $usuario->can('clientes.buscar')) ? Pago::with(['cliente', 'visita.llavesHistoricas'])
            ->whereBetween('created_at', [$desde, $hasta])
            ->where('estado', 'completado')
            ->get()
            ->groupBy(function($p) {
                return $p->visita_id ?? ('p-' . $p->id);
            })
            ->map(function($group) {
                $first = $group->first();
                return [
                    'cliente' => $first->cliente ? $first->cliente->nombre : 'Anónimo',
                    'llave' => $first->visita && $first->visita->llavesHistoricas->isNotEmpty() ? '#' . $first->visita->llavesHistoricas->pluck('numero')->unique()->join(', #') : '---',
                    'total_gastado' => (float)$group->sum('monto_total')
                ];
            })
            ->values() : collect();

        $isSingleDay = (explode(' ', $desde)[0] === explode(' ', $hasta)[0]);

        if ($isSingleDay) {
            // Turnos del día
            $fechaDia = explode(' ', $desde)[0];
            $turnos = Caja::with('user')
                ->whereDate('fecha_apertura', $fechaDia)
                ->orderBy('fecha_apertura', 'asc')
                ->get()
                ->map(function($c) use ($puedeIngresos, $puedeEgresos) {
                    $resumen = $this->cajaService->obtenerResumen($c);
                    return [
                        'id' => $c->id,
                        'cajero' => $c->user->name ?? 'Admin',
                        'apertura' => $c->fecha_apertura,
                        'cierre' => $c->fecha_cierre,
                        'monto_inicial' => $puedeIngresos ? (float)$c->monto_inicial : null,
                        'ventas_efectivo' => $puedeIngresos ? (float)$resumen['desglose']['efectivo'] : null,
                        'ventas_digital' => $puedeIngresos ? (float)$resumen['desglose']['digital'] : null,
                        'egresos' => $puedeEgresos ? (float)$resumen['egresos'] : null,
                        'diferencia' => ($puedeIngresos && $puedeEgresos && $c->diferencia !== null) ? (float)$c->diferencia : null,
                        'estado' => $c->estado
                    ];
                });
            $desgloseAuditoria = [
                'tipo' => 'turnos',
                'datos' => $turnos
            ];
        } else {
            // Desglose por día del rango
            $dias = DB::table('movimientos_caja')
                ->select(
                    DB::raw('DATE(created_at) as fecha'),
                    DB::raw("SUM(CASE WHEN tipo = 'ingreso' AND descripcion != 'Apertura de caja' AND medio_pago = 'efectivo' THEN monto WHEN tipo = 'ingreso' AND medio_pago = 'mixto' THEN monto_efectivo ELSE 0 END) as efectivo"),
                    DB::raw("SUM(CASE WHEN tipo = 'ingreso' AND medio_pago = 'yape' THEN monto WHEN tipo = 'ingreso' AND medio_pago = 'mixto' THEN monto_yape ELSE 0 END) as yape"),
                    DB::raw("SUM(CASE WHEN tipo = 'egreso' THEN (CASE WHEN medio_pago = 'mixto' THEN monto_efectivo ELSE monto END) ELSE 0 END) as gastos")
                )
                ->whereBetween('created_at', [$desde, $hasta])
                ->groupBy(DB::raw('DATE(created_at)'))
                ->orderBy('fecha', 'asc')
                ->get()
                ->map(function($d) use ($puedeIngresos, $puedeEgresos) {
                    return [
                        'fecha' => $d->fecha,
                        'efectivo' => $puedeIngresos ? (float)$d->efectivo : null,
                        'yape' => $puedeIngresos ? (float)$d->yape : null,
                        'gastos' => $puedeEgresos ? (float)$d->gastos : null,
                        'neto' => ($puedeIngresos && $puedeEgresos) ? (float)($d->efectivo + $d->yape - $d->gastos) : null,
                    ];
                });
            $desgloseAuditoria = [
                'tipo' => 'dias',
                'datos' => $dias
            ];
        }

        $balanceRango = ($puedeIngresos && $puedeEgresos) ? (float)($ventasTotal - $egresosTotal) : null;

        return response()->json([
            'rango' => ['desde' => $desde, 'hasta' => $hasta],
            'caja_info' => [
                'id' => null,
                'fecha_apertura' => $desde,
                'fecha_cierre' => $hasta,
                'monto_inicial' => 0,
                'admin_name' => 'Histórico',
                'estado' => 'cerrada',
                'monto_final' => $balanceRango,
            ],
            'pagos_metodo' => $pagosPorMetodo,
            'flujo_caja' => $resumenFlujo,
            'visitas_resumen' => $visitasResumen,
            'egresos_detalle' => $egresosDetalle,
            'consumos_resumen' => $consumosDetalle,
            'alquileres_resumen' => $alquileresResumen,
            'ventas_cliente' => $ventasCliente,
            'ventas_total' => $ventasTotal !== null ? (float)$ventasTotal : null,
            'egresos_total' => $egresosTotal !== null ? (float)$egresosTotal : null,
            'balance_actual' => $balanceRango,
            'desglose_auditoria' => $desgloseAuditoria
        ]);
    }

    /**
     * Obtener un reporte de inventario detallado.
     */
    public function inventoryReport(Request $request)
    {
        $usuario = $request->user();
        $puedeCostos = $usuario->can('reportes.ver_ganancias');
        $puedeHistoricos = $usuario->can('reportes.ver_historicos');
        $cajaActual = app(\App\Services\CajaService::class)->getCajaActiva();
        $desde = $request->query('desde', now()->startOfWeek()->format('Y-m-d')) . ' 00:00:00';
        $hasta = $request->query('hasta', now()->endOfWeek()->format('Y-m-d')) . ' 23:59:59';

        if (!$usuario->can('reportes.ver_ventas')) return response()->json(['rango' => ['desde' => $desde, 'hasta' => $hasta], 'stock_status' => app(\App\Actions\Inventario\ConsultarEstadoStock::class)->ejecutar()]);

        // 1. Productos más vendidos
        $consumosTop = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')->when(!$puedeHistoricos, fn ($q) => $q->whereIn('consumos_visitas.visita_id', DB::table('visitas')->where('caja_id', $cajaActual?->id ?? -1)->select('id')))
            ->leftJoin('productos', 'consumos_visitas.producto_id', '=', 'productos.id')
            ->whereBetween('consumos_visitas.created_at', [$desde, $hasta])
            ->whereNotNull('consumos_visitas.producto_id')
            ->select(
                'productos.nombre',
                DB::raw('SUM(consumos_visitas.cantidad) as vendidos'),
                DB::raw('SUM(consumos_visitas.subtotal) as ingresos'),
                $puedeCostos ? DB::raw('SUM(consumos_visitas.cantidad * COALESCE(consumos_visitas.costo_unitario, 0)) as costo') : DB::raw('NULL as costo'),
                $puedeCostos ? DB::raw('SUM(CASE WHEN consumos_visitas.costo_unitario IS NULL THEN 1 ELSE 0 END) as lineas_sin_costo') : DB::raw('NULL as lineas_sin_costo'),
                DB::raw("'producto' as tipo")
            )
            ->groupBy('productos.id', 'productos.nombre');

        $ventasTop = DB::table('venta_detalles')->when(!$puedeHistoricos, fn ($q) => $q->whereIn('venta_detalles.venta_id', DB::table('ventas')->where('caja_id', $cajaActual?->id ?? -1)->select('id')))
            ->leftJoin('productos', 'venta_detalles.producto_id', '=', 'productos.id')
            ->whereBetween('venta_detalles.created_at', [$desde, $hasta])
            ->select(
                'productos.nombre',
                DB::raw('SUM(venta_detalles.cantidad) as vendidos'),
                DB::raw('SUM(venta_detalles.subtotal) as ingresos'),
                $puedeCostos ? DB::raw('SUM(venta_detalles.cantidad * COALESCE(venta_detalles.costo_unitario, 0)) as costo') : DB::raw('NULL as costo'),
                $puedeCostos ? DB::raw('SUM(CASE WHEN venta_detalles.costo_unitario IS NULL THEN 1 ELSE 0 END) as lineas_sin_costo') : DB::raw('NULL as lineas_sin_costo'),
                DB::raw("'producto' as tipo")
            )
            ->groupBy('productos.id', 'productos.nombre');

        // El margen sale del costo congelado en cada línea. Antes se calculaba como el 40%
        // fijo de los ingresos: un número inventado que no dependía de ningún dato real.
        $topSellers = $consumosTop->union($ventasTop)
            ->get()
            ->groupBy('nombre')
            ->map(function($group) use ($puedeCostos) {
                $ingresos = (float)$group->sum('ingresos');
                $costo = $puedeCostos ? (float)$group->sum('costo') : null;
                $sinCosto = $puedeCostos ? ((int)$group->sum('lineas_sin_costo') > 0) : null;

                return [
                    'producto' => $group->first()->nombre,
                    'vendidos' => (int)$group->sum('vendidos'),
                    'ingresos' => $ingresos,
                    'costo' => $costo !== null ? round($costo, 2) : null,
                    'utilidad' => $costo !== null ? round($ingresos - $costo, 2) : null,
                    'sin_costo' => $sinCosto,
                    'margen' => ! $puedeCostos
                        ? null
                        : (($sinCosto && $costo <= 0)
                            ? 'Sin costo'
                            : 'S/ ' . number_format($ingresos - $costo, 2)),
                ];
            })
            ->sortByDesc('vendidos')
            ->take(10)
            ->values();

        // 2. Bajas reales del kardex, valorizadas al costo con el que salieron.
        $bajas = DB::table('movimientos_inventario')
            ->leftJoin('productos', 'movimientos_inventario.producto_id', '=', 'productos.id')
            ->leftJoin('users', 'movimientos_inventario.usuario_id', '=', 'users.id')
            ->whereBetween('movimientos_inventario.created_at', [$desde, $hasta])
            ->where('movimientos_inventario.cantidad', '<', 0)
            ->whereIn('movimientos_inventario.tipo', ['merma', 'ajuste'])
            ->orderByDesc('movimientos_inventario.created_at')
            ->select(
                'movimientos_inventario.created_at',
                'movimientos_inventario.cantidad',
                $puedeCostos ? 'movimientos_inventario.costo_unitario' : DB::raw('NULL as costo_unitario'),
                'movimientos_inventario.motivo',
                'productos.nombre as producto',
                'users.name as usuario'
            )
            ->get()
            ->map(function($m) use ($puedeCostos) {
                $cantidad = abs((int)$m->cantidad);

                return [
                    'fecha' => date('d/m', strtotime($m->created_at)),
                    'producto' => $m->producto ?? 'Eliminado',
                    'motivo' => $m->motivo ?? 'Ajuste',
                    'cant' => $cantidad,
                    'costo' => $puedeCostos ? round($cantidad * (float)($m->costo_unitario ?? 0), 2) : null,
                    'registro' => $m->usuario ?? '-'
                ];
            })
            ->values()
            ->all();

        $stockStatus = app(\App\Actions\Inventario\ConsultarEstadoStock::class)->ejecutar();

        return response()->json((new \App\Http\Resources\ReporteInventarioResource([
            'rango' => ['desde' => $desde, 'hasta' => $hasta],
            'top_sellers' => $topSellers,
            'bajas' => $bajas,
            'stock_status' => $stockStatus,
            'total_perdida' => $puedeCostos ? collect($bajas)->sum('costo') : null,
        ]))->resolve($request));
    }
}
