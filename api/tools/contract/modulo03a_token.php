<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if(config('database.connections.mysql.database')!=='sauna_m03a_qa') throw new RuntimeException('Solo QA');
echo App\Utils\JWT::encode(['sub'=>1,'username'=>'qa','roles'=>['ADMINISTRADOR']],300);
