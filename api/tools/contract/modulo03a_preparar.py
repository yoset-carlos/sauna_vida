"""Restaura solo bases QA expresamente enumeradas. Requiere --reset."""
from pathlib import Path
import argparse,subprocess,os
p=argparse.ArgumentParser();p.add_argument('--reset',action='store_true');p.add_argument('--base',choices=['sauna_m03a_qa','sauna_m03a_qa2','sauna_m03_qa','sauna_m03a_restore'],default='sauna_m03a_qa');p.add_argument('--sin03a',action='store_true');a=p.parse_args()
if not a.reset:p.error('Indique --reset para restaurar fixtures QA')
r=Path(__file__).resolve().parents[2]
mysql=r'C:\laragon\bin\mysql\mariadb-10.11.18-winx64\bin\mysql.exe'
args=[mysql,'--host=127.0.0.1','--user=root','--default-character-set=utf8mb4']
assert a.base in ['sauna_m03a_qa','sauna_m03a_qa2','sauna_m03_qa','sauna_m03a_restore']
subprocess.run(args+['-e',f'DROP DATABASE IF EXISTS {a.base}; CREATE DATABASE {a.base} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'],check=True)
s=(r/'tools/contract/snapshot.sql').read_bytes().replace(b'`sauna_qa`',b'`'+a.base.encode()+b'`')
assert b'USE `sauna_tropical`' not in s and b'USE `sauna_qa`' not in s
subprocess.run(args+[a.base],input=s,check=True)
subprocess.run(args+[a.base,'-e',"CREATE TABLE migrations(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,migration VARCHAR(255),batch INT); INSERT INTO migrations(migration,batch) VALUES('0001_01_01_000000_baseline_schema',1)"],check=True)
env={**os.environ,'DB_DATABASE':a.base}
cmd=['php','artisan','migrate','--force']
if a.sin03a:
    for f in sorted((r/'database/migrations').glob('*.php')):
        if '020000_modulo03a' not in f.name:cmd+=['--path=database/migrations/'+f.name]
subprocess.run(cmd,cwd=r,env=env,check=True)
print('QA preparada:',a.base)
