<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Producto;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Reporte de utilidad real.
 *
 * Los productos se venden por dos caminos distintos que hay que sumar juntos: la barra
 * (`venta_detalles`, venta directa) y la cuenta de la visita (`consumos_visitas`). Ambos
 * guardan ahora el costo congelado del momento de la venta, así que la utilidad de un
 * período ya cerrado no cambia aunque después suba el proveedor.
 *
 * Los servicios (entradas, duchas, masajes) no tienen costo de mercadería: su ingreso es
 * utilidad completa. No significa que sean gratis de producir — el agua, la leña y el
 * sueldo salen de los gastos operativos, que se restan una sola vez más abajo.
 */
class GananciaController extends Controller
{
    public function reporte(Request $request)
    {
        $desde = ($request->query('desde', now()->startOfMonth()->format('Y-m-d'))).' 00:00:00';
        $hasta = ($request->query('hasta', now()->format('Y-m-d'))).' 23:59:59';

        $lineasProducto = $this->lineasDeProducto($desde, $hasta);

        $ingresosProductos = $lineasProducto->sum('ingresos');
        $costoProductos = $lineasProducto->sum('costo');
        $utilidadBruta = $ingresosProductos - $costoProductos;

        $ingresosServicios = $this->ingresosDeServicios($desde, $hasta);
        $otrosIngresos = $this->otrosIngresos($desde, $hasta);
        $mermas = $this->mermas($desde, $hasta);
        $mermasValorizadas = $mermas->sum('costo_total');
        $gastosOperativos = $this->gastosOperativos($desde, $hasta);

        $utilidadNeta = $utilidadBruta + $ingresosServicios + $otrosIngresos - $mermasValorizadas - $gastosOperativos;

        $sinCosto = Producto::whereNull('costo_unitario')->where('requiere_preparacion', false)->count();

        return response()->json([
            'rango' => ['desde' => $desde, 'hasta' => $hasta],
            'resumen' => [
                'ingresos_productos' => round($ingresosProductos, 2),
                'costo_productos' => round($costoProductos, 2),
                'utilidad_bruta' => round($utilidadBruta, 2),
                'margen_pct' => $ingresosProductos > 0 ? round($utilidadBruta / $ingresosProductos * 100, 1) : 0,
                'ingresos_servicios' => round($ingresosServicios, 2),
                'otros_ingresos' => round($otrosIngresos, 2),
                'mermas_valorizadas' => round($mermasValorizadas, 2),
                'gastos_operativos' => round($gastosOperativos, 2),
                'utilidad_neta' => round($utilidadNeta, 2),
                // Mientras queden productos sin costear, el costo reportado está por debajo
                // del real y la interfaz debe advertirlo en vez de presentarlo como cerrado.
                'productos_sin_costo' => $sinCosto,
                'unidades_sin_costo' => (int) $lineasProducto->where('sin_costo', true)->sum('unidades'),
            ],
            'por_producto' => $lineasProducto->sortByDesc('utilidad')->values(),
            'por_categoria' => $this->agruparPorCategoria($lineasProducto),
            'serie_diaria' => $this->serieDiaria($desde, $hasta),
            'mermas' => $mermas->values(),
        ]);
    }

    /**
     * Une las ventas de barra con los consumos cargados a la cuenta, agrupando por producto.
     *
     * Se excluyen los consumos de multa: llevan `producto_id` (la toalla perdida) pero su
     * `precio_unitario` es el importe de la penalidad, no el precio del producto. Contarlos
     * como venta inventaría un margen enorme sobre una unidad que nunca se vendió.
     */
    private function lineasDeProducto(string $desde, string $hasta)
    {
        $ventas = DB::table('venta_detalles')
            ->join('productos', 'venta_detalles.producto_id', '=', 'productos.id')
            ->whereBetween('venta_detalles.created_at', [$desde, $hasta])
            ->select(
                'productos.id',
                'productos.nombre',
                'productos.categoria',
                DB::raw('SUM(venta_detalles.cantidad) as unidades'),
                DB::raw('SUM(venta_detalles.subtotal) as ingresos'),
                DB::raw('SUM(venta_detalles.cantidad * COALESCE(venta_detalles.costo_unitario, 0)) as costo'),
                DB::raw('SUM(CASE WHEN venta_detalles.costo_unitario IS NULL THEN venta_detalles.cantidad ELSE 0 END) as unidades_sin_costo')
            )
            ->groupBy('productos.id', 'productos.nombre', 'productos.categoria')
            ->get();

        $consumos = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->join('productos', 'consumos_visitas.producto_id', '=', 'productos.id')
            ->whereBetween('consumos_visitas.created_at', [$desde, $hasta])
            ->whereNotNull('consumos_visitas.producto_id')
            ->where(function ($q) {
                $q->whereNull('consumos_visitas.descripcion')
                    ->orWhere(function ($q2) {
                        $q2->where('consumos_visitas.descripcion', 'NOT LIKE', 'MULTA%')
                            ->where('consumos_visitas.descripcion', 'NOT LIKE', '%PERDIDA%');
                    });
            })
            // (mismo criterio que excluirMultas(); aquí va cualificado por la tabla
            // porque la consulta lleva join con `productos`)
            ->select(
                'productos.id',
                'productos.nombre',
                'productos.categoria',
                DB::raw('SUM(consumos_visitas.cantidad) as unidades'),
                DB::raw('SUM(consumos_visitas.subtotal) as ingresos'),
                DB::raw('SUM(consumos_visitas.cantidad * COALESCE(consumos_visitas.costo_unitario, 0)) as costo'),
                DB::raw('SUM(CASE WHEN consumos_visitas.costo_unitario IS NULL THEN consumos_visitas.cantidad ELSE 0 END) as unidades_sin_costo')
            )
            ->groupBy('productos.id', 'productos.nombre', 'productos.categoria')
            ->get();

        return $ventas->concat($consumos)
            ->groupBy('id')
            ->map(function ($filas) {
                $ingresos = (float) $filas->sum('ingresos');
                $costo = (float) $filas->sum('costo');
                $sinCosto = (int) $filas->sum('unidades_sin_costo');

                return [
                    'producto_id' => $filas->first()->id,
                    'producto' => $filas->first()->nombre,
                    'categoria' => $filas->first()->categoria ?? 'General',
                    'unidades' => (int) $filas->sum('unidades'),
                    'ingresos' => round($ingresos, 2),
                    'costo' => round($costo, 2),
                    'utilidad' => round($ingresos - $costo, 2),
                    'margen_pct' => $ingresos > 0 ? round(($ingresos - $costo) / $ingresos * 100, 1) : 0,
                    'unidades_sin_costo' => $sinCosto,
                    'sin_costo' => $sinCosto > 0,
                ];
            })
            ->values();
    }

    /**
     * Ingreso de servicios, excluyendo lo que ya cuenta otrosIngresos().
     *
     * Las tres categorías tienen que ser mutuamente excluyentes o la utilidad neta suma
     * lo mismo dos veces. La multa por llave perdida es el caso: la crea
     * ServicioClienteController::reportarLlavePerdida() con el `servicio_id` del servicio
     * "Multa Llave Perdida" Y la descripción 'MULTA: LLAVE N° 12 PERDIDA', así que caía
     * en las dos sumas y cada llave perdida inflaba la ganancia por el doble.
     *
     * Es el mismo filtro que lineasDeProducto() ya aplica a los consumos de producto.
     */
    private function ingresosDeServicios(string $desde, string $hasta): float
    {
        return (float) DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->whereBetween('created_at', [$desde, $hasta])
            ->whereNotNull('servicio_id')
            ->where(fn ($q) => $this->excluirMultas($q))
            ->sum('subtotal');
    }

    /**
     * Un consumo de multa lleva `producto_id` o `servicio_id` (la toalla perdida, el
     * servicio de multa) pero su `precio_unitario` es el importe de la penalidad, no el
     * precio del ítem. Contarlo como venta o como servicio inventaría un margen enorme
     * sobre algo que nunca se vendió.
     */
    private function excluirMultas($consulta)
    {
        return $consulta->whereNull('descripcion')
            ->orWhere(function ($q) {
                $q->where('descripcion', 'NOT LIKE', 'MULTA%')
                    ->where('descripcion', 'NOT LIKE', '%PERDIDA%');
            });
    }

    /** Multas y roturas: ingresan dinero pero no son venta de nada. */
    private function otrosIngresos(string $desde, string $hasta): float
    {
        return (float) DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->whereBetween('created_at', [$desde, $hasta])
            ->where(function ($q) {
                $q->where('descripcion', 'LIKE', 'MULTA%')
                    ->orWhere('descripcion', 'LIKE', '%PERDIDA%');
            })
            ->sum('subtotal');
    }

    /**
     * Gastos del período. Se excluyen los egresos marcados con `compra_id`: ese dinero no
     * se gastó, se convirtió en inventario, y ya se reconoce como costo cuando el producto
     * se vende. Sin esta exclusión el costo de la mercadería se restaría dos veces.
     */
    private function gastosOperativos(string $desde, string $hasta): float
    {
        return (float) DB::table('movimientos_caja')
            ->whereBetween('created_at', [$desde, $hasta])
            ->where('tipo', 'egreso')
            ->whereNull('compra_id')
            ->sum('monto');
    }

    private function mermas(string $desde, string $hasta)
    {
        return DB::table('movimientos_inventario')
            ->leftJoin('productos', 'movimientos_inventario.producto_id', '=', 'productos.id')
            ->leftJoin('users', 'movimientos_inventario.usuario_id', '=', 'users.id')
            ->whereBetween('movimientos_inventario.created_at', [$desde, $hasta])
            ->where('movimientos_inventario.cantidad', '<', 0)
            ->whereIn('movimientos_inventario.tipo', ['merma', 'ajuste'])
            ->orderByDesc('movimientos_inventario.created_at')
            ->select(
                'movimientos_inventario.created_at',
                'movimientos_inventario.tipo',
                'movimientos_inventario.cantidad',
                'movimientos_inventario.costo_unitario',
                'movimientos_inventario.motivo',
                'productos.nombre as producto',
                'users.name as usuario'
            )
            ->get()
            ->map(fn ($m) => [
                'fecha' => $m->created_at,
                'producto' => $m->producto ?? 'Eliminado',
                'tipo' => $m->tipo,
                'motivo' => $m->motivo ?? '-',
                'cantidad' => abs((int) $m->cantidad),
                'costo_total' => round(abs((int) $m->cantidad) * (float) ($m->costo_unitario ?? 0), 2),
                'usuario' => $m->usuario ?? '-',
            ]);
    }

    private function agruparPorCategoria($lineas)
    {
        return $lineas->groupBy('categoria')
            ->map(function ($filas, $categoria) {
                $ingresos = (float) $filas->sum('ingresos');
                $costo = (float) $filas->sum('costo');

                return [
                    'categoria' => $categoria,
                    'unidades' => (int) $filas->sum('unidades'),
                    'ingresos' => round($ingresos, 2),
                    'costo' => round($costo, 2),
                    'utilidad' => round($ingresos - $costo, 2),
                    'margen_pct' => $ingresos > 0 ? round(($ingresos - $costo) / $ingresos * 100, 1) : 0,
                ];
            })
            ->sortByDesc('utilidad')
            ->values();
    }

    /** Serie para el gráfico: ingresos y costo de productos por día. */
    private function serieDiaria(string $desde, string $hasta)
    {
        $ventas = DB::table('venta_detalles')
            ->whereBetween('created_at', [$desde, $hasta])
            ->select(
                DB::raw('DATE(created_at) as dia'),
                DB::raw('SUM(subtotal) as ingresos'),
                DB::raw('SUM(cantidad * COALESCE(costo_unitario, 0)) as costo')
            )
            ->groupBy('dia')
            ->get();

        // Mismo filtro de multas que lineasDeProducto(). Sin él, la suma de la serie era
        // mayor que `ingresos_productos` del resumen: el gráfico y la tabla del mismo
        // panel mostraban cifras distintas.
        $consumos = DB::table('consumos_visitas')->whereNull('consumos_visitas.anulado_at')
            ->whereBetween('created_at', [$desde, $hasta])
            ->whereNotNull('producto_id')
            ->where(fn ($q) => $this->excluirMultas($q))
            ->select(
                DB::raw('DATE(created_at) as dia'),
                DB::raw('SUM(subtotal) as ingresos'),
                DB::raw('SUM(cantidad * COALESCE(costo_unitario, 0)) as costo')
            )
            ->groupBy('dia')
            ->get();

        return $ventas->concat($consumos)
            ->groupBy('dia')
            ->map(function ($filas, $dia) {
                $ingresos = (float) $filas->sum('ingresos');
                $costo = (float) $filas->sum('costo');

                return [
                    'fecha' => $dia,
                    'ingresos' => round($ingresos, 2),
                    'costo' => round($costo, 2),
                    'utilidad' => round($ingresos - $costo, 2),
                ];
            })
            ->sortBy('fecha')
            ->values();
    }
}
