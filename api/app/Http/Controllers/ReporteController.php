<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\Legacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Reportes. Cinco endpoints de solo lectura, sin escrituras ni transacciones.
 *
 * El SQL se porta LITERALMENTE, incluidas sus rarezas. No se corrige nada aquí:
 * cualquier cambio en estas cifras es un cambio de contrato que el dueño del
 * negocio tiene que aprobar, no un efecto colateral de cambiar de framework.
 *
 * Rarezas conservadas a propósito (ver HALLAZGOS.md):
 *   - `balance_neto` suma efectivo y yape pero IGNORA plin, transferencia y
 *     tarjeta, aunque el propio SELECT los trae.
 *   - `getProductosVendidos` une boletas con consumos, así que un ingreso con dos
 *     boletas cuenta sus consumos dos veces.
 *   - `getGerencial` reutiliza `$inicio` como umbral de "cliente nuevo" Y como
 *     inicio del rango: son tres bindings [inicio, inicio, fin].
 */
final class ReporteController extends Controller
{
    /**
     * Rango del reporte.
     *
     * Sin parámetros, el legacy usa el mes en curso (`date('Y-m-01')` a hoy), así
     * que el resultado depende del día en que se ejecute.
     *
     * @return array{0: string, 1: string}
     */
    private function rango(Request $request): array
    {
        return [
            ($request->query('inicio') ?? date('Y-m-01')) . ' 00:00:00',
            ($request->query('fin') ?? date('Y-m-d')) . ' 23:59:59',
        ];
    }

    /** GET /reportes/ventas-diarias */
    public function ventasDiarias(Request $request): JsonResponse
    {
        [$inicio, $fin] = $this->rango($request);

        // Boletas por día.
        $sqlVentas = "
            SELECT
                DATE(created_at) as fecha,
                COUNT(*) as total_ingresos,
                SUM(total) as total_ventas,
                SUM(monto_efectivo) as total_efectivo,
                SUM(monto_yape) as total_yape,
                SUM(monto_plin) as total_plin,
                SUM(monto_transferencia) as total_transferencia,
                SUM(monto_tarjeta) as total_tarjeta,
                0 as otros_ingresos,
                0 as total_egresos
            FROM boletas
            WHERE created_at BETWEEN ? AND ?
            AND (anulada = 0 OR anulada IS NULL)
            GROUP BY DATE(created_at)
        ";

        // Movimientos manuales de caja por día.
        $sqlMovs = "
            SELECT
                DATE(created_at) as fecha,
                0 as total_ingresos,
                0 as total_ventas,
                0 as total_efectivo,
                0 as total_yape,
                0 as total_plin,
                0 as total_transferencia,
                0 as total_tarjeta,
                SUM(CASE WHEN tipo = 'INGRESO' THEN monto ELSE 0 END) as otros_ingresos,
                SUM(CASE WHEN tipo = 'EGRESO' THEN monto ELSE 0 END) as total_egresos
            FROM caja_movimientos
            WHERE created_at BETWEEN ? AND ?
            GROUP BY DATE(created_at)
        ";

        // Los cuatro bindings van en el orden en que aparecen las subconsultas.
        $filas = Db::all("
            SELECT
                fecha,
                SUM(total_ingresos) as total_transacciones,
                SUM(total_ventas) as total_ventas,
                SUM(total_efectivo) as total_efectivo,
                SUM(total_yape) as total_yape,
                SUM(total_plin) as total_plin,
                SUM(total_transferencia) as total_transferencia,
                SUM(total_tarjeta) as total_tarjeta,
                SUM(otros_ingresos) as otros_ingresos,
                SUM(total_egresos) as total_egresos,
                (SUM(total_efectivo) + SUM(total_yape) + SUM(otros_ingresos) - SUM(total_egresos)) as balance_neto
            FROM (
                ($sqlVentas)
                UNION ALL
                ($sqlMovs)
                UNION ALL
                (SELECT DATE(created_at) as fecha, 0 as total_ingresos, 0 as total_ventas,
                    SUM(efectivo) as total_efectivo, SUM(yape) as total_yape,
                    0 as total_plin, 0 as total_transferencia, 0 as total_tarjeta,
                    0 as otros_ingresos, 0 as total_egresos
                 FROM ingreso_anticipos WHERE created_at BETWEEN ? AND ? AND anulado = 0
                 GROUP BY DATE(created_at))
            ) as consolidado
            GROUP BY fecha
            ORDER BY fecha ASC
        ", [$inicio, $fin, $inicio, $fin, $inicio, $fin]);

        return Legacy::success($filas);
    }

    /** GET /reportes/productos-vendidos */
    public function productosVendidos(Request $request): JsonResponse
    {
        [$inicio, $fin] = $this->rango($request);

        return Legacy::success(Db::all("
            SELECT
                p.nombre,
                SUM(c.cantidad) as cantidad_vendida,
                SUM(c.total) as total_generado
            FROM consumos c
            JOIN productos p ON c.producto_id = p.id
            JOIN ingresos i ON c.ingreso_id = i.id
            JOIN boletas b ON i.id = b.ingreso_id
            WHERE b.created_at BETWEEN ? AND ?
            AND b.anulada = 0
            GROUP BY p.id, p.nombre
            ORDER BY total_generado DESC
            LIMIT 10
        ", [$inicio, $fin]));
    }

    /** GET /reportes/detalle-movimientos */
    public function detalleMovimientos(Request $request): JsonResponse
    {
        [$inicio, $fin] = $this->rango($request);

        return Legacy::success(Db::all("
            SELECT
                b.id,
                b.ingreso_id,
                b.created_at as fecha,
                CONCAT(b.serie, '-', LPAD(b.numero, 8, '0')) as comprobante,
                b.cliente_nombre,
                b.metodo_pago,
                b.monto_efectivo,
                b.monto_yape,
                b.monto_plin,
                b.total
            FROM boletas b
            WHERE b.created_at BETWEEN ? AND ?
            AND b.anulada = 0
            ORDER BY b.created_at DESC
        ", [$inicio, $fin]));
    }

    /** GET /reportes/metodos-pago */
    public function metodosPago(Request $request): JsonResponse
    {
        [$inicio, $fin] = $this->rango($request);

        $fila = Db::one("
            SELECT
                SUM(monto_efectivo) as Efectivo,
                SUM(monto_yape) as Yape,
                SUM(monto_plin) as Plin,
                SUM(monto_transferencia) as Transferencia,
                SUM(monto_tarjeta) as Tarjeta
            FROM boletas
            WHERE created_at BETWEEN ? AND ?
            AND anulada = 0
        ", [$inicio, $fin]);

        $anticipos = Db::one('SELECT COALESCE(SUM(efectivo), 0) efectivo, COALESCE(SUM(yape), 0) yape FROM ingreso_anticipos WHERE created_at BETWEEN ? AND ? AND anulado = 0', [$inicio, $fin]);
        $fila['Efectivo'] = (float) $fila['Efectivo'] + (float) $anticipos['efectivo'];
        $fila['Yape'] = (float) $fila['Yape'] + (float) $anticipos['yape'];

        // Solo se emiten los métodos con importe. El nombre de la clave SQL es el
        // que llega al gráfico del frontend, de ahí las mayúsculas del SELECT.
        $data = [];
        if ($fila) {
            foreach ($fila as $clave => $valor) {
                if ((float) $valor > 0) {
                    $data[] = ['name' => $clave, 'value' => (float) $valor];
                }
            }
        }

        return Legacy::success($data);
    }

    /** GET /reportes/gerencial */
    public function gerencial(Request $request): JsonResponse
    {
        [$inicio, $fin] = $this->rango($request);

        $dinero = Db::one("
            SELECT
                COALESCE(SUM(b.monto_efectivo), 0) as total_efectivo,
                COALESCE(SUM(b.monto_yape + b.monto_plin + b.monto_transferencia + b.monto_tarjeta), 0) as total_digital
            FROM boletas b
            WHERE b.created_at BETWEEN ? AND ? AND b.anulada = 0
        ", [$inicio, $fin]);
        $anticipos = Db::one('SELECT COALESCE(SUM(efectivo), 0) efectivo, COALESCE(SUM(yape), 0) yape FROM ingreso_anticipos WHERE created_at BETWEEN ? AND ? AND anulado = 0', [$inicio, $fin]);
        $dinero['total_efectivo'] = (float) $dinero['total_efectivo'] + (float) $anticipos['efectivo'];
        $dinero['total_digital'] = (float) $dinero['total_digital'] + (float) $anticipos['yape'];

        $gastos = Db::one("
            SELECT COALESCE(SUM(monto), 0) as gastos_urgencia
            FROM caja_movimientos
            WHERE created_at BETWEEN ? AND ? AND tipo = 'EGRESO'
        ", [$inicio, $fin]);

        $horaPico = Db::one("
            SELECT HOUR(created_at) as hora, COUNT(*) as cantidad
            FROM ingresos
            WHERE created_at BETWEEN ? AND ? AND estado != 'ANULADO'
            GROUP BY HOUR(created_at)
            ORDER BY cantidad DESC
            LIMIT 1
        ", [$inicio, $fin]);

        // Tres bindings: el primer `$inicio` es el umbral de "cliente nuevo" y los
        // otros dos delimitan el rango. No es un descuido del port, es el original.
        $nuevos = Db::one("
            SELECT
                COUNT(*) as total_clientes,
                SUM(CASE WHEN primer_ingreso >= ? THEN 1 ELSE 0 END) as clientes_nuevos
            FROM (
                SELECT cliente_id, MIN(created_at) as primer_ingreso
                FROM ingresos
                WHERE estado != 'ANULADO'
                GROUP BY cliente_id
            ) as t
            JOIN ingresos i ON t.cliente_id = i.cliente_id
            WHERE i.created_at BETWEEN ? AND ? AND i.estado != 'ANULADO'
        ", [$inicio, $inicio, $fin]);

        $estrella = Db::one("
            SELECT p.nombre, p.tipo, SUM(c.total) as total_ganado
            FROM consumos c
            JOIN productos p ON c.producto_id = p.id
            JOIN ingresos i ON c.ingreso_id = i.id
            WHERE c.created_at BETWEEN ? AND ? AND i.estado != 'ANULADO'
            GROUP BY p.id, p.nombre, p.tipo
            ORDER BY total_ganado DESC
            LIMIT 1
        ", [$inicio, $fin]);

        return Legacy::success([
            'dinero' => [
                'efectivo' => (float) $dinero['total_efectivo'],
                'digital'  => (float) $dinero['total_digital'],
                'gastos'   => (float) $gastos['gastos_urgencia'],
            ],
            'clientes' => [
                'hora_pico' => $horaPico ? $horaPico['hora'] . ':00' : 'S/D',
                'porcentaje_nuevos' => $nuevos && $nuevos['total_clientes'] > 0
                    ? round(($nuevos['clientes_nuevos'] / $nuevos['total_clientes']) * 100)
                    : 0,
            ],
            'producto_estrella' => $estrella ? [
                'nombre'   => $estrella['nombre'],
                'ganancia' => (float) $estrella['total_ganado'],
            ] : null,
        ]);
    }
}
