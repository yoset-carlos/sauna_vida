<?php

declare(strict_types=1);

// Prueba aislada en SQLite en memoria; no modifica la base local.
require __DIR__ . '/../../vendor/autoload.php';
$app = require __DIR__ . '/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:', 'database.connections.sqlite.foreign_key_constraints' => false]);
Illuminate\Support\Facades\DB::purge('sqlite');
$db = Illuminate\Support\Facades\DB::connection();
foreach ([
    'CREATE TABLE productos (id INTEGER PRIMARY KEY, nombre TEXT)',
    'CREATE TABLE clientes (id INTEGER PRIMARY KEY, nombre_completo TEXT)',
    'CREATE TABLE recursos (id INTEGER PRIMARY KEY, nombre TEXT)',
    'CREATE TABLE ingresos (id INTEGER PRIMARY KEY, cliente_id INTEGER)',
    'CREATE TABLE consumos (id INTEGER PRIMARY KEY, producto_id INTEGER)',
    'CREATE TABLE servicios_activos (id INTEGER PRIMARY KEY, consumo_id INTEGER, ingreso_id INTEGER, recurso_id INTEGER, estado TEXT, duracion_original INTEGER, hora_inicio TEXT, hora_fin_estimada TEXT)',
] as $sql) $db->statement($sql);
$db->insert("INSERT INTO productos VALUES (1, 'Sauna')");
$db->insert("INSERT INTO clientes VALUES (1, 'Prueba')");
$db->insert('INSERT INTO ingresos VALUES (1, 1), (2, NULL)');
$db->insert("INSERT INTO recursos VALUES (1, 'Ducha')");
$queries = 0;
$db->listen(static function () use (&$queries): void { $queries++; });
foreach ([0, 1, 20, 100] as $count) {
    $db->delete('DELETE FROM servicios_activos');
    $db->delete('DELETE FROM consumos');
    for ($i = 1; $i <= $count; $i++) {
        $db->insert('INSERT INTO consumos VALUES (?, 1)', [$i]);
        $state = $i % 3 === 0 ? 'PENDIENTE' : 'EN_CURSO';
        $end = date('Y-m-d H:i:s', time() + ($i % 2 ? 1200 : -60));
        $db->insert('INSERT INTO servicios_activos VALUES (?, ?, ?, ?, ?, 30, ?, ?)', [$i, $i, $i % 2 + 1, $i % 2 ? 1 : null, $state, date('Y-m-d H:i:s'), $end]);
    }
    $queries = 0;
    $list = App\Support\TimerService::getAllActiveTimers();
    if ($queries !== 1 || count($list) !== $count) throw new RuntimeException("Listado $count: $queries consultas o número incorrecto de filas");
    foreach ($list as $item) {
        $individual = App\Support\TimerService::getTimerStatus((int) $item['consumo_id']);
        if ($individual !== $item) throw new RuntimeException('Diferencia de contrato para consumo ' . $item['consumo_id']);
    }
    $queries = 0;
    $filtered = App\Support\TimerService::getActiveTimersByIngreso(1);
    if ($queries !== 1 || count($filtered) !== intdiv($count, 2)) throw new RuntimeException("Filtro $count incorrecto");
    $queries = 0;
    $operational = App\Support\TimerService::getOperationalTimers();
    if ($queries !== 1 || count($operational) !== $count) throw new RuntimeException("Consulta operativa $count incorrecta");
    foreach ($operational as $item) {
        if (!isset($item['ingreso_id'], $item['servidor_epoch_ms'], $item['fin_epoch_ms'])) throw new RuntimeException('Faltan datos operativos');
    }
    $queries = 0;
    $ids = App\Support\Db::all("SELECT consumo_id FROM servicios_activos WHERE estado != 'FINALIZADO'");
    foreach ($ids as $id) App\Support\TimerService::getTimerStatus((int) $id['consumo_id']);
    if ($queries !== $count + 1) throw new RuntimeException('Línea base N+1 inesperada');
    echo "$count temporizadores: paridad OK; consultas: $queries antes (patrón anterior), 1 ahora\n";
}
$db->update("UPDATE servicios_activos SET estado = 'FINALIZADO' WHERE id = 1");
if (count(App\Support\TimerService::getAllActiveTimers()) !== 99) throw new RuntimeException('El listado incluye servicios finalizados');
echo "Servicio finalizado excluido OK\n";
$pending = App\Support\TimerService::getTimerStatus(3);
if ($pending['estado'] !== 'PENDIENTE' || $pending['segundos_restantes'] !== 1800 || $pending['vencido']) throw new RuntimeException('Duración de servicio pendiente incorrecta');
$expired = App\Support\TimerService::getTimerStatus(2);
if (!$expired['vencido'] || $expired['segundos_restantes'] !== 0 || $expired['alerta_roja']) throw new RuntimeException('Estado vencido incorrecto');
if ($expired['cliente_nombre'] !== 'Prueba' || $expired['producto_nombre'] !== 'Sauna') throw new RuntimeException('Fallback de recurso incorrecto');
$missingClient = App\Support\TimerService::getTimerStatus(3);
if ($missingClient['cliente_nombre'] !== 'Cliente Casual' || $missingClient['producto_nombre'] !== 'Ducha') throw new RuntimeException('Fallback de cliente o recurso incorrecto');
if (App\Support\TimerService::getTimerStatus(99999) !== null) throw new RuntimeException('Consumo inexistente debe devolver null');
echo "Pendiente, vencido, ausencias y consumo inexistente OK\n";
$kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
$response = $kernel->handle(Illuminate\Http\Request::create('/timers/operativos', 'GET'));
if ($response->getStatusCode() !== 401) throw new RuntimeException('La ruta operativa debe rechazar peticiones sin sesión; estado ' . $response->getStatusCode());
echo "Acceso sin sesión rechazado (401) OK\n";
$kernel->terminate(Illuminate\Http\Request::create('/timers/operativos', 'GET'), $response);
$db->statement('CREATE TABLE roles (id INTEGER PRIMARY KEY, nombre TEXT, activo INTEGER)');
$db->statement('CREATE TABLE usuario_roles (usuario_id INTEGER, rol_id INTEGER)');
$db->insert("INSERT INTO roles VALUES (1, 'ADMINISTRADOR', 1), (2, 'RECEPCIONISTA', 1), (3, 'COCINA', 1), (4, 'GERENTE', 0), (5, 'OTRO', 1)");
$user = new App\Models\Usuario();
$user->id = 123;
auth('api')->setUser($user);
foreach ([1 => 200, 2 => 200, 3 => 200, 4 => 403, 5 => 403] as $rol => $expected) {
    $db->delete('DELETE FROM usuario_roles');
    $db->insert('INSERT INTO usuario_roles VALUES (123, ?)', [$rol]);
    $request = Illuminate\Http\Request::create('/timers/operativos', 'GET');
    $response = $kernel->handle($request);
    if ($response->getStatusCode() !== $expected) throw new RuntimeException("Rol $rol: esperado $expected, recibido {$response->getStatusCode()}");
    if ($expected === 200 && count(json_decode($response->getContent(), true)['data']) !== 99) throw new RuntimeException("Rol $rol: listado incorrecto");
    $kernel->terminate($request, $response);
}
echo "Roles operativos permitidos; rol inactivo y ajeno rechazados OK\n";
