<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Support\Db;
use App\Support\Anticipos;
use App\Support\Legacy;
use App\Support\Rol;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Métricas del panel de control. Solo lectura.
 *
 * ADVERTENCIA sobre lo que estas cifras significan realmente: casi todas las de
 * dinero están acotadas a la **sesión de caja abierta**, no al día, aunque se
 * publiquen con nombres como `ingresos_hoy` y `total_caja`. Si la caja lleva tres
 * días sin cerrarse, "hoy" muestra tres días. Se conserva tal cual; corregirlo es
 * una decisión de negocio (ver HALLAZGOS.md), no del port.
 *
 * `servicios_activos` y `cuentas_activas` usan en cambio una ventana de 24 horas.
 */
final class DashboardController extends Controller
{
    /** GET /dashboard/metrics */
    public function metrics(): JsonResponse
    {
        // El legacy fija la zona horaria aquí explícitamente. En Laravel ya viene
        // de config/app.php, y AppServiceProvider aborta el arranque si no es
        // America/Lima, así que el efecto es el mismo.
        $hoy = date('Y-m-d');

        $sesionActiva = Db::one("
            SELECT id, monto_inicial
            FROM sesiones_caja
            WHERE estado = 'ABIERTA'
            ORDER BY id DESC LIMIT 1
        ");

        $sesionActivaId = $sesionActiva ? (int) $sesionActiva['id'] : null;
        $cajaAbierta    = (bool) $sesionActiva;
        $montoInicial   = $sesionActiva ? (float) $sesionActiva['monto_inicial'] : 0;

        if ($sesionActivaId) {
            $caja = Db::one("
                SELECT
                    COALESCE(SUM(monto_efectivo), 0) as efectivo,
                    COALESCE(SUM(monto_yape), 0) as yape,
                    COALESCE(SUM(monto_plin), 0) as plin,
                    COALESCE(SUM(monto_transferencia), 0) as transferencia,
                    COALESCE(SUM(monto_tarjeta), 0) as tarjeta,
                    COALESCE(SUM(CASE WHEN total > 0 THEN total ELSE 0 END), 0) as total_ventas,
                    COUNT(*) as total_transacciones
                FROM boletas
                WHERE sesion_caja_id = ? AND (anulada = 0 OR anulada IS NULL)
            ", [$sesionActivaId]);
            $anticipos = Anticipos::porSesion($sesionActivaId);
            $caja['efectivo'] = (float) $caja['efectivo'] + $anticipos['efectivo'];
            $caja['yape'] = (float) $caja['yape'] + $anticipos['yape'];
        } else {
            $caja = ['efectivo' => 0, 'yape' => 0, 'plin' => 0, 'transferencia' => 0, 'tarjeta' => 0, 'total_transacciones' => 0];
        }

        $servicios = Db::one("
            SELECT COUNT(*) as activos
            FROM servicios_activos
            WHERE estado IN ('EN_CURSO', 'POR_VENCER', 'VENCIDO', 'PENDIENTE')
            AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ");

        $cuentas = Db::one("
            SELECT
                COUNT(*) as cuentas,
                SUM(COALESCE(personas_detalle,total_personas)) as personas
            FROM ingresos
            WHERE estado = 'ACTIVO'
            AND fecha_ingreso >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ");

        $productosStockBajo = Db::all("
            SELECT id, nombre, stock, stock_minimo, tipo, ubicacion,
                (SELECT COUNT(*) FROM productos WHERE controla_stock = 1 AND stock <= stock_minimo AND activo = 1) AS total_alertas
            FROM productos
            WHERE controla_stock = 1 AND stock <= stock_minimo AND activo = 1
            ORDER BY stock ASC
            LIMIT 10
        ");
        $totalAlertas = (int) ($productosStockBajo[0]['total_alertas'] ?? 0);
        foreach ($productosStockBajo as &$producto) unset($producto['total_alertas']);
        unset($producto);

        // Lee de `solicitudes_ajustes` (plural). Existe además una tabla
        // `solicitudes_ajuste` (singular) huérfana, a la que BoletasController
        // escribe por error. Ver D-12.
        $solicitudesPendientes = Rol::tiene(auth('api')->id(), 'ADMINISTRADOR') ? Db::all("
            SELECT
                sa.id,
                sa.ingreso_id,
                sa.motivo,
                sa.created_at,
                COALESCE(c.nombre_completo, 'Ajuste de Caja') as cliente_nombre,
                COALESCE(i.total, sa.monto) as monto,
                u.nombre_completo as solicitante_nombre,
                COALESCE(sa.tipo, 'salida') as tipo
            FROM solicitudes_ajustes sa
            LEFT JOIN ingresos i ON sa.ingreso_id = i.id
            LEFT JOIN clientes c ON i.cliente_id = c.id
            LEFT JOIN usuarios u ON sa.solicitante_id = u.id
            WHERE sa.estado = 'PENDIENTE'
            ORDER BY sa.created_at DESC
            LIMIT 10
        ") : [];

        $chartData = Db::all("
            SELECT r.tipo, COUNT(*) as cantidad
            FROM servicios_activos sa
            JOIN recursos r ON sa.recurso_id = r.id
            WHERE sa.created_at >= ? AND sa.created_at < ?
            GROUP BY r.tipo
        ", [$hoy . ' 00:00:00', date('Y-m-d', strtotime($hoy . ' +1 day')) . ' 00:00:00']);

        $totalVentasReal = (float) ($caja['total_ventas'] ?? 0);

        $totalRealHoy = $totalVentasReal;

        if ($sesionActivaId) {
            // Ojo: el JOIN con boletas hace que un ingreso con DOS boletas
            // (pago anticipado + checkout) cuente sus subtotales dos veces.
            $desglose = Db::one("
                SELECT
                    COALESCE(SUM(i.subtotal_acceso), 0) as entradas,
                    COALESCE(SUM(i.subtotal_servicios), 0) as servicios,
                    COALESCE(SUM(i.subtotal_consumos), 0) as productos
                FROM ingresos i
                JOIN boletas b ON i.id = b.ingreso_id
                WHERE b.sesion_caja_id = ? AND b.anulada = 0
            ", [$sesionActivaId]);
        } else {
            $desglose = ['entradas' => 0, 'servicios' => 0, 'productos' => 0];
        }

        return Legacy::success([
            'metrics' => [
                'ingresos_hoy' => [
                    'efectivo'      => (float) ($caja['efectivo'] ?? 0),
                    'yape'          => (float) ($caja['yape'] ?? 0),
                    'plin'          => (float) ($caja['plin'] ?? 0),
                    'transferencia' => (float) ($caja['transferencia'] ?? 0),
                    'tarjeta'       => (float) ($caja['tarjeta'] ?? 0),
                    'total'         => (float) $totalRealHoy,
                ],
                'servicios_activos'     => (int) ($servicios['activos'] ?? 0),
                'cuentas_activas'       => (int) ($cuentas['cuentas'] ?? 0),
                'personas_dentro'       => (int) ($cuentas['personas'] ?? 0),
                'alertas_stock'         => $totalAlertas,
                'productos_stock_bajo'  => $productosStockBajo,
                'solicitudes_pendientes' => $solicitudesPendientes,
                'ingresos_entradas'     => (float) $desglose['entradas'],
                'ingresos_servicios'    => (float) $desglose['servicios'],
                'ventas_productos'      => (float) $desglose['productos'],
                'total_caja'            => (float) $totalRealHoy,
                'caja_abierta'          => $cajaAbierta,
                'monto_inicial'         => $montoInicial,
            ],
            'chart_data' => $chartData,
        ]);
    }

    public function ventas(Request $request, ReporteController $reportes): JsonResponse
    {
        return $reportes->ventasDiarias($request);
    }

    public function graficos(Request $request, ReporteController $reportes): JsonResponse
    {
        $hoy = date('Y-m-d');
        $fin = date('Y-m-d', strtotime($hoy . ' +1 day'));
        $productos = $reportes->productosVendidos(Request::create('/', 'GET', ['inicio' => $hoy, 'fin' => $hoy]))->getData(true)['data'];
        $horas = Db::all("SELECT HOUR(created_at) AS hora, SUM(total) AS total FROM boletas WHERE created_at >= ? AND created_at < ? AND anulada = 0 GROUP BY HOUR(created_at) ORDER BY hora", [$hoy . ' 00:00:00', $fin . ' 00:00:00']);
        return Legacy::success(['productos' => $productos, 'horas' => $horas]);
    }
}
