<?php

declare(strict_types=1);

// Solo base QA temporal: todas las escrituras se revierten en una transacción.
require __DIR__ . '/../../vendor/autoload.php';
$app = require __DIR__ . '/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$db = Illuminate\Support\Facades\DB::connection();
$identity = $db->selectOne('SELECT DATABASE() AS nombre, @@port AS puerto');
if ($identity->nombre !== 'sauna_qa' || (int) $identity->puerto !== 13327) {
    throw new RuntimeException('Ejecutar únicamente contra sauna_qa temporal en el puerto 13327.');
}
$db->beginTransaction();
try {
    $user = new App\Models\Usuario();
    $user->id = 1;
    auth('api')->setUser($user);
    $dashboard = new App\Http\Controllers\DashboardController();
    $reportes = new App\Http\Controllers\ReporteController();
    $request = Illuminate\Http\Request::create('/', 'GET', ['inicio' => date('Y-m-d'), 'fin' => date('Y-m-d')]);
    $ingreso = (int) $db->selectOne('SELECT id FROM ingresos LIMIT 1')->id;
    $db->delete("DELETE FROM boletas WHERE serie = 'TST2'");
    $original = $reportes->detalleMovimientos($request)->getData(true)['data'];
    foreach ([0, 1, 500] as $cantidad) {
        if ($cantidad === 1 || $cantidad === 500) {
            $desde = $cantidad === 1 ? 1 : 2;
            for ($i = $desde; $i <= $cantidad; $i++) {
                $db->insert("INSERT INTO boletas (serie, numero, ingreso_id, subtotal, total, metodo_pago, monto_efectivo, monto_yape, anulada, created_at) VALUES ('TST2', ?, ?, 10, 10, 'MIXTO', 7, 3, 0, ?)", [$i, $ingreso, date('Y-m-d H:i:s', strtotime('today') + ($i % 24) * 3600)]);
            }
        }
        $graficos = $dashboard->graficos($request, $reportes)->getData(true)['data'];
        $detalle = $reportes->detalleMovimientos($request)->getData(true)['data'];
        $esperado = array_fill(0, 24, 0.0);
        foreach ($detalle as $fila) $esperado[(int) substr($fila['fecha'], 11, 2)] += (float) $fila['total'];
        $recibido = array_fill(0, 24, 0.0);
        foreach ($graficos['horas'] as $fila) $recibido[(int) $fila['hora']] = (float) $fila['total'];
        if (count($graficos['horas']) > 24 || $esperado !== $recibido) throw new RuntimeException("Gráfico por hora no coincide con detalle ($cantidad)");
        foreach ($graficos['horas'] as $fila) if (array_keys($fila) !== ['hora', 'total']) throw new RuntimeException('Gráfico expone campos innecesarios');
        $ventas = $dashboard->ventas($request, $reportes)->getData(true)['data'];
        if ($ventas !== $reportes->ventasDiarias($request)->getData(true)['data']) throw new RuntimeException('Ventas no coincide con reporte');
        if ($cantidad === 500) {
            $productos = $reportes->productosVendidos($request)->getData(true)['data'];
            $antesBytes = strlen(json_encode($ventas)) + strlen(json_encode($productos)) + strlen(json_encode($detalle));
            $ahoraBytes = strlen(json_encode($ventas)) + strlen(json_encode($graficos));
            echo "Datos JSON con 500 boletas: antes $antesBytes bytes; ahora $ahoraBytes bytes (sin sobre HTTP)\n";
        }
        echo "Gráficos y ventas: $cantidad comprobantes sintéticos, paridad OK\n";
    }
    $sesion = (int) $db->selectOne('SELECT id FROM sesiones_caja ORDER BY id DESC LIMIT 1')->id;
    $db->update("UPDATE sesiones_caja SET estado = 'CERRADA' WHERE estado = 'ABIERTA'");
    $db->update("UPDATE sesiones_caja SET estado = 'ABIERTA' WHERE id = ?", [$sesion]);
    $db->insert("INSERT INTO boletas (serie, numero, ingreso_id, subtotal, total, metodo_pago, monto_efectivo, monto_yape, anulada, created_at, sesion_caja_id) VALUES ('TST3', 1, ?, 20, 20, 'MIXTO', 12, 8, 0, ?, ?), ('TST3', 2, ?, 50, 50, 'EFECTIVO', 50, 0, 1, ?, ?)", [$ingreso, date('Y-m-d H:i:s', strtotime('yesterday 23:59:00')), $sesion, $ingreso, date('Y-m-d H:i:s'), $sesion]);
    $referencia = $db->selectOne("SELECT COALESCE(SUM(monto_efectivo),0) efectivo, COALESCE(SUM(monto_yape),0) yape, COALESCE(SUM(CASE WHEN total > 0 THEN total ELSE 0 END),0) total FROM boletas WHERE sesion_caja_id=? AND (anulada=0 OR anulada IS NULL)", [$sesion]);
    $metrics = $dashboard->metrics()->getData(true)['data']['metrics'];
    foreach (['efectivo', 'yape', 'total'] as $campo) if ((float) $metrics['ingresos_hoy'][$campo] !== (float) $referencia->$campo) throw new RuntimeException("Caja abierta: $campo no coincide");
    $db->update("UPDATE sesiones_caja SET estado='CERRADA' WHERE id=?", [$sesion]);
    $metrics = $dashboard->metrics()->getData(true)['data']['metrics'];
    if ($metrics['caja_abierta'] || $metrics['ingresos_hoy']['total'] != 0) throw new RuntimeException('Caja cerrada incorrecta');
    echo "Caja abierta/cerrada, pago mixto, anulación y cruce de día OK\n";
    $db->insert("INSERT INTO solicitudes_ajustes (ingreso_id, solicitante_id, motivo, estado, resuelto_at, vista_por_solicitante) VALUES (?, 1, 'QA módulo 02', 'APROBADA', NOW(), 0)", [$ingreso]);
    $id = (int) $db->getPdo()->lastInsertId();
    $controller = new App\Http\Controllers\SolicitudAjusteController();
    $queryCount = 0;
    $db->listen(static function () use (&$queryCount): void { $queryCount++; });
    $testUser = new App\Models\Usuario(); $testUser->id = 9991; auth('api')->setUser($testUser);
    foreach ([0, 1, 20] as $cantidad) {
        if ($cantidad > 0) {
            for ($i = $cantidad === 1 ? 1 : 2; $i <= $cantidad; $i++) {
                $db->insert("INSERT INTO solicitudes_ajustes (ingreso_id, solicitante_id, motivo, estado, resuelto_at, vista_por_solicitante) VALUES (?, 9991, 'QA volumen', 'RECHAZADA', NOW(), 0)", [$i === 1 ? $ingreso : null]);
            }
        }
        $queryCount = 0;
        $resultados = $controller->getMisResueltas(Illuminate\Http\Request::create('/', 'GET'))->getData(true)['data'];
        if (count($resultados) !== $cantidad || $queryCount > 2) throw new RuntimeException("Notificaciones $cantidad: consulta o recuento incorrecto");
        echo "Notificaciones $cantidad: $queryCount consultas OK\n";
    }
    auth('api')->setUser($user);
    $queryCount = 0;
    $solicitudes = $controller->getMisResueltas(Illuminate\Http\Request::create('/', 'GET'))->getData(true)['data'];
    if ($queryCount > 2) throw new RuntimeException("N+1 en solicitudes: $queryCount consultas");
    $solicitud = array_values(array_filter($solicitudes, static fn ($s) => (int) $s['id'] === $id))[0] ?? null;
    if (!$solicitud || count($solicitud['boletas']) < 2 || $solicitud['boleta_id'] !== null) throw new RuntimeException('Varias boletas no preservadas sin selección arbitraria');
    echo "Notificaciones: $queryCount consultas, boletas múltiples conservadas OK\n";
    $other = new App\Models\Usuario(); $other->id = 2; auth('api')->setUser($other);
    try {
        $controller->getMisResueltas(Illuminate\Http\Request::create('/', 'GET', ['usuario_id' => 1]));
        throw new RuntimeException('Otro usuario pudo solicitar notificaciones ajenas');
    } catch (App\Exceptions\ApiException $e) {
        if ($e->status !== 403) throw $e;
    }
    try {
        $controller->marcarVista(Illuminate\Http\Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE' => 'application/json'], json_encode(['id' => $id])));
        throw new RuntimeException('Otro usuario pudo marcar la solicitud');
    } catch (App\Exceptions\ApiException $e) {
        if ($e->status !== 404) throw $e;
    }
    if ((int) $db->selectOne('SELECT vista_por_solicitante FROM solicitudes_ajustes WHERE id = ?', [$id])->vista_por_solicitante !== 0) throw new RuntimeException('Solicitud ajena modificada');
    echo "Propiedad: solicitud ajena no modificada OK\n";
    $rutas = Illuminate\Support\Facades\Route::getRoutes();
    foreach (['solicitudes/aprobar', 'solicitudes/rechazar', 'solicitudes-ajuste/{id}/aprobar', 'solicitudes-ajuste/{id}/rechazar'] as $uri) {
        $ruta = collect($rutas)->first(static fn ($r) => $r->uri() === $uri);
        if (!$ruta || !in_array(App\Http\Middleware\RequiereRol::class . ':ADMINISTRADOR', $ruta->gatherMiddleware(), true)) throw new RuntimeException("Alias sin protección: $uri");
    }
    echo "Alias de aprobación y rechazo exigen administrador OK\n";
} finally {
    $db->rollBack();
}
