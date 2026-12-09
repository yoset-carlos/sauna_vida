"""Ensayo de respaldo/restauración únicamente en sauna_m03a_restore."""
import subprocess,hashlib,json,pathlib
r=pathlib.Path(__file__).resolve().parents[2]
mysql=r'C:\laragon\bin\mysql\mariadb-10.11.18-winx64\bin\mysql.exe'
dump=r'C:\laragon\bin\mysql\mariadb-10.11.18-winx64\bin\mysqldump.exe'
args=[mysql,'--host=127.0.0.1','--user=root','--batch','--skip-column-names','--raw','sauna_m03a_restore']
def sql(q):return subprocess.run(args+['-e',q],capture_output=True,check=True).stdout
assert sql('SELECT DATABASE()').strip()==b'sauna_m03a_restore'
sql("INSERT INTO llaves(codigo) VALUES('BACKUP-QA-01')")
def digest():
 tables=[s.decode() for s in sql('SHOW TABLES').splitlines()]
 values={}
 for table in tables:
  rows=sql(f'SELECT * FROM `{table}`').splitlines();rows.sort()
  values[table]=hashlib.sha256(b'\n'.join(rows)).hexdigest()
 return values
before=digest()
backup=subprocess.run([dump,'--host=127.0.0.1','--user=root','--single-transaction','--skip-comments','sauna_m03a_restore'],capture_output=True,check=True).stdout
assert b'USE `sauna_tropical`' not in backup
sql("UPDATE llaves SET estado_operativo='MANTENIMIENTO' WHERE codigo='BACKUP-QA-01'")
assert digest()!=before
subprocess.run(args,input=backup,capture_output=True,check=True)
after=digest();assert before==after
out={'status':'PASS','database':'sauna_m03a_restore','tables_verified':len(before),'backup_bytes':len(backup),'all_table_hashes_equal':before==after,'table_hashes':after}
(r/'tools/contract/modulo03a_backup_resultados.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in out.items() if k!='table_hashes'},indent=2))
