<?php
// CLI-only runner. Never accepts a database name supplied by the caller.
declare(strict_types=1);
if(PHP_SAPI!=='cli') {http_response_code(403);exit;}
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$qa=getenv('M03A_QA_SECOND')==='1'?'sauna_m03a_qa2':'sauna_m03a_qa';
config(['database.connections.mysql.database'=>$qa,'facturacion.habilitado'=>false]);
Illuminate\Support\Facades\DB::purge('mysql');
$db=Illuminate\Support\Facades\DB::connection('mysql');
if($db->selectOne('SELECT DATABASE() n')->n!==$qa) throw new RuntimeException('Solo QA M03-A');
$p=json_decode(base64_decode($argv[2]??'e30='),true,512,JSON_THROW_ON_ERROR);
$user=new App\Models\Usuario();$user->id=(int)($p['_actor']??1);
if($user->id) auth('api')->setUser($user);
$target=(float)($argv[3]??0);
while(microtime(true)<$target) usleep(1000);
$action=$argv[1];$measure=str_starts_with($action,'medir-');$action=str_replace('medir-','',$action);
$queries=[];$db->listen(static function($q)use(&$queries){$queries[]=['sql'=>$q->sql,'ms'=>$q->time];});
if($measure)$db->beginTransaction();
$fail=$p['_fail']??null;
if($fail) $db->listen(static function($q)use(&$fail){if($fail && str_contains(strtolower($q->sql),strtolower($fail))){$fail=null;throw new RuntimeException('Fallo QA inyectado');}});
$request=Illuminate\Http\Request::create('/','POST',[],[],[],['CONTENT_TYPE'=>'application/json'],json_encode($p));
$get=Illuminate\Http\Request::create('/','GET',$p);
$start=microtime(true);
try {
    $c=new App\Http\Controllers\ControlLlavesController();
    $i=new App\Http\Controllers\IngresosController();
    $result=match($action){
        'config'=>$c->config(), 'guardar-config'=>$c->guardarConfig($request),
        'catalogo'=>$c->catalogo($get),'crear'=>$c->crear($request),'estado'=>$c->estado($request),
        'historial'=>$c->historial($get),'asignaciones'=>$c->asignaciones($get),'permisos'=>$c->permisos($request),
        'entregar'=>$c->entregar($request),'devolver'=>$c->devolver($request),'perdida'=>$c->perdida($request),
        'ingreso'=>$i->store($request),'activos'=>$i->getActivos(),'personas'=>$i->addPersonas($request),
        'legacy-devolver'=>$i->devolverLlaves($request),
        'checkout'=>(new App\Http\Controllers\BoletasController())->processCheckout($request),
        default=>throw new RuntimeException('Acción desconocida')
    };
    $out=['status'=>$result->getStatusCode(),'body'=>$result->getData(true)];
} catch(App\Exceptions\ApiException $e){$out=['status'=>$e->status,'error'=>$e->getMessage()];}
catch(Throwable $e){$out=['status'=>500,'error'=>$e->getMessage()];}
finally {if($measure)$db->rollBack();}
$out['ms']=round((microtime(true)-$start)*1000,3);
$out['queries']=count($queries);
$out['catalog_queries']=count(array_filter($queries,fn($q)=>preg_match('/(?:from|join|into|update) [`]?llaves[`]?\b/i',$q['sql'])));
$out['sql_ms']=array_sum(array_column($queries,'ms'));
echo json_encode($out,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
