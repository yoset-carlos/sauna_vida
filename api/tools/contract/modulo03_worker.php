<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/../../vendor/autoload.php';
$app = require __DIR__ . '/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config(['database.connections.mysql.database'=>'sauna_m03_qa', 'facturacion.habilitado'=>false]);
Illuminate\Support\Facades\DB::purge('mysql');
$db=Illuminate\Support\Facades\DB::connection('mysql');
$who=$db->selectOne('SELECT DATABASE() nombre');
if ($who->nombre !== 'sauna_m03_qa') throw new RuntimeException('Solo QA modulo 03');
$user=new App\Models\Usuario(); $user->id=1; auth('api')->setUser($user);
$payload=json_decode(base64_decode($argv[2]??'e30='),true);
$target=(float)($argv[3]??0);
while (microtime(true)<$target) usleep(1000);
$queries=[];
$db->listen(static function($q) use (&$queries) { $queries[]=['sql'=>$q->sql,'ms'=>$q->time]; });
$request=Illuminate\Http\Request::create('/', 'POST', [], [], [], ['CONTENT_TYPE'=>'application/json'],json_encode($payload));
$measure=str_starts_with($argv[1], 'medir');
if ($measure) $db->beginTransaction();
$start=microtime(true);
try {
    $controller=new App\Http\Controllers\IngresosController();
    $result=match($argv[1]) {
        'ingreso','medir-ingreso'=>$controller->store($request),
        'llaves'=>$controller->devolverLlaves($request),
        'consumo'=>(new App\Http\Controllers\ConsumosController())->store($request),
        default=>throw new RuntimeException('Acción desconocida')
    };
    $out=['status'=>$result->getStatusCode(),'body'=>$result->getData(true)];
} catch (App\Exceptions\ApiException $e) {
    $out=['status'=>$e->status,'error'=>$e->getMessage()];
} catch (Throwable $e) {
    $out=['status'=>500,'error'=>$e->getMessage()];
} finally {
    if ($measure) $db->rollBack();
}
$out['ms']=round((microtime(true)-$start)*1000,3);
$out['queries']=count($queries);
$out['product_reads']=count(array_filter($queries,static fn($q)=>preg_match('/^select.*from productos/i',trim($q['sql']))));
$out['writes']=count(array_filter($queries,static fn($q)=>preg_match('/^(insert|update|delete)/i',trim($q['sql']))));
echo json_encode($out,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
