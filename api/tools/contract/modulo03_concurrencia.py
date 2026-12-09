"""Pruebas reales con procesos PHP independientes contra sauna_m03_qa solamente."""
import subprocess, json, base64, time, os, pathlib, statistics
ROOT=pathlib.Path(__file__).resolve().parents[2]
MYSQL=r"C:\laragon\bin\mysql\mariadb-10.11.18-winx64\bin\mysql.exe"
def sql(q):
    p=subprocess.run([MYSQL,"--host=127.0.0.1","--port=3306","--user=root","--database=sauna_m03_qa","--batch","--skip-column-names","--raw","-e",q],capture_output=True,text=True,check=True)
    return p.stdout.strip()
assert sql("SELECT DATABASE()")=="sauna_m03_qa"
def call(action,payload,target=0):
    encoded=base64.b64encode(json.dumps(payload).encode()).decode()
    return subprocess.Popen(["php","tools/contract/modulo03_worker.php",action,encoded,str(target)],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
def collect(p):
    out,err=p.communicate(timeout=45)
    if p.returncode or err: raise RuntimeError(err or out)
    return json.loads(out)
def parallel(jobs):
    target=time.time()+5
    ps=[call(a,p,target)for a,p in jobs]
    return [collect(p)for p in ps]
def single(a,p): return collect(call(a,p))
results={}
# Last-unit race uses both writers: initial account and later kitchen consumption.
sql("UPDATE productos SET controla_stock=1,stock=1 WHERE id=1")
existing=single("ingreso",{"cantidad_adultos":1,"llaves_entregadas":2})
assert existing["status"]==201,existing
ing=existing["body"]["data"]["id"]
rows=parallel([("ingreso",{"cantidad_adultos":1,"consumos":[{"producto_id":1,"cantidad":1}]}),("consumo",{"ingreso_id":ing,"producto_id":1,"cantidad":1})])
assert sorted(x["status"]for x in rows)==[201,422],rows
assert sql("SELECT stock FROM productos WHERE id=1")=="0"
results["M03-T01"]={"statuses":[x["status"]for x in rows],"stock":0}
# Same customer simultaneous and distinct clients.
cliente=int(sql("INSERT INTO clientes(dni,nombre_completo) VALUES(NULL,'M03 QA simultaneo'); SELECT LAST_INSERT_ID()"))
rows=parallel([("ingreso",{"cliente_id":cliente,"cantidad_adultos":1})]*2)
assert sorted(x["status"]for x in rows)==[201,409],rows
assert sql(f"SELECT COUNT(*) FROM ingresos WHERE cliente_id={cliente} AND estado='ACTIVO'")=="1"
# New identity/DNI created concurrently must not create two clients.
dni="93"+str(time.time_ns()%1000000).zfill(6)
rows=parallel([("ingreso",{"cliente_nombre":"M03 QA identidad nueva","cliente_dni":dni,"cantidad_adultos":1})]*2)
assert sorted(x["status"]for x in rows)==[201,409],rows
assert sql(f"SELECT COUNT(*) FROM clientes WHERE dni='{dni}'")=="1"
results["M03-T02"]={"same_client":[201,409],"new_dni":[201,409]}
rows=parallel([("ingreso",{"cantidad_adultos":1,"llaves_entregadas":0})for _ in range(20)])
assert all(x["status"]==201 for x in rows),rows
codes=[x["body"]["data"]["codigo"]for x in rows]
assert len(set(codes))==20
results["M03-T03"]={"successful":20,"unique_codes":20,"codes":codes,"p50_ms":statistics.median(x["ms"]for x in rows),"p95_ms":sorted(x["ms"]for x in rows)[18]}
rows=parallel([("llaves",{"ingreso_id":ing,"cantidad":1,"operacion_id":"m03-llave-uno"}),("llaves",{"ingreso_id":ing,"cantidad":1,"operacion_id":"m03-llave-dos"})])
assert all(x["status"]==200 for x in rows),rows
assert sql(f"SELECT llaves_devueltas FROM ingresos WHERE id={ing}")=="2"
extra=single("llaves",{"ingreso_id":ing,"cantidad":1})
assert extra["status"]==400,extra
results["M03-T04"]={"valid_returns":2,"extra_status":400}
# Warm measurements, same operation and products as baseline. Every measured write is rolled back.
sql("UPDATE productos SET stock=100 WHERE id IN (1,2,3,4,5,6,7,397,405,406)")
for n in [1,10]:
    ids=[1,2,3,4,5,6,7,397,405,406][:n]
    samples=[single("medir-ingreso",{"cantidad_adultos":1,"consumos":[{"producto_id":i,"cantidad":1}for i in ids]})for _ in range(20)]
    assert all(x["status"]==201 and x["product_reads"]==1 for x in samples),samples
    results[f"performance_{n}"]={"samples":20,"p50_ms":statistics.median(x["ms"]for x in samples),"p95_ms":sorted(x["ms"]for x in samples)[18],"product_reads":1,"sql_statements":samples[-1]["queries"],"writes":samples[-1]["writes"]}
print(json.dumps(results,ensure_ascii=False,indent=2))
(ROOT/"tools/contract/modulo03_resultados.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
