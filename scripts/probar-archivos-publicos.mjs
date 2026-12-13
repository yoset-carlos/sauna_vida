import { mkdtemp, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const raiz = await mkdtemp(join(tmpdir(), 's02-validacion-'));
for (const carpeta of ['scripts', 'frontend/public/sub', 'frontend/dist/sub', 'backend/public/sub']) await mkdir(join(raiz, carpeta), { recursive: true });
await copyFile('scripts/validate-public-files.mjs', join(raiz, 'scripts/validate-public-files.mjs'));
await writeFile(join(raiz, 'backend/public/index.php'), '');
const ejecutar = () => spawnSync(process.execPath, [join(raiz, 'scripts/validate-public-files.mjs'), '--dist'], { encoding: 'utf8' }).status;
if (ejecutar() !== 0) throw new Error('El caso permitido falló');
for (const ruta of ['frontend/public/sub/falso.PHP', 'frontend/dist/sub/falso.phtml', 'backend/public/sub/falso.php', 'frontend/dist/sub/.env.test']) {
  const archivo = join(raiz, ruta);
  await writeFile(archivo, 'contenido ficticio');
  if (ejecutar() !== 1) throw new Error(`No se bloqueó ${ruta}`);
  const { unlink } = await import('node:fs/promises');
  await unlink(archivo);
}
console.log('Validación ficticia: cuatro casos bloqueados y caso permitido correcto.');
