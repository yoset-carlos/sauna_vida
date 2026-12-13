# S02: scripts administrativos y despliegue manual

Se retiraron `frontend/public/fix.php`, `frontend/public/diagnostico.php` y `backend/public/limpiar_cache.php`, además de sus dos copias versionadas en `frontend/dist`. No ejecutar copias antiguas. El flujo automático anterior se retiró de esta rama; su activación y dependencias reales siguen sin comprobarse. La validación de archivos públicos se ejecuta antes y después de compilar y en GitHub Actions, sin acceso SSH.

## Diagnóstico y mantenimiento por SSH

En el servidor, tras identificar la ruta real y al operador autorizado, consultar `git status`, `git branch --show-current`, `git rev-parse HEAD`, `php -v`, `php -m`, `php --ini`, `composer check-platform-reqs`, `php artisan about`, `php artisan migrate:status` y `php artisan route:list`. Consultar los registros en `storage/logs` y redactar datos de clientes y secretos antes de compartirlos. Las órdenes anteriores son diagnósticas; `artisan` necesita configuración funcional.

Aplicar únicamente la limpieza correspondiente al cambio: `php artisan config:clear`, `route:clear` o `view:clear`; antes de `config:cache`, revisar llamadas a `env()` fuera de config; antes de `route:cache`, comprobar compatibilidad. `cache:clear` y `optimize:clear` pueden afectar datos compartidos y no se ejecutan indiscriminadamente. Mantener OPcache; comprobar su configuración en PHP web con el proveedor. La configuración CLI no demuestra el estado web y `opcache_reset` en CLI no reinicia necesariamente el proceso web.

## Copias residuales y recuperación

Antes de integrar o desplegar, confirmar que SSH y la estructura del hosting real coinciden con el procedimiento. Con autorización independiente, inventariar rutas y copias, revisar dependencias, preparar respaldo restringido fuera de la raíz pública y retirar exclusivamente los archivos identificados. Proteger `.env`, storage, imágenes y datos persistentes; no usar `git clean -fdx`. Aplicar las reglas versionadas y verificar que los scripts queden ausentes o bloqueados antes de comprobar HTTP; no ejecutarlos. Verificar SPA, API, autorización y servicios. Una publicación por superposición puede dejar archivos antiguos. Conservar commit estable y respaldo verificable; no restaurar una base antigua que pierda operaciones posteriores. La separación física del backend corresponde a H06.

## Criterios S02

1–3: scripts eliminados del árbol propuesto; 4: documentación histórica señalada para revisión; 5: sin reemplazos administrativos públicos. 6: reglas versionadas; 7–10: rutas, autorización y protección efectiva del servidor pendientes de validación HTTP en hosting. 11: guía SSH incluida; 12: OPcache web pendiente; 13: procedimiento selectivo documentado; 14: ejecución PHP web pendiente. 15–18: inventario, eliminación autorizada, bloqueo y preservación de datos en hosting pendientes. 19–21: validación recursiva local y build por comprobar; 22: workflow preparado, ejecución remota pendiente. 23–24: pruebas funcionales pendientes de ejecutar; 25: procedimiento documentado, restauración real pendiente; 26: registrar resultados y limitaciones antes de integrar.

Las restricciones Apache dependen de AllowOverride y módulos del servidor; no se ha verificado su configuración efectiva. S01 permanece en otra rama sin integrar. Coordinar H01, H02, H04, H06 y H07. No modificar producción ni integrar main sin autorización.


Resultados locales: compilación React/TypeScript satisfactoria; el validador rechazó cuatro archivos ficticios y aceptó la entrada autorizada. Comprobación de GitHub Actions, Apache, OPcache y regresiones funcionales pendientes.
