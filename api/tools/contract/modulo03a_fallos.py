"""Fallos inyectados después de cada clase de escritura y restricciones reales."""
import modulo03a_pruebas as t,json,subprocess
out={}
# Catalog failure after INSERT must leave neither keys nor audit fragments.
before=t.sql('SELECT COUNT(*) FROM llaves');events=t.sql('SELECT COUNT(*) FROM llave_eventos')
t.call('crear',{'prefijo':'FAIL-','desde':1,'hasta':3,'_fail':'insert into `llaves`'},500)
assert t.sql('SELECT COUNT(*) FROM llaves')==before and t.sql('SELECT COUNT(*) FROM llave_eventos')==events
out['catalog_batch_rollback']=True
config=t.call('config');data={'version':config['version'],'modalidad':config['modalidad'],'penalidad_activa':False,'_fail':'update `control_llaves`'}
t.call('guardar-config',data,500);assert t.call('config')==config
out['configuration_rollback']=True
key=int(t.sql("SELECT id FROM llaves WHERE codigo='22'"));i=t.ingreso([key]);a=t.pending(i)[0]
before=t.sql(f"SELECT CONCAT(estado_operativo,'/',(SELECT penalidad_llaves FROM ingresos WHERE id={i})) FROM llaves WHERE id={key}")
t.call('perdida',t.op(i,asignacion_ids=[a['id']],observaciones='Fallo de pérdida QA',_fail='insert into `llave_eventos`'),500)
assert len(t.pending(i))==1
assert t.sql(f"SELECT CONCAT(estado_operativo,'/',(SELECT penalidad_llaves FROM ingresos WHERE id={i})) FROM llaves WHERE id={key}")==before
out['loss_and_penalty_rollback']=True
t.call('perdida',t.op(i,asignacion_ids=[a['id']],observaciones='Pérdida QA'))
t.call('estado',{'llave_id':key,'estado_operativo':'ACTIVA','observaciones':'Fallo de recuperación QA','_fail':'insert into `llave_eventos`'},500)
assert t.sql(f'SELECT estado_operativo FROM llaves WHERE id={key}')=='PERDIDA'
out['recovery_rollback']=True
# Direct constraint: the server is not the sole guarantor of exclusive assignment.
key=int(t.sql("SELECT id FROM llaves WHERE codigo='23'"));i=t.ingreso([key])
p=subprocess.run([t.MYSQL,'--host=127.0.0.1','--user=root','sauna_m03a_qa','-e',f"INSERT INTO llave_asignaciones(llave_id,ingreso_id,codigo,entregada_por) VALUES({key},{i},'23',1)"],capture_output=True,encoding='utf-8')
assert p.returncode!=0 and '1062' in p.stderr
out['database_active_unique_constraint']='1062'
t.sql('UPDATE usuarios SET activo=0 WHERE id=9')
try:t.call('config',{'_actor':9},403)
finally:t.sql('UPDATE usuarios SET activo=1 WHERE id=9')
out['inactive_user_rejected']=403
# Maintenance and disabled keys never become selectable; recovery requires audit reason.
key=int(t.sql("SELECT id FROM llaves WHERE codigo='24'"))
for state in ['MANTENIMIENTO','DESACTIVADA']:
 t.call('estado',{'llave_id':key,'estado_operativo':state,'observaciones':'Estado QA'})
 t.call('entregar',t.op(i,llave_ids=[key]),409)
t.call('estado',{'llave_id':key,'estado_operativo':'ACTIVA','observaciones':'Recuperación QA'})
out['nonoperative_key_assignment_rejected']=409
# Delivery versus checkout: either extra assignment is included, or paid account refuses delivery.
key=int(t.sql("SELECT id FROM llaves WHERE codigo='26'"));i=t.ingreso([])
price=float(t.sql(f'SELECT total FROM ingresos WHERE id={i}'))
rows=t.parallel([('entregar',t.op(i,llave_ids=[key])),('checkout',{'ingreso_id':i,'monto_efectivo':price,'monto_yape':0})])
assert rows[1]['status']==201 and rows[0]['status'] in [200,409],rows
state=t.sql(f'SELECT estado FROM ingresos WHERE id={i}')
assert (rows[0]['status']==200 and state=='PENDIENTE_DEVOLUCION') or (rows[0]['status']==409 and state=='FINALIZADO'),rows
out['delivery_checkout_race']={'statuses':[r['status'] for r in rows],'state':state}
(t.ROOT/'tools/contract/modulo03a_fallos_resultados.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False,indent=2))
