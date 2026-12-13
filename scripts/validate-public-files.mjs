import { readdir, lstat } from 'node:fs/promises';
import { resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ejecutables = new Set(['.php', '.php3', '.php4', '.php5', '.php7', '.php8', '.phtml', '.phar', '.cgi', '.pl', '.asp', '.aspx', '.jsp']);
const privados = /^(?:\.env(?:\..*)?|\.git|.*\.(?:sql|sql\.gz|log|bak|backup|pem|key))$/i;
let errores = 0;
async function revisar(base, obligatoria, backend = false) {
  async function recorrer(ruta) {
    let entradas;
    try { entradas = await readdir(ruta, { withFileTypes: true }); }
    catch (e) { if (e.code === 'ENOENT' && !obligatoria && ruta === base) return; throw e; }
    for (const entrada of entradas) {
      const rutaActual = resolve(ruta, entrada.name);
      const nombre = relative(base, rutaActual).replaceAll('\\', '/');
      if ((await lstat(rutaActual)).isSymbolicLink()) { console.error(`Enlace no permitido: ${nombre}`); errores++; continue; }
      if (privados.test(entrada.name)) { console.error(`Archivo privado: ${nombre}`); errores++; continue; }
      if (entrada.isDirectory()) { await recorrer(rutaActual); continue; }
      if (ejecutables.has(extname(entrada.name).toLowerCase()) && !(backend && nombre === 'index.php')) {
        console.error(`Ejecutable no permitido: ${nombre}`); errores++;
      }
    }
  }
  await recorrer(base);
}
await revisar(resolve(raiz, 'frontend/public'), true);
await revisar(resolve(raiz, 'backend/public'), true, true);
if (process.argv.includes('--dist')) await revisar(resolve(raiz, 'frontend/dist'), true);
if (errores) process.exitCode = 1;
else console.log('Validación de archivos públicos correcta.');
