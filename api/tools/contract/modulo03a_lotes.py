"""Verifica ausencia de N+1 en escrituras de 50 y 150 llaves."""
import modulo03a_pruebas as t,json,statistics
out={}
t.call('crear',{'prefijo':'BATCH-03A-','desde':1,'hasta':150,'ceros':3},201)
keys=[int(v) for v in t.sql("SELECT id FROM llaves WHERE codigo LIKE 'BATCH-03A-%' ORDER BY id").splitlines()]
version=t.call('config')['version']
for count in [50,150]:
 p={'cantidad_adultos':1,'llave_ids':keys[:count],'control_llaves_version':version}
 samples=[t.collect(t.start('medir-ingreso',p)) for _ in range(5)]
 assert all(s['status']==201 for s in samples),samples
 i=t.ingreso(keys[:count]);a=t.pending(i)
 returns=[t.collect(t.start('medir-devolver',t.op(i,asignacion_ids=[x['id'] for x in a]))) for _ in range(5)]
 assert all(s['status']==200 for s in returns),returns
 for label,data in [('delivery',samples),('return',returns)]:
  out[f'{label}_{count}']={'samples':len(data),'p50_ms':statistics.median(s['ms'] for s in data),'p95_ms':max(s['ms'] for s in data),'sql_counts':sorted(set(s['queries'] for s in data))}
 t.call('devolver',t.op(i,asignacion_ids=[x['id'] for x in a]))
assert out['delivery_50']['sql_counts']==out['delivery_150']['sql_counts']
assert out['return_50']['sql_counts']==out['return_150']['sql_counts']
out['result']='PASS'
(t.ROOT/'tools/contract/modulo03a_lotes_resultados.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
print(json.dumps(out,indent=2))
