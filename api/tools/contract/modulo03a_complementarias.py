"""Aislamiento físico de instalaciones, carreras de configuración y mediciones comparables."""
import modulo03a_pruebas as t
import os,json,subprocess,time,statistics,base64,pathlib,uuid
out={"isolation":{},"mode_race":{},"performance":{}}
def sql2(q):
    return subprocess.run([t.MYSQL,'--host=127.0.0.1','--user=root','--batch','--skip-column-names','--raw','sauna_m03a_qa2','-e',q],capture_output=True,encoding='utf-8',check=True).stdout.strip()
def second(a,p=None,target=0):
    return subprocess.Popen(['php','tools/contract/modulo03a_worker.php',a,base64.b64encode(json.dumps(p or {}).encode()).decode(),str(target)],cwd=t.ROOT,env={**os.environ,'M03A_QA_SECOND':'1'},stdout=subprocess.PIPE,stderr=subprocess.PIPE,encoding='utf-8')
def call2(a,p=None,status=200):
    r=t.collect(second(a,p));assert r['status']==status,(a,p,r);return r.get('body',{}).get('data',r)
def measure(label,fn,sessions):
    samples=[]
    for _ in range(5):
        target=time.time()+.5
        ps=[fn(target) for _ in range(sessions)]
        samples.extend(t.collect(p) for p in ps)
    assert all(s['status'] in (200,201) for s in samples),samples
    times=sorted(s['ms'] for s in samples)
    out['performance'][label]={'samples':len(times),'p50_ms':statistics.median(times),'p95_ms':times[min(len(times)-1,int(len(times)*.95))],'sql_counts':sorted(set(s['queries'] for s in samples)),'catalog_queries':sorted(set(s.get('catalog_queries',0) for s in samples))}
# Fresh second QA database: no physical keys yet.
assert sql2('SELECT COUNT(*) FROM llaves')=='0'
sql2("UPDATE ingresos SET estado='ANULADO'")
c=call2('config');version=c['version']
for n in [1,3,6]:measure(f'quantity_0_keys_{n}_sessions',lambda when:second('medir-ingreso',{'cantidad_adultos':1,'llaves_entregadas':0},when),n)
target=time.time()+1
rows=[t.collect(p) for p in [second('ingreso',{'cantidad_adultos':1,'llaves_entregadas':0,'control_llaves_version':version},target),second('guardar-config',{'version':version,'modalidad':'NUMERACION','penalidad_activa':False},target)]]
assert [r['status'] for r in rows] in ([201,409],[409,200]),rows
out['mode_race']={'statuses':[r['status'] for r in rows],'incompatible_ingress_prevented':True}
sql2("UPDATE ingresos SET estado='ANULADO'")
c=call2('config');call2('guardar-config',{'version':c['version'],'modalidad':'NUMERACION','penalidad_activa':False})
for n in [1,3,6]:measure(f'numbered_empty_catalog_{n}_sessions',lambda when:second('medir-catalogo',{},when),n)
call2('crear',{'codigo':'ONLY-B-01'},201)
assert [l['codigo'] for l in call2('catalogo')['data']]==['ONLY-B-01']
assert t.call('catalogo',{'buscar':'ONLY-B-01'})['total']==0
local=t.sql('SELECT COUNT(*) FROM llave_asignaciones')
b=call2('ingreso',{'cantidad_adultos':1,'control_llaves_version':call2('config')['version'],'llave_ids':[1]},201)['id']
assert t.sql('SELECT COUNT(*) FROM llave_asignaciones')==local
call2('entregar',t.op(b,llave_ids=[99999999]),422)
out['isolation']={'separate_databases':['sauna_m03a_qa','sauna_m03a_qa2'],'catalogs_independent':True,'overlapping_local_ids_independent':True,'foreign_unknown_id':422}
# Same catalog sizes in quantity mode: no catalog queries are allowed on ingress.
a=call2('asignaciones',{'ingreso_id':b})[0]
call2('devolver',t.op(b,asignacion_ids=[a['id']]))
sql2(f"UPDATE ingresos SET estado='ANULADO' WHERE id={b}")
for size in [50,150]:
 c=call2('config');call2('guardar-config',{'version':c['version'],'modalidad':'NUMERACION','penalidad_activa':False})
 current=int(sql2('SELECT COUNT(*) FROM llaves'))
 call2('crear',{'prefijo':'MATRIX-','desde':current+1,'hasta':size,'ceros':3},201)
 c=call2('config');call2('guardar-config',{'version':c['version'],'modalidad':'CANTIDAD','penalidad_activa':False})
 for n in [1,3,6]:measure(f'quantity_catalog_{size}_{n}_sessions',lambda when:second('medir-ingreso',{'cantidad_adultos':1,'llaves_entregadas':0},when),n)
# Reference code versus final code: same schema/fixtures/db, writes rolled back.
old=pathlib.Path(os.environ['M03A_REFERENCE_API'])
assert subprocess.check_output(['git','-C',str(old),'rev-parse','HEAD'],encoding='utf-8').strip()=='91547c8c70dff84b50dc8a17a806461670d9b4bc'
payload=base64.b64encode(json.dumps({'cantidad_adultos':1,'llaves_entregadas':0}).encode()).decode()
def comparison(root,when):return subprocess.Popen(['php','tools/contract/modulo03_worker.php','medir-ingreso',payload,str(when)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.PIPE,encoding='utf-8')
for root in [old,t.ROOT]:
    for _ in range(3):assert t.collect(comparison(root,0))['status']==201
for n in [1,3,6]:
    measure(f'reference_quantity_{n}_sessions',lambda when:comparison(old,when),n)
    measure(f'final_quantity_{n}_sessions',lambda when:comparison(t.ROOT,when),n)
# A paid account cannot finalize while another rental obligation remains.
a=t.ingreso([int(t.sql("SELECT id FROM llaves WHERE codigo='20'"))])
price=float(t.sql(f'SELECT total FROM ingresos WHERE id={a}'))
t.call('checkout',{'ingreso_id':a,'monto_efectivo':price},201)
t.sql(f"INSERT INTO consumos(ingreso_id,producto_id,cantidad,precio_unitario,tipo,estado_alquiler) VALUES({a},8,1,0,'ALQUILER','EN_USO')")
t.call('devolver',t.op(a,asignacion_ids=[t.pending(a)[0]['id']]))
assert t.sql(f'SELECT estado FROM ingresos WHERE id={a}')=='PENDIENTE_DEVOLUCION'
out['other_obligations']={'paid_last_key_with_rental':'PENDIENTE_DEVOLUCION'}
# A loss penalty uses the existing ticket detail and is charged once.
t.cfg(penalidad_activa=True,penalidad_importe='7.50')
a=t.ingreso([int(t.sql("SELECT id FROM llaves WHERE codigo='21'"))]);t.call('perdida',t.op(a,asignacion_ids=[t.pending(a)[0]['id']],observaciones='Comprobante QA'))
price=float(t.sql(f'SELECT total FROM ingresos WHERE id={a}'))
t.call('checkout',{'ingreso_id':a,'monto_efectivo':price},201)
receipt=json.loads(t.sql(f'SELECT detalle_perdidas FROM boletas WHERE ingreso_id={a}'))
assert receipt[0]['nombre']=='Llave 21 extraviada' and receipt[0]['total']==7.5
assert t.sql(f'SELECT total FROM boletas WHERE ingreso_id={a}')==f'{price:.2f}'
out['loss_receipt']={'key':'21','penalty':7.5,'charged_once':True,'existing_detail_format':True}
(t.ROOT/'tools/contract/modulo03a_complementarias_resultados.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False,indent=2))
