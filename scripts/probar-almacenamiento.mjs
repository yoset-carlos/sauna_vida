import { mkdtemp, writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const raiz=await mkdtemp(join(tmpdir(),'saunavida-almacenamiento-'));
const ejecutar=()=>spawnSync(process.execPath,['scripts/validate-session-storage.mjs',raiz],{encoding:'utf8'}).status;
await writeFile(join(raiz,'ejemplo.ts'), 'const estado = new Map();');if(ejecutar()!==0)throw Error('Rechazó memoria segura');
for(const ejemplo of ["localStorage.setItem('token', valor);", "sessionStorage.setItem('usuario', valor);", "indexedDB.open('clientes');", "const headers={Authorization: 'Bearer ficticio'};"]){await writeFile(join(raiz,'ejemplo.ts'),ejemplo);if(ejecutar()!==1)throw Error('No detectó almacenamiento inseguro');}
await unlink(join(raiz,'ejemplo.ts'));console.log('Cuatro casos inseguros bloqueados; memoria aceptada.');
