import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz=resolve(process.argv[2] || fileURLToPath(new URL('../frontend/src',import.meta.url)));
let errores=0;
async function recorrer(carpeta){for(const entrada of await readdir(carpeta,{withFileTypes:true})){const ruta=resolve(carpeta,entrada.name);if(entrada.isDirectory()){await recorrer(ruta);continue;}if(!/\.[jt]sx?$/.test(entrada.name))continue;const codigo=await readFile(ruta,'utf8');const nombre=relative(raiz,ruta).replaceAll('\\','/');
 const escrituras=[...codigo.matchAll(/(?:localStorage|sessionStorage)\s*\.\s*setItem\s*\(([^\n]*)/g)];
 for(const m of escrituras){const permitida=(nombre==='hooks/useLocalStorageState.ts'&&codigo.includes("key.startsWith('saunavida_pref_')"))||(nombre==='modules/dashboard/DashboardPage.tsx'&&m[1].startsWith('CLAVE_VERSION_VISTA,'))||(nombre==='utils/syncQueue.ts'&&m[1].startsWith("'pending_payments',"));if(!permitida){console.error('Persistencia no autorizada: '+nombre);errores++;}}
 if(/indexedDB\s*\.\s*open\s*\(|Authorization\s*[:=][^\n]*Bearer|localStorage\s*\.\s*getItem\s*\(\s*['"](?:token|saunavida_cached_user)['"]/.test(codigo)){console.error('Credenciales o almacenamiento no autorizado: '+nombre);errores++;}
}}
await recorrer(raiz);if(errores)process.exitCode=1;else console.log('Política de almacenamiento de sesión correcta.');
