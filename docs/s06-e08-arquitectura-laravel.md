# S06 F07 — Arquitectura de arranque de Laravel 13

Revisión local en la rama `migracion_laravel`, con Laravel 13.46.0 y PHP 8.5.12. Los criterios D04 corresponden a la [especificación de S06](https://app.notion.com/p/43536035b0e2819787bac0cfb59a95ba).

## Cambios

| Responsabilidad | Ubicación |
| --- | --- |
| Registro de las rutas, prefijo fijo `api` y orden de middleware | `backend/bootstrap/app.php` |
| Proveedores propios, incluida la autorización de S05 | `backend/bootstrap/providers.php` |
| Límite de 60 peticiones por minuto, por usuario autenticado o IP | `backend/app/Providers/AppServiceProvider.php` |
| Errores JSON incluso sin cabecera `Accept`, mensajes genéricos para errores 5xx en producción y exclusión de contraseñas de la sesión | `backend/bootstrap/app.php` |
| Descubrimiento de comandos y limpieza de sesiones cada hora con bloqueo de solapamiento | Configuración de arranque y `backend/routes/console.php` |
| Entrada HTTP y de consola | `backend/public/index.php` y `backend/artisan` |

Después de verificar el traslado se retiraron los kernels propios, el manejador de excepciones y los proveedores de eventos y rutas anteriores. El middleware de sesión y CSRF y las políticas siguen usando las clases del proyecto. Los controladores, acciones, servicios y modelos de negocio conservan sus responsabilidades.

## Evidencia de los criterios D04

| Criterio | Verificación |
| --- | --- |
| CA01 y CA02 | Las 97 rutas coinciden antes y después en métodos, URI, nombre, acción y middleware efectivo. También coinciden los grupos, los alias, el middleware global y su prioridad. Una caché temporal de rutas cargó las mismas 97 entradas y se limpió al terminar. |
| CA03 | El punto de entrada HTTP devuelve 401 JSON ante una solicitud sin sesión y sin cabecera `Accept`. Las pruebas de producción verifican que el 500 oculta detalles y que el 422 de negocio conserva su mensaje. |
| CA04 | El limitador registrado devuelve 60 solicitudes por minuto y selecciona la clave por el usuario autenticado o por la IP. |
| CA05 | `artisan list` registra `caja:diagnosticar`, `sesiones:limpiar` e `inspire`. `schedule:list` muestra una única tarea de limpieza cada hora. |
| CA06 | Los archivos anteriores se retiraron tras la comparación de rutas, middleware, comandos y errores. La búsqueda en el backend versionado no encontró referencias a las clases retiradas. |
| CA07 | La suite en `saunavida` validó caja, visitas, pagos, inventario, ventas y reportes. |
| CA08 | Pasaron las pruebas de sesiones, CSRF, permisos y los controles estáticos de archivos públicos, almacenamiento de sesión y correspondencia de los 95 permisos. La comprobación integral en navegador HTTPS corresponde a F09. |
| CA09 | Se mantuvo la separación de responsabilidades (MC01–MC07), las transacciones existentes (MC08) y la regresión previa y posterior (MC09). La retirada de código quedó respaldada por la comparación (MC10), las pruebas de negocio (MC11) y este informe (MC12). |
| CA10 | PHPUnit 12.5.48 ejecutó Unit y Feature en la base local existente `saunavida`: **199 pruebas aprobadas y 1095 aserciones**, sin fallos ni omitidas. |

Para la transición futura por SSH, limpiar la caché de configuración y rutas con la versión anterior activa antes de cambiar de versión. El nuevo arranque usa `bootstrap/providers.php`. El procedimiento se recoge en la [guía de despliegue](../guia_despliegue_monolitico.md#8-solución-de-problemas-comunes).
