"""Los importes ya cobrados no reaparecen al resolver la devolución física."""
import modulo03a_pruebas as t,json
out={}
for label,extra in [('descuento',{'descuento':3}),('recargo',{'recargo_penalidad':2}),('cargo',{'cargo_perdida':4}),('combinado',{'descuento':3,'recargo_penalidad':2,'cargo_perdida':4})]:
 key=int(t.sql("SELECT id FROM llaves WHERE codigo='27'"));i=t.ingreso([key])
 base=float(t.sql(f'SELECT total FROM ingresos WHERE id={i}'))
 total=base-extra.get('descuento',0)+extra.get('recargo_penalidad',0)+extra.get('cargo_perdida',0)
 t.call('checkout',{'ingreso_id':i,'monto_efectivo':total,**extra},201)
 assert float(t.sql(f'SELECT total FROM ingresos WHERE id={i}'))==total
 before=t.sql(f"SELECT CONCAT(COUNT(*),'/',SUM(total),'/',SUM(monto_efectivo)) FROM boletas WHERE ingreso_id={i}")
 t.call('checkout',{'ingreso_id':i,'monto_efectivo':0},201)
 assert t.sql(f"SELECT CONCAT(COUNT(*),'/',SUM(total),'/',SUM(monto_efectivo)) FROM boletas WHERE ingreso_id={i}")==before
 t.call('checkout',{'ingreso_id':i,'monto_efectivo':0,'descuento':1},409)
 t.call('devolver',t.op(i,asignacion_ids=[t.pending(i)[0]['id']]))
 assert t.sql(f'SELECT estado FROM ingresos WHERE id={i}')=='FINALIZADO'
 assert t.sql(f"SELECT CONCAT(COUNT(*),'/',SUM(total),'/',SUM(monto_efectivo)) FROM boletas WHERE ingreso_id={i}")==before
 out[label]={'total':total,'closed_after_last_key':True,'receipts_and_cash_unchanged':True}
(t.ROOT/'tools/contract/modulo03a_saldos_resultados.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
print(json.dumps(out,indent=2))
