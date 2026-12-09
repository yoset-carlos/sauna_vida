"""EXPLAIN real sobre índices del nuevo dominio, solo lectura en QA."""
import modulo03a_pruebas as t,json
queries={
 'catalog_prefix':"SELECT l.id,l.codigo,a.ingreso_id FROM llaves l LEFT JOIN llave_asignaciones a ON a.llave_activa=l.id WHERE l.codigo LIKE 'VIP%' ORDER BY l.codigo LIMIT 50",
 'active_assignment':"SELECT id FROM llave_asignaciones WHERE llave_activa=12",
 'pending_by_account':"SELECT id FROM llave_asignaciones WHERE ingreso_id=2000 AND resuelta_at IS NULL",
 'key_history':"SELECT * FROM llave_eventos WHERE llave_id=12 ORDER BY id DESC LIMIT 50"
}
out={name:{'sql':q,'explain_tsv':t.sql('EXPLAIN '+q)} for name,q in queries.items()}
(t.ROOT/'tools/contract/modulo03a_explain.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False,indent=2))
