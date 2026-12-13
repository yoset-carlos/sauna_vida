# S01: operación, pruebas y aceptación

Referencia: [S01 en Notion](https://app.notion.com/p/43436035b0e2816a8238cb43e274055a). Rama basada en `origin/main` 7661a244. Los cambios son locales y no autorizan acciones en producción.

## Puesta en marcha y prevención

Gitleaks 8.28.0: descargar desde https://github.com/gitleaks/gitleaks/releases/tag/v8.28.0 y verificar SHA-256 oficial antes de instalar. Para Windows x64 el SHA-256 del ZIP es `da6458e8864af553807de1c46a7a8eac0880bd6b99ba56288e87e86a45af884f`; para Linux x64 el del tar.gz es `a65b5253807a68ac0cafa4414031fd740aeb55f54fb7e55f386acb52e6a840eb`. Revisar el origen e integridad antes de actualizar. Poner el ejecutable en PATH; comprobar `gitleaks version`, consultar `git config --local --get core.hooksPath` y, si no sustituye controles existentes, activar `git config --local core.hooksPath .githooks`. El hook analiza únicamente contenido preparado; debe configurarse en cada clon y no impide evasión deliberada. La prueba aislada es `bash .github/scripts/probar-gitleaks.sh /ruta/al/gitleaks`. CI analiza cambios de push y PR y verifica detección y redacción; no publica artefactos del escaneo ni despliega. H04 debe hacer obligatorio el check en la protección de rama; H02 debe incorporar las regresiones requeridas. No añadir excepciones generales: investigar y documentar fingerprint, causa, responsable y revisión antes de autorizar una excepción específica.

El escaneo de cambios no limpia ni analiza todo el historial. Antes de integrar, ejecutar un análisis histórico independiente y redactado, con salida de acceso restringido; tratar los hallazgos como sensibles. No poner credenciales en el código, fixtures ni CI. `VITE_API_BASE_URL` se conserva rastreado como configuración pública requerida por el build; nunca debe contener secretos. Los archivos `.env` privados se ignoran; `backend/.env.nube` deja de seguirse en esta rama pero permanece en disco. Un checkout o pull de este cambio **puede borrarlo en otros clones**: copiarlo previamente a almacenamiento privado, verificar dependencias y pasar los valores necesarios al `.env` correspondiente sin publicar. El `.gitignore` no protege archivos previamente versionados ni archivos añadidos por fuerza.

Se retiraron el workflow de despliegue y su script de esta rama. Eso solo surtirá efecto al integrarla; comprobar antes si el flujo está habilitado y si algún proceso depende de él. No eliminar claves de GitHub o del hosting sin inventario y autorización. El método manual y los respaldos se detallan en `diagnostico-s01-credenciales.md`; confirmar el layout efectivo y SSH antes de publicar. La CI no necesita secretos operativos. Los archivos `.env*`, copias y backups deben quedar fuera de paquetes y raíz pública; verificar el servidor y cualquier paquete manual antes de uso. La plantilla `.env.example` es pública y no sustituye el archivo privado del servidor.

## Evidencias y criterios de Notion

Estados: **local** significa comprobado únicamente en esta copia; **pendiente** requiere comprobación adicional o una operación expresamente excluida de la autorización. La lista incluye el criterio 26 situado después del encabezado de la sección 9 de la página.

| Nº | Criterio | Estado y evidencia |
|---|---|---|
| 1 | Ningún `.env` privado versionado en el código actual | Local: `backend/.env.nube` retirado del índice; frontend conserva archivos con URL pública. Inspeccionar todas las variantes y otros clones antes de aprobar. |
| 2 | `.env.example` sin secretos reales | Local: plantilla con APP_KEY, claves MySQL y token vacíos. |
| 3 | Variantes `.env.*` excluidas | Local: reglas raíz y backend; comprobar con `git check-ignore --no-index`. |
| 4 | Credenciales MySQL antiguas invalidadas | Pendiente: requiere rotación autorizada y confirmación del responsable. |
| 5 | Conexión MySQL con credenciales nuevas | Pendiente: no se han rotado credenciales de producción. |
| 6 | Token Factiliza nuevo funciona y anterior revocado | Pendiente: prueba y rotación autorizadas. |
| 7 | Todas las dependencias relevantes de APP_KEY identificadas | Parcial: inventario estático documentado; faltan datos persistentes, terceros y hosting. |
| 8 | Rotación APP_KEY conserva datos | Pendiente: ensayo de migración y recuperación, y autorización específica. |
| 9 | Desarrollo usa base independiente | Local: las regresiones finales usaron la base local configurada a petición del responsable; comprobar configuración de todos los clones y que no apunten a producción. |
| 10 | Producción conserva configuración privada | Pendiente: no se accedió al hosting. |
| 11 | APP_DEBUG desactivado en producción | Pendiente: valor efectivo de producción no verificado. |
| 12 | Despliegue controlado manualmente por SSH | Parcial: retirado el workflow en esta rama; falta comprobar hosting e integración. |
| 13 | Gitleaks local detecta y bloquea secreto de prueba | Local: detección, bloqueo de commit y redacción con fixture ficticio; instalar y comprobar el hook en cada clon. |
| 14 | GitHub Actions detecta secreto de prueba | Parcial: workflow y prueba sintética preparados; ejecución remota pendiente de publicación autorizada. |
| 15 | Escaneos no muestran credenciales completas | Local: `--redact=100` y prueba sintética. CI remota pendiente. |
| 16 | Código aprobado supera comprobaciones | Pendiente: escaneo final y checks obligatorios H04. |
| 17 | Referencias históricas afectadas identificadas | Parcial: commit de introducción y referencias locales documentadas; faltan referencias remotas y copias. |
| 18 | Limpieza con autorización específica | Pendiente; no se ha reescrito historia. |
| 19 | Referencias limpiadas verificadas | Pendiente de limpieza autorizada y posterior verificación. |
| 20 | Clones y hosting sincronizados correctamente | Pendiente de limpieza e intervención coordinada. |
| 21 | Versión estable identificada antes de despliegue | Pendiente de la ventana real; registrar HEAD y estado del servidor. |
| 22 | Recuperación de backups de alto riesgo comprobada | Pendiente: ensayo autorizado y evidencia del respaldo real. |
| 23 | Autenticación, caja, ventas e inventario satisfactorios | Parcial: suite Feature en base local configurada, 166 pruebas y 10 omitidas; las omitidas y Factiliza real siguen pendientes. |
| 24 | Sin pérdida de datos ni reactivación de secretos | Parcial: no se tocaron datos de operaciones ni credenciales; comprobar tras cada intervención futura. |
| 25 | Procedimientos y resultados documentados | Local: este archivo y diagnóstico; actualizar con resultados finales y acciones autorizadas. |
| 26 | Archivos sensibles no publicados mediante despliegues | Parcial: se eliminó el despliegue automático del cambio propuesto; falta comprobar paquetes y servidor reales. |

Rotación, limpieza del historial, merge y cambios en GitHub o hosting no se han realizado: requieren autorizaciones expresas y verificaciones indicadas en S01. Consultar el diagnóstico para planes independientes de MySQL, Factiliza, APP_KEY, recuperación y sincronización.

## Resultados locales del 12/12/2026

Frontend: `npm run build` completado. Gitleaks 8.28.0: bloqueo de commit ficticio, detección y redacción comprobados; escaneo de cambios preparados sin coincidencias. Backend: suite Feature con la base local configurada, 166 pruebas, 641 aserciones y 10 omitidas, sin fallos; se usó una APP_KEY ficticia para la ejecución y se dejó vacío el token Factiliza. Respaldo previo creado con mysqldump en la carpeta existente `docs/_backup/`; su restauración no se ensayó. Antes se ensayó con bases ficticias y se detectaron desajustes de esquema, pero a petición del responsable no se crearán más. El build no prueba funcionamiento remoto ni acceso a Factiliza.
