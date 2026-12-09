<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config(['database.connections.mysql.database'=>'sauna_m03_restore']);Illuminate\Support\Facades\DB::purge('mysql');
$db=Illuminate\Support\Facades\DB::connection();
if ($db->selectOne('SELECT DATABASE() n')->n!=='sauna_m03_restore') throw new RuntimeException('Solo base temporal de restauración');
$fallar=($argv[1]??'')==='fallar';
if($fallar)$db->listen(static function($q)use(&$fallar){if($fallar && str_contains($q->sql,'create table') && str_contains($q->sql,'ingreso_identidades')){$fallar=false;throw new RuntimeException('Interrupción de migración QA');}});
$m=require __DIR__.'/../../database/migrations/2026_12_09_010000_modulo03_ingresos.php';
try{$m->up();echo "Migración completada\n";}catch(Throwable $e){if(($argv[1]??'')!=='fallar')throw $e;echo "Interrupción ensayada después de DDL parcial\n";}
