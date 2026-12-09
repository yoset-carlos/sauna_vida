"""Restauración e interrupción real de migración. Solo sauna_m03_restore."""
import subprocess, pathlib, hashlib, json, argparse
p=argparse.ArgumentParser();p.add_argument("--backup",required=True);args=p.parse_args()
backup=pathlib.Path(args.backup);assert backup.is_file()
root=pathlib.Path(__file__).resolve().parents[2]
mysql=r"C:\laragon\bin\mysql\mariadb-10.11.18-winx64\bin\mysql.exe"
def run(q,db=None):
    cmd=[mysql,"--host=127.0.0.1","--port=3306","--user=root","--batch","--skip-column-names","--raw"]
    if db:cmd+=["--database="+db]
    return subprocess.run(cmd+["-e",q],capture_output=True,check=True).stdout
def restore():
    with backup.open("rb")as f:
        subprocess.run([mysql,"--host=127.0.0.1","--port=3306","--user=root","--database=sauna_m03_restore"],stdin=f,capture_output=True,check=True)
run("CREATE DATABASE sauna_m03_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
restore()
columns=[x.split(b"\t")[0].decode()for x in run("SHOW COLUMNS FROM ingresos","sauna_m03_restore").splitlines()]
select="SELECT "+",".join(chr(96)+c+chr(96)for c in columns)+" FROM ingresos"
before=run(select+" ORDER BY id","sauna_m03_restore")
for stage in ["fallar","reanudar","repetir"]:
    a=subprocess.run(["php","tools/contract/modulo03_recuperacion.php",stage],cwd=root,capture_output=True,text=True,check=True)
    print(stage+": "+a.stdout.strip(),flush=True)
    assert before==run(select+" WHERE tarifas_normalizadas=0 ORDER BY id","sauna_m03_restore"),"Histórico cambió durante migración"
assert run("SELECT DATABASE()","sauna_m03_restore").strip()==b"sauna_m03_restore"
run("DROP DATABASE sauna_m03_restore")
run("CREATE DATABASE sauna_m03_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
restore()
assert before==run(select+" ORDER BY id","sauna_m03_restore")
out={"M03-T06":"PASS","historicos":len(before.splitlines()),"sha256_logical_rows":hashlib.sha256(before).hexdigest(),"interrupcion":"ensayada tras DDL parcial","reanudacion":"PASS","repeticion":"PASS","restauracion":"PASS"}
(root/"tools/contract/modulo03_recuperacion_resultados.json").write_text(json.dumps(out,indent=2),encoding="utf-8")
print(json.dumps(out,indent=2))
