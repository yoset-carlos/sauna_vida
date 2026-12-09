<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config(['database.connections.mysql.database'=>'sauna_m03a_restore']);
Illuminate\Support\Facades\DB::purge('mysql');
$db=Illuminate\Support\Facades\DB::connection('mysql');
if($db->selectOne('SELECT DATABASE() n')->n!=='sauna_m03a_restore') throw new RuntimeException('Solo QA recuperación');
$cols=array_map(fn($c)=>'`'.$c->Field.'`',$db->select('SHOW COLUMNS FROM ingresos'));
$query='SELECT '.implode(',',$cols).' FROM ingresos ORDER BY id';
$before=hash('sha256',json_encode($db->select($query)));
$failed=false;$fail=true;
$db->listen(static function($q)use(&$fail){if($fail && str_contains(strtolower($q->sql),'create table `llaves`')){$fail=false;throw new RuntimeException('Interrupción QA después de DDL');}});
$m=require __DIR__.'/../../database/migrations/2026_12_09_020000_modulo03a_llaves.php';
try{$m->up();}catch(RuntimeException $e){$failed=$e->getMessage()==='Interrupción QA después de DDL';}
if(!$failed)throw new RuntimeException('No se ensayó interrupción');
$m->up();$m->up();
$after=hash('sha256',json_encode($db->select($query)));
if($before!==$after)throw new RuntimeException('Historial alterado');
$r=['status'=>'PASS','interrupted_after_DDL'=>true,'resume'=>true,'repeat'=>true,'historical_rows'=>count($db->select($query)),'before_sha256'=>$before,'after_sha256'=>$after];
file_put_contents(__DIR__.'/modulo03a_recuperacion_resultados.json',json_encode($r,JSON_PRETTY_PRINT));
echo json_encode($r,JSON_PRETTY_PRINT);
