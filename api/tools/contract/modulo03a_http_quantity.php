<?php
// Dedicated loopback QA router. No browser-supplied database selector.
if(PHP_SAPI!=='cli-server' || !in_array($_SERVER['REMOTE_ADDR']??'', ['127.0.0.1','::1'],true)) {http_response_code(403);exit;}
define('LARAVEL_START',microtime(true));
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Http\Kernel::class)->bootstrap();
config(['database.connections.mysql.database'=>'sauna_m03_qa','facturacion.habilitado'=>false]);
Illuminate\Support\Facades\DB::purge('mysql');
if(Illuminate\Support\Facades\DB::selectOne('SELECT DATABASE() n')->n!=='sauna_m03_qa') throw new RuntimeException('Solo QA cantidad');
$app->handleRequest(Illuminate\Http\Request::capture());
