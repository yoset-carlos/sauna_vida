# S01 — diagnóstico y plan de protección de credenciales

Fecha: 12/12/2026. Estado: trabajo parcial; no representa la aprobación de S01.
No registrar valores, capturas de secretos ni salidas sin redactar en este documento.

## Alcance y hallazgos

Se inspeccionó el `main` local `5b94ff08` y la referencia local `origin/main` `7661a244`; no se consultó el remoto, por lo que esta última puede estar desactualizada. La copia original tiene cambios ajenos sin confirmar; esta rama aislada se creó sobre el commit auditado y retiró del índice el archivo privado. `origin/main` contiene cuatro commits posteriores a `main`, incluido el despliegue automático. La revisión de contenido y referencias no sustituye un escaneo de todos los objetos y copias.

1. **Crítico — secretos en archivo rastreado.** `backend/.env.nube` contiene valores no vacíos para APP_KEY, credenciales MySQL y token de Factiliza. Tratar como comprometidos hasta que el responsable confirme su invalidación; se desconoce si siguen activos o corresponden a producción. El primer commit que incorporó los archivos de entorno identificados es `7e10f6d3`. Retirarlos del índice no elimina su historial.
2. **Alto — transporte de Factiliza.** `backend/app/Http/Controllers/Api/ClienteIngresoController.php:68` en `main` desactiva la verificación TLS en la solicitud autenticada. Un intermediario podría obtener el token y los datos. Se retiró `withoutVerifying()` en la rama S01; falta verificar la cadena de CA y una consulta real autorizada. No compensar desactivando TLS.
3. **Alto — empaquetado automático.** En `origin/main`, `.github/workflows/deploy-production.yml` excluye solo `.env`, no `.env.nube` u otras variantes, al copiar backend. El script de despliegue conserva y respalda el árbol público, con posibles copias adicionales. No se verificó si el flujo está habilitado o ejecutado ni el acceso HTTP real. Desactivar el despliegue automático al integrar la solución y reemplazarlo por CI sin despliegue; hasta entonces tratar artefactos, releases y respaldos como potencialmente sensibles.
4. **Alto — datos y respaldos versionados.** `bd/saunavid_db (1).sql` y `docs/_backup/*.sql` están rastreados. Pueden contener datos personales; no se ha evaluado su contenido ni retirado información histórica. Inventariar acceso, copias y necesidad legal antes de decidir su tratamiento.
5. **Medio — configuración de frontend rastreada.** `frontend/.env` y `.env.production` contienen `VITE_API_BASE_URL`; las variables Vite se publican en el navegador y no son un almacén de secretos. Comprobar su valor y necesidad de forma privada antes de retirar seguimiento; los dos archivos afectan la compilación según modo.
6. **Medio — frontera pública no verificada.** `backend/.htaccess` redirige a `public/` en Apache, pero no demuestra que toda variante de configuración o respaldo sea inaccesible en el hosting. La guía describe cPanel sin SSH, mientras `origin/main` usa SSH automatizado. Verificar configuración y permisos reales con el responsable, sin solicitar ni mostrar contenido privado.

## Dependencias y riesgos de rotación

MySQL usa `backend/config/database.php` y puede priorizar `DATABASE_URL`; revisar también scripts, tareas, backups, otros consumidores y caché de configuración. Factiliza usa `FACTILIZA_TOKEN` y `FACTILIZA_URL` directamente desde el controlador: probar con y sin caché de configuración, pues `env()` fuera de archivos de configuración puede no resolver como se espera tras `config:cache`.

Para APP_KEY, la búsqueda en `main` por `Crypt::`, `encrypt(`, `decrypt(`, casts `encrypted`, rutas firmadas y validación de firma no encontró usos propios, pero no cubre todas las formas dinámicas, proveedores, base de datos, instalaciones externas ni backups. El grupo web incluye `EncryptCookies`, sesión y middleware de firma; la configuración predeterminada no cifra la sesión en almacenamiento. La API usa Sanctum sin middleware stateful. La rotación puede invalidar cookies y firmas y volver ilegibles datos cifrados no detectados. No asumir `APP_PREVIOUS_KEYS` en Laravel 10. Confirmar versión instalada, revisar datos y ensayar antes de generar clave.

## Rotación por etapas y recuperación

En todos los casos: inventariar consumidores y titulares, restringir acceso, verificar respaldo restaurable en ubicación privada y registrar responsables y ventana. Ensayar con datos ficticios; no registrar credenciales en terminal, logs, issues o archivos versionados. Confirmar funcionamiento del reemplazo antes de invalidar el anterior, y verificar la invalidación después.

- **MySQL:** crear credencial o usuario nuevo de privilegios mínimos; validar conexión y operaciones autorizadas con copia aislada; actualizar configuración privada y caché en ventana autorizada; verificar login, caja, ventas e inventario; revocar credencial anterior. Para recuperar, usar otra credencial válida segura y preservar operaciones posteriores, nunca restaurar una base antigua sobre datos nuevos.
- **Factiliza:** confirmar proveedor, consumidores y vigencia; corregir y probar TLS; emitir token nuevo, probar consulta con DNI de prueba autorizado, cambiar configuración privada y validar; revocar el anterior. Si falla, usar temporalmente el flujo local sin consulta externa o una credencial nueva segura, según operación acordada.
- **APP_KEY:** inventariar cifrado persistente, cookies, enlaces, otros servicios y respaldos; verificar recuperación descifrando muestras ficticias o datos controlados sin exponerlos. Planear migración de datos cifrados y vencimiento de sesiones/enlaces antes del cambio, con ventana y rollback ensayado. La clave antigua comprometida no debe volver a operar en producción; conservarla cifrada y con acceso mínimo solo si resulta imprescindible para descifrar y migrar datos, según política del responsable, y destruirla tras verificar migración.
- **Otros secretos:** inventariar credenciales SSH, GitHub, servicios, backups y copias de `.env`; revocar y sustituir individualmente cuando se confirme exposición y dependencia. GitHub Secrets solo si existe automatización autorizada que los requiera. Revocar el acceso SSH de automatización una vez desactivado y confirmado que no existen otros consumidores.

## Prevención y validación

El `.gitignore` evita incorporar archivos privados comunes, pero no retira los ya rastreados ni impide `git add -f`. En la rama S01 se retiró del índice `backend/.env.nube`, se configuraron `.gitleaks.toml` y el hook, y Gitleaks 8.28.0 verificó detección, bloqueo de commit y redacción con datos ficticios. Instalar una versión fijada y verificada, revisar `core.hooksPath` antes de activarlo y verificar detección de un fixture sintético en un repositorio temporal; comprobar salida redactada y ausencia de secretos en artefactos. Excepciones: fingerprint específico, justificación, responsable y revisión periódica, nunca directorios completos. [Documentación oficial de Gitleaks](https://github.com/gitleaks/gitleaks).

La rama S01 incorpora CI con checkout fijado por SHA, Gitleaks con versión e integridad verificadas, permisos mínimos y escaneo de cambios. Falta la ejecución remota y un escaneo histórico controlado. No publicar resultados con valores. Coordinar con H04 la protección de `main` y checks obligatorios; un YAML por sí solo no impone protección de rama. Validar también exclusiones de `.env*`, backups y archivos sensibles en cada paquete sin excluir las plantillas necesarias.

## Limpieza histórica — pendiente de autorización específica

1. Confirmar y documentar invalidación de cada secreto; localizar commits, todas las ramas, etiquetas, forks, PR, cachés, artifacts, releases, clones, hosting y respaldos. Las referencias locales pueden no ser exhaustivas.
2. Crear respaldo cifrado, restringido y verificado fuera del directorio público, con retención y custodio definidos. No incluir valores en el registro de ejecución.
3. En clon espejo aislado ensayar `git-filter-repo` con reglas revisadas para rutas y, cuando sea necesario, sustitución de contenidos; revisar consecuencias en firmas, hashes, PR y referencias. No ejecutar el filtro sobre este repositorio de trabajo.
4. Tras aprobación específica, coordinar ventana y congelación de escrituras, reescribir y publicar referencias, solicitar limpieza de cachés y copias al proveedor cuando proceda, y comunicar nuevos hashes.
5. Re-clonar o resincronizar cada copia de forma controlada, preservando cambios no publicados y configuración privada; no mezclar historia antigua. Repetir escaneo y búsquedas por rutas y huellas, verificar referencias remotas y acceso, y registrar limitaciones. Un escaneo limpio no demuestra eliminación de copias externas.

## Despliegue manual y recuperación

La secuencia prevista es local → pruebas → GitHub → SSH manual → `git pull` → comprobaciones, solo si se confirma que SSH y un checkout en el servidor son compatibles con la instalación real. No ejecutar `git pull` directamente sobre `public_html` sin comprobar document root, permisos, archivos rastreados y conservación de `.env` y `storage`; Git no construye automáticamente frontend ni instala dependencias. Si el hosting no admite SSH, acordar un procedimiento manual alternativo antes de sustituir el actual.

Preparar una versión identificada, build verificado, exclusiones y respaldo fuera del acceso web. Riesgo bajo: conservar commit estable y compilación; medio: respaldar componente afectado y ejecutar regresiones; alto: verificar restauración, ventana y responsable. Ensayar reversión del código y dependencias sin reemplazar base de datos ni operaciones posteriores; no restaurar secretos comprometidos. Verificar HTTP, autenticación, conexión, caja y consultas autorizadas. Sin acceso al hosting no se han comprobado estas condiciones.

## Pruebas y criterios

Ejecutado: inspección de referencias y configuración, prueba sintética de Gitleaks, compilación frontend y suite Feature sobre la base local configurada, tras respaldo en la carpeta existente: 166 pruebas, 641 aserciones, 10 omitidas y ninguna fallida. Factiliza se probó con respuesta simulada y TLS activado; no se probó el servicio real, recuperación del respaldo, GitHub Actions ni hosting. Las pruebas omitidas siguen pendientes; la base local contiene datos y requiere respaldo antes de futuras ejecuciones.

El listado autoritativo de los **26 criterios S01** se consultó en Notion y se coteja en `seguridad-s01.md`, con evidencias y pendientes. Quedan pendientes la ejecución remota de CI, comprobación del hosting y del empaquetado manual, pruebas omitidas y coordinación H04/S06. No se modificaron credenciales ni hosting, ni se reescribió historial.
