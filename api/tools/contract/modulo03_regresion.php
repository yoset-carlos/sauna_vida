<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config(['database.connections.mysql.database'=>'sauna_m03_qa','facturacion.habilitado'=>false]);
Illuminate\Support\Facades\DB::purge('mysql');
$db=Illuminate\Support\Facades\DB::connection('mysql');
if ($db->selectOne('SELECT DATABASE() n')->n!=='sauna_m03_qa') throw new RuntimeException('Solo QA');
$user=new App\Models\Usuario(); $user->id=1; auth('api')->setUser($user);
$c=new App\Http\Controllers\IngresosController();
$b=new App\Http\Controllers\BoletasController();
$req=static fn(array $p)=>Illuminate\Http\Request::create('/','POST',[],[],[],['CONTENT_TYPE'=>'application/json'],json_encode($p));
$ok=static function(bool $v,string $m):void { if(!$v) throw new RuntimeException($m); };
$crear=static fn(array $p)=>$c->store($req($p))->getData(true)['data']['id'];
$db->beginTransaction();
try {
    $old=$db->select('SELECT id,codigo,total_personas,subtotal_acceso FROM ingresos WHERE tarifas_normalizadas=0 ORDER BY id');
    $tarifas=App\Support\TarifasIngreso::catalogo();
    $adulto=array_values(array_filter($tarifas,static fn($t)=>$t['clave_legacy']==='cantidad_adultos'))[0];
    $nino=array_values(array_filter($tarifas,static fn($t)=>$t['clave_legacy']==='cantidad_ninos'))[0];
    $base=[$adulto['clave']=>2,$nino['clave']=>1,'llaves_entregadas'=>2];
    $id=$crear($base);
    $esperado=2*(float)$adulto['precio']+(float)$nino['precio'];
    $db->update('UPDATE tarifas SET precio=precio+7,categoria=CONCAT(categoria, ?) WHERE id=?',[' QA',$adulto['id']]);
    $c->addPersonas($req(['ingreso_id'=>$id,$adulto['clave']=>1]));
    $c->addPersonas($req(['ingreso_id'=>$id,$adulto['clave']=>-1]));
    $actual=$db->selectOne('SELECT subtotal_acceso,personas_detalle FROM ingresos WHERE id=?',[$id]);
    $ok((float)$actual->subtotal_acceso===$esperado && (int)$actual->personas_detalle===3,'Precio original alterado al cambiar cantidades');
    $db->update('UPDATE tarifas SET activo=0 WHERE id=?',[$adulto['id']]);
    $cuentas=$c->getActivos()->getData(true)['data'];
    $cuenta=array_values(array_filter($cuentas,static fn($i)=>(int)$i['id']===(int)$id))[0];
    $ok((int)$cuenta['total_personas']===3 && count($cuenta['tarifas_aplicadas'])===2,'Tarifa desactivada desapareció del ingreso');
    $before=$db->selectOne('SHOW CREATE TABLE ingresos')->{'Create Table'};
    $events=[];$enabled=true;
    $db->listen(static function($q)use(&$events,&$enabled){if($enabled)$events[]=$q->sql;});
    $new=$c->storeTarifa($req(['categoria'=>'Categoria QA sin DDL','precio'=>4.25]))->getData(true)['data']['id'];
    $enabled=false;
    $after=$db->selectOne('SHOW CREATE TABLE ingresos')->{'Create Table'};
    $ok($before===$after && !array_filter($events,static fn($sql)=>preg_match('/^(alter|create|drop)/i',trim($sql))),'Alta de tarifa ejecutó DDL');
    $newid=$crear(['tarifa_'.$new=>2,'llaves_entregadas'=>0]);
    $ok((float)$db->selectOne('SELECT subtotal_acceso FROM ingresos WHERE id=?',[$newid])->subtotal_acceso===8.5,'Nueva categoría no registrada');
    $db->update("UPDATE sesiones_caja SET estado='CERRADA' WHERE estado='ABIERTA'");
    $db->insert("INSERT INTO sesiones_caja (usuario_id,monto_inicial,estado,fecha_apertura) VALUES (1,0,'ABIERTA',NOW())");
    $c->devolverLlaves($req(['ingreso_id'=>$id,'cantidad'=>2,'operacion_id'=>'qa-llaves-unica']));
    $r2=$c->devolverLlaves($req(['ingreso_id'=>$id,'cantidad'=>2,'operacion_id'=>'qa-llaves-unica']))->getData(true)['data'];
    $ok((int)$r2['llaves_devueltas']===2,'Reintento duplicó devolución');
    try { $c->devolverLlaves($req(['ingreso_id'=>$id,'cantidad'=>1])); throw new RuntimeException('Aceptó exceso'); }
    catch(App\Exceptions\ApiException $e){$ok($e->status===400,'Estado incorrecto al devolver exceso');}
    $cierre=$b->processCheckout($req(['ingreso_id'=>$id,'monto_efectivo'=>$esperado,'monto_yape'=>0,'emitir_boleta'=>false]))->getData(true)['data'];
    $boleta=(array)$db->selectOne('SELECT * FROM boletas WHERE id=?',[$cierre['boleta_id']]);
    $ticket=$b->getBoletaDetail(Illuminate\Http\Request::create('/','GET',['id'=>$boleta['id']]))->getData(true)['data'];
    $payload=(new App\Support\Sunat\ArmadorBoleta())->armar($boleta);
    $suma=static fn($items)=>array_sum(array_map(static fn($x)=>(float)$x['cantidad']*(float)($x['precio_unitario']??$x['precio']),$items));
    $ok(abs($suma($ticket['items'])-$esperado)<0.005 && abs($suma($payload['items'])-$esperado)<0.005,'Ticket y payload electrónico no preservaron precio');
    echo "M03-T05: tarifas nuevas, rename/desactivación, cambios de personas, precio histórico, ticket y payload electrónico OK\n";
    echo "M03-T04: reintento de devolución y exceso OK\n";
    // Pago anticipado y cierre: comprueba el ledger sin emitir nada fuera de QA.
    $anticipado=$crear(['tarifa_'.$new=>2,'pago_anticipado'=>true,'monto_efectivo'=>20,'monto_yape'=>0,'llaves_entregadas'=>0]);
    $ok((float)$db->selectOne('SELECT efectivo FROM ingreso_anticipos WHERE ingreso_id=?',[$anticipado])->efectivo===8.5,'Vuelto registrado como cobrado');
    $final=$b->processCheckout($req(['ingreso_id'=>$anticipado,'monto_efectivo'=>0,'monto_yape'=>0,'emitir_boleta'=>false]))->getData(true)['data'];
    $ok($final['boleta_id'] && (float)$final['total']===0.0,'Adelanto no conservado');
    echo "Regresión de adelantos, saldo cero y boleta final OK\n";
    // Reserva y alquiler conservan sus reglas de cobro y devolución.
    $db->update("UPDATE servicios_activos SET estado='FINALIZADO' WHERE recurso_id=1");
    $db->insert("INSERT INTO reservas (codigo,recurso_id,fecha,hora_inicio,hora_fin,duracion_minutos,precio_total,creado_por) VALUES ('M03-QA-RESERVA',1,CURDATE(),'12:00:00','13:00:00',60,8,1)");
    $reserva=(int)$db->getPdo()->lastInsertId();
    $cuentaReserva=$crear(['reserva_id'=>$reserva,'llaves_entregadas'=>0]);
    $ok((float)$db->selectOne('SELECT subtotal_servicios FROM ingresos WHERE id=?',[$cuentaReserva])->subtotal_servicios===8.0,'Precio de reserva alterado');
    $b->processCheckout($req(['ingreso_id'=>$cuentaReserva,'monto_efectivo'=>8,'monto_yape'=>0,'emitir_boleta'=>false]));
    $ok($db->selectOne('SELECT estado FROM reservas WHERE id=?',[$reserva])->estado==='COMPLETADA','Reserva no cerrada');
    $alquiler=$crear(['tarifa_'.$new=>1,'llaves_entregadas'=>0,'consumos'=>[['producto_id'=>8,'cantidad'=>1]]]);
    $pagar=(float)$db->selectOne('SELECT total FROM ingresos WHERE id=?',[$alquiler])->total;
    $b->processCheckout($req(['ingreso_id'=>$alquiler,'monto_efectivo'=>$pagar,'monto_yape'=>0,'devolver_todo'=>true,'emitir_boleta'=>false]));
    $ok($db->selectOne('SELECT estado_alquiler FROM consumos WHERE ingreso_id=? AND producto_id=8',[$alquiler])->estado_alquiler==='DEVUELTO','Alquiler no devuelto');
    echo "Regresión de reservas, servicios y cierre con alquiler OK\n";
    // Fallo tras INSERT de detalle: debe deshacer también el ingreso.
    $totalAntes=(int)$db->selectOne('SELECT COUNT(*) n FROM ingresos')->n;
    $fallar=true;
    $db->listen(static function($q)use(&$fallar){if($fallar && str_starts_with(strtolower(trim($q->sql)),'insert into ingreso_detalles_tarifas')){ $fallar=false; throw new RuntimeException('Fallo QA después de detalle'); }});
    try{$crear(['tarifa_'.$new=>1]);throw new RuntimeException('Fallo no inyectado');}
    catch(App\Exceptions\ApiException $e){$ok($e->status===500,'Fallo no reportado');}
    $ok((int)$db->selectOne('SELECT COUNT(*) n FROM ingresos')->n===$totalAntes,'Rollback dejó ingreso parcial');
    $stockAntes=(int)$db->selectOne('SELECT stock FROM productos WHERE id=1')->stock;
    $fallarStock=true;
    $db->listen(static function($q)use(&$fallarStock){if($fallarStock && preg_match('/update productos set stock = stock -/i',$q->sql)){ $fallarStock=false; throw new RuntimeException('Fallo QA tras descuento de stock'); }});
    try{$crear(['tarifa_'.$new=>1,'consumos'=>[['producto_id'=>1,'cantidad'=>1]]]);throw new RuntimeException('No se inyectó fallo de stock');}
    catch(App\Exceptions\ApiException $e){$ok($e->status===500,'Fallo de stock sin rollback');}
    $ok((int)$db->selectOne('SELECT stock FROM productos WHERE id=1')->stock===$stockAntes && (int)$db->selectOne('SELECT COUNT(*) n FROM ingresos')->n===$totalAntes,'Fallo dejó stock o ingreso parcial');
    foreach([0,-1,1.5]as$cantidad){
        try{$crear(['tarifa_'.$new=>1,'consumos'=>[['producto_id'=>1,'cantidad'=>$cantidad]]]);throw new RuntimeException('Aceptó cantidad inválida');}
        catch(App\Exceptions\ApiException $e){$ok($e->status===422,'Cantidad inválida sin error controlado');}
    }
    $antesProducto=(int)$db->selectOne('SELECT stock FROM productos WHERE id=1')->stock;
    $repetido=$crear(['tarifa_'.$new=>1,'consumos'=>[['producto_id'=>1,'cantidad'=>2],['producto_id'=>1,'cantidad'=>3]]]);
    $consumo=$db->selectOne('SELECT COUNT(*) n,SUM(cantidad) cantidad FROM consumos WHERE ingreso_id=?',[$repetido]);
    $ok((int)$consumo->n===1 && (int)$consumo->cantidad===5 && (int)$db->selectOne('SELECT stock FROM productos WHERE id=1')->stock===$antesProducto-5,'Productos repetidos no se agruparon');
    $db->update('UPDATE productos SET controla_stock=0,stock=0 WHERE id=1');
    $sinControl=$crear(['tarifa_'.$new=>1,'consumos'=>[['producto_id'=>1,'cantidad'=>2]]]);
    $ok((int)$db->selectOne('SELECT stock FROM productos WHERE id=1')->stock===0,'Producto sin control descontó inventario');
    echo "M03-T01: productos repetidos y controla_stock=0 OK\n";
    $ok($old==$db->select('SELECT id,codigo,total_personas,subtotal_acceso FROM ingresos WHERE tarifas_normalizadas=0 ORDER BY id'),'Histórico modificado');
    echo "M03-T01/T06: cantidades inválidas, rollback tras escritura y conservación de los 1750 históricos OK\n";
    // DNI: una consulta SQL local y datos mínimos; sin proveedor externo.
    $db->insert("INSERT INTO clientes(dni,nombre_completo) VALUES ('91919191','QA identidad mínima')");
    $cliente=(int)$db->getPdo()->lastInsertId();
    $query=Illuminate\Http\Request::create('/','GET',['dni'=>'91919191']);
    $datos=$c->identificar($query)->getData(true)['data'];
    $ok($datos['cliente']['id']===$cliente && $datos['ingreso']===null && count($datos['cliente'])===4,'Identificación sin cuenta incorrecta');
    $eid=$crear(['cliente_id'=>$cliente,'tarifa_'.$new=>1]);
    $datos=$c->identificar($query)->getData(true)['data'];
    $ok((int)$datos['ingreso']['id']===(int)$eid,'Identificación no encontró cuenta activa');
    $datos=$c->identificar(Illuminate\Http\Request::create('/','GET',['dni'=>'99999998']))->getData(true)['data'];
    $ok($datos['cliente']===null,'DNI inexistente no es nulo');
    $b->processCheckout($req(['ingreso_id'=>$eid,'monto_efectivo'=>4.25,'monto_yape'=>0,'devolver_todo'=>true,'emitir_boleta'=>false]));
    $reingreso=$crear(['cliente_id'=>$cliente,'tarifa_'.$new=>1]);
    $ok($reingreso!=$eid,'Cliente no pudo reingresar tras cierre');
    echo "M03-T02: reingreso del cliente tras cierre real OK\n";
    echo "M03-T07: DNI existente con/sin cuenta e inexistente OK\n";
    $db->beginTransaction();
    $c1=App\Support\CorrelativoIngreso::siguiente(2098);$c2=App\Support\CorrelativoIngreso::siguiente(2099);
    $ok($c1==='ING-2098-00001' && $c2==='ING-2099-00001','Reinicio anual incorrecto');
    $db->rollBack();
    echo "M03-T03: periodos nuevos empiezan en 00001 OK\n";
} finally { $db->rollBack(); }
