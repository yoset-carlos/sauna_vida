"""Pruebas de integración y concurrencia reales. Solo sauna_m03a_qa (datos anonimizados)."""
import base64, concurrent.futures, json, pathlib, statistics, subprocess, time, uuid
ROOT=pathlib.Path(__file__).resolve().parents[2]
MYSQL=r"C:\laragon\bin\mysql\mariadb-10.11.18-winx64\bin\mysql.exe"
RESULT={"database":"sauna_m03a_qa","engine":"MariaDB 10.11","cases":{},"measurements":{}}
def sql(q):
    p=subprocess.run([MYSQL,"--host=127.0.0.1","--user=root","--default-character-set=utf8mb4","--batch","--skip-column-names","--raw","sauna_m03a_qa","-e",q],capture_output=True,check=True,encoding="utf-8")
    return p.stdout.strip()
assert sql("SELECT DATABASE()") == "sauna_m03a_qa"
def start(action,p=None,target=0):
    enc=base64.b64encode(json.dumps(p or {}).encode()).decode()
    return subprocess.Popen(["php","tools/contract/modulo03a_worker.php",action,enc,str(target)],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,encoding="utf-8")
def collect(p):
    out,err=p.communicate(timeout=45)
    assert p.returncode==0 and not err,(out,err)
    return json.loads(out)
def call(action,p=None,status=200):
    if action=="checkout":p={"monto_yape":0,**(p or {})}
    r=collect(start(action,p))
    assert r["status"]==status,(action,p,r)
    return r.get("body",{}).get("data",r)
def parallel(jobs):
    target=time.time()+1
    ps=[start(a,p,target) for a,p in jobs]
    return [collect(p) for p in ps]
def op(ing,**extra):return {"ingreso_id":ing,"operacion_id":str(uuid.uuid4()),**extra}
def cfg(mode=None,**extra):
    c=call("config")
    return call("guardar-config",{"version":c["version"],"modalidad":mode or c["modalidad"],"penalidad_activa":bool(c["penalidad_activa"]),"penalidad_importe":c["penalidad_importe"],**extra})
def ingreso(ids=None,**extra):
    c=call("config")
    p={"cantidad_adultos":1,"llaves_entregadas":0,"control_llaves_version":c["version"],**extra}
    if ids is not None:p["llave_ids"]=ids
    return call("ingreso",p,201)["id"]
def ids():return [int(x) for x in sql("SELECT id FROM llaves ORDER BY id").splitlines()]
def asignaciones(i):return call("asignaciones",{"ingreso_id":i})
def pending(i):return [a for a in asignaciones(i) if a["resuelta_at"] is None]
def finish_fixtures():
    # Solo fixtures QA: no se fabrican devoluciones. Se conservan cantidades históricas.
    sql("UPDATE ingresos SET estado='ANULADO' WHERE modalidad_llaves='CANTIDAD'")
def mark(case,details):
    RESULT["cases"][case]={"result":"PASS",**details}; print(case, "PASS", flush=True)
def save():
    (ROOT/"tools/contract/modulo03a_resultados.json").write_text(json.dumps(RESULT,ensure_ascii=False,indent=2),encoding="utf-8")
if __name__=='__main__':
    try:
        finish_fixtures()
        # Clean fixture state by using a fresh QA database for each full invocation (README procedure).
        assert sql("SELECT COUNT(*) FROM llaves")=="0", "Restaurar QA antes de repetir la suite completa"
        cfg("CANTIDAD")
        before=sql("SELECT COUNT(*) FROM ingresos")
        i=ingreso(llaves_entregadas=3)
        assert not collect(start("medir-ingreso",{"cantidad_adultos":1,"llaves_entregadas":0}))["catalog_queries"]
        assert collect(start("medir-activos"))["catalog_queries"]==0
        call("devolver",op(i,cantidad=1));call("entregar",op(i,cantidad=2));call("devolver",op(i,cantidad=4))
        for n in [-1,1.5,10001]:call("ingreso",{"cantidad_adultos":1,"llaves_entregadas":n},422)
        z=ingreso(llaves_entregadas=0)
        mark("M03-T08",{"zero_keys":True,"partial_and_additional":True,"catalog_queries":0})
        call("guardar-config",{"version":call("config")["version"],"modalidad":"NUMERACION","penalidad_activa":False},409)
        finish_fixtures()
        # Only pre-existing cancelled history is exempt; a new cancelled debt still blocks switching.
        outstanding=ingreso(llaves_entregadas=1)
        sql(f"UPDATE ingresos SET estado='ANULADO' WHERE id={outstanding}")
        call("guardar-config",{"version":call("config")["version"],"modalidad":"NUMERACION","penalidad_activa":False},409)
        sql(f"UPDATE ingresos SET estado='ACTIVO' WHERE id={outstanding}")
        call("devolver",op(outstanding,cantidad=1))
        finish_fixtures();cfg("NUMERACION")
        call("crear",{"desde":1,"hasta":30,"ceros":2,"vista_previa":True},201)
        assert sql("SELECT COUNT(*) FROM llaves")=="0"
        call("crear",{"desde":1,"hasta":30,"ceros":2},201)
        call("crear",{"codigo":"VIP-01"},201)
        call("crear",{"codigo":"A-01"},201)
        call("crear",{"desde":30,"hasta":35,"ceros":2},409)
        assert sql("SELECT COUNT(*) FROM llaves")=="32"
        call("crear",{"desde":0,"hasta":500},422)
        call("crear",{"codigo":"vip-01"},409)
        l=ids();i=ingreso([l[4],l[11],l[24]])
        assert [a["codigo"] for a in pending(i)]==["05","12","25"]
        assert len(call("catalogo")["data"])==32
        zero=ingreso([])
        mark("M03-T09",{"codes":["05","12","25","A-01","VIP-01"],"atomic_duplicates":True,"zero_keys":True})
        rows=parallel([("ingreso",{"cantidad_adultos":1,"control_llaves_version":call("config")["version"],"llave_ids":[l[0]]})]*2)
        assert sorted(r["status"] for r in rows)==[201,409],rows
        race=next(r["body"]["data"]["id"] for r in rows if r["status"]==201)
        assert sql("SELECT COUNT(*) FROM llave_asignaciones WHERE llave_activa="+str(l[0]))=="1"
        mark("M03-T10",{"concurrent_statuses":[201,409],"active_assignment_count":1})
        a=pending(i);p=op(i,asignacion_ids=[a[1]["id"]]);call("devolver",p)
        avail=call("catalogo",{"buscar":"12"})["data"][0]
        assert avail["disponibilidad"]=="DISPONIBLE"
        assert [a["codigo"] for a in pending(i)]==["05","25"]
        mark("M03-T11",{"returned":"12","pending":["05","25"]})
        call("devolver",op(zero,asignacion_ids=[a[0]["id"]]),422)
        call("legacy-devolver",{"ingreso_id":i,"cantidad":1},422)
        mark("M03-T13",{"foreign_return_status":422,"scalar_bypass_status":422})
        call("entregar",op(zero,llave_ids=[l[11]]))
        call("devolver",p) # Replay must not release the later assignment.
        assert len(pending(zero))==1
        call("devolver",op(i,asignacion_ids=[a[1]["id"]]),409)
        call("devolver",{**p,"asignacion_ids":[a[0]["id"]]},409)
        call("devolver",{**p,"_actor":9},409)
        mark("M03-T14",{"replay_keeps_later_assignment":True,"payload_and_actor_conflicts":409})
        call("devolver",op(i,asignacion_ids=[a[0]["id"],a[2]["id"]]))
        assert sql(f"SELECT estado FROM ingresos WHERE id={i}")=="ACTIVO" # unpaid is still open
        sql("UPDATE sesiones_caja SET estado='CERRADA' WHERE estado='ABIERTA'; INSERT INTO sesiones_caja(usuario_id,monto_inicial,estado,fecha_apertura) VALUES(1,0,'ABIERTA',NOW())")
        # QA-only authenticated cashier 1 owns the synthetic open till.
        price=float(sql(f"SELECT total FROM ingresos WHERE id={zero}"))
        paid=call("checkout",{"ingreso_id":zero,"monto_efectivo":price,"permitir_pendientes":False},201)
        boletas=sql(f"SELECT COUNT(*) FROM boletas WHERE ingreso_id={zero}")
        assert sql(f"SELECT estado FROM ingresos WHERE id={zero}")=="PENDIENTE_DEVOLUCION"
        sql(f"UPDATE ingresos SET fecha_ingreso=DATE_SUB(NOW(),INTERVAL 3 DAY) WHERE id={zero}")
        assert any(r["id"]==zero for r in call("activos"))
        call("devolver",op(zero,asignacion_ids=[pending(zero)[0]["id"]]))
        assert sql(f"SELECT estado FROM ingresos WHERE id={zero}")=="FINALIZADO"
        assert sql(f"SELECT COUNT(*) FROM boletas WHERE ingreso_id={zero}")==boletas
        mark("M03-T16",{"checkout_with_pending":201,"paid_return_no_second_receipt":True,"visible_after_24h":True})
        mark("M03-T12",{"paid_finalizes":True,"unpaid_stays_open":True})
        cfg(penalidad_activa=True,penalidad_importe="7.50")
        lost=ingreso([l[1]]);a=pending(lost)[0]
        call("perdida",op(lost,asignacion_ids=[a["id"]],observaciones="Pérdida sintética QA"))
        assert sql(f"SELECT estado_operativo FROM llaves WHERE id={l[1]}")=="PERDIDA"
        assert float(sql(f"SELECT penalidad_llaves FROM ingresos WHERE id={lost}"))==7.5
        call("estado",{"llave_id":l[1],"estado_operativo":"ACTIVA","observaciones":"Recuperada QA","_actor":9},403)
        call("estado",{"llave_id":l[1],"estado_operativo":"ACTIVA","observaciones":"Recuperada QA"})
        assert float(sql(f"SELECT penalidad_llaves FROM ingresos WHERE id={lost}"))==7.5
        call("estado",{"llave_id":l[0],"estado_operativo":"MANTENIMIENTO","observaciones":"QA"},409)
        # Paid loss records incident, without changing final boleta or charging automatically.
        post=ingreso([l[2]])
        call("checkout",{"ingreso_id":post,"monto_efectivo":price},201)
        old=sql(f"SELECT CONCAT(total,'/',monto_efectivo) FROM boletas WHERE ingreso_id={post}")
        res=call("perdida",op(post,asignacion_ids=[pending(post)[0]["id"]],observaciones="Pérdida después del cobro QA"))
        assert res["cobro_bloqueado"] is True
        assert res["estado"]=="FINALIZADO" # Bloquear solo el cargo posterior, no la visita resuelta.
        assert sql(f"SELECT CONCAT(total,'/',monto_efectivo) FROM boletas WHERE ingreso_id={post}")==old
        assert sql(f"SELECT penalidad_llaves FROM ingresos WHERE id={post}")=="0.00"
        cfg(penalidad_activa=False)
        nofee=ingreso([l[3]])
        call("perdida",op(nofee,asignacion_ids=[pending(nofee)[0]["id"]],observaciones="Sin penalidad QA"))
        assert sql(f"SELECT penalidad_llaves FROM ingresos WHERE id={nofee}")=="0.00"
        mark("M03-T15",{"optional_penalty":"0.00 / 7.50","lost_not_available":True,"recovery_keeps_charge":True,"postpaid_charge_blocked":True})
        assert call("catalogo",{"buscar":"VIP-01"})["total"]==1
        assert call("catalogo",{"buscar":"%"})["total"]==0
        assert call("catalogo",{"buscar":"A-01"})["data"][0]["codigo"]=="A-01"
        mark("M03-T17",{"literal_code_search":True,"leading_zeros":True})
        call("guardar-config",{"version":call("config")["version"],"modalidad":"CANTIDAD","penalidad_activa":False},409)
        stale=call("config")["version"];cfg()
        call("ingreso",{"cantidad_adultos":1,"control_llaves_version":stale,"llave_ids":[]},409)
        mark("M03-T18",{"active_switch_blocked":409,"stale_ingress_blocked":409})
        for action,payload in [("config",{}),("catalogo",{}),("entregar",op(i,llave_ids=[l[8]]))]:call(action,{**payload,"_actor":0},401)
        call("crear",{"codigo":"NO","_actor":9},403)
        call("catalogo",{"_actor":7},403)
        call("permisos",{"usuario_id":9,"permisos":["PERDIDA","RECUPERACION","HISTORIAL"]})
        call("estado",{"llave_id":l[3],"estado_operativo":"ACTIVA","observaciones":"Recuperación autorizada QA","_actor":9})
        call("permisos",{"usuario_id":9,"permisos":[]})
        call("entregar",op(i,llave_ids=[99999999]),422)
        mark("M03-T19",{"unauthenticated":401,"unauthorized":403,"granted_recovery":True,"foreign_identifier":422})
        # Fault injected after assignment insert: entire operation including ledger must roll back.
        n=sql("SELECT COUNT(*) FROM llave_asignaciones");e=sql("SELECT COUNT(*) FROM llave_eventos");d=sql(f"SELECT llaves_entregadas FROM ingresos WHERE id={i}")
        call("entregar",op(i,llave_ids=[l[5]],_fail="insert into `llave_asignaciones`"),500)
        assert sql("SELECT COUNT(*) FROM llave_asignaciones")==n and sql("SELECT COUNT(*) FROM llave_eventos")==e
        assert sql(f"SELECT llaves_entregadas FROM ingresos WHERE id={i}")==d
        retry=op(i,llave_ids=[l[5]])
        call("entregar",retry);call("entregar",retry)
        a=pending(i)[0];call("devolver",op(i,asignacion_ids=[a["id"]],_fail="update `llave_asignaciones`"),500)
        assert len(pending(i))==1
        mark("M03-T20",{"assignment_and_return_rollback":True,"retry_once":True})
        oldpersons=sql(f"SELECT CONCAT(subtotal_acceso,'/',personas_detalle) FROM ingresos WHERE id={i}")
        rows=parallel([("entregar",op(i,llave_ids=[l[6]])),("entregar",op(race,llave_ids=[l[6]]))])
        assert sorted(r["status"] for r in rows)==[200,409],rows
        assert sql(f"SELECT CONCAT(subtotal_acceso,'/',personas_detalle) FROM ingresos WHERE id={i}")==oldpersons
        call("checkout",{"ingreso_id":i,"devolver_todo":True,"monto_efectivo":price},422)
        mark("M03-T22",{"simultaneous_extra_delivery":[200,409],"tariffs_and_people_preserved":True,"no_fake_return":422})
        # Measure bounded catalog and active-list queries for 0 / 50 / 150 catalog entries.
        for count in [50,150]:
            current=int(sql("SELECT COUNT(*) FROM llaves"))
            if current<count:call("crear",{"prefijo":"PERF-","desde":current+1,"hasta":count,"ceros":3},201)
            for sessions in [1,3,6]:
                samples=[]
                for _ in range(3):samples.extend(parallel([("medir-catalogo",{})]*sessions))
                assert all(s["status"]==200 for s in samples),samples
                times=sorted(s["ms"] for s in samples)
                RESULT["measurements"][f"catalog_{count}_{sessions}_sessions"]={"samples":len(times),"p50_ms":statistics.median(times),"p95_ms":times[min(len(times)-1,int(len(times)*.95))],"sql_count":sorted(set(s["queries"] for s in samples)),"max_rows":max(len(s["body"]["data"]["data"]) for s in samples)}
        mark("M03-T21",{"bounded_page_size":50,"samples":"see measurements","sessions":[1,3,6]})
        RESULT["status"]="PASS"; save()
    except Exception:
        RESULT["status"]="FAILED";save();raise
