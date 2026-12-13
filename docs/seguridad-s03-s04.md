# S03 y S04 — sesiones SPA y continuidad

Implementación local del 13/12/2026. Rama `security/s03-s04-authentication`, base `7661a244`. Requisitos: [S03](https://app.notion.com/p/43436035b0e2815c8916c58e933b0b3b) y [S04](https://app.notion.com/p/43436035b0e2817d8f5ce8b763855bef). La implementación no constituye autorización para integrar main ni intervenir en producción.

## Funcionamiento

La SPA usa sesiones nativas MySQL, cookies HttpOnly y CSRF de Laravel/Sanctum. El guard `web` es obligatorio en las rutas SPA: evita la alternativa Bearer del guard Sanctum. La inicialización CSRF se publica en `/api/csrf-cookie`, dentro del mismo enrutamiento API que el login, y utiliza el controlador nativo de Sanctum. El middleware nativo de sesión y CSRF se aplica también al login; no depende de que el navegador declare un Origin particular. El endpoint no devuelve credenciales de autenticación al JavaScript.

Cada trabajador tiene una autorización única en `user_session_controls`. Se guarda un hash SHA-256 de la referencia de sesión, inicio, vencimiento absoluto y revocación. `sessions` conserva el payload nativo **cifrado por Laravel**; `auth_session_events` guarda actor, usuario, evento, motivo y fecha. No se guardan referencias reutilizables en auditoría. Se adoptaron los nombres del modelo aprobado de Notion; no se eliminan usuarios físicamente ni se altera el historial financiero.

Login y renovación vuelven a comprobar estado y credenciales bajo bloqueo de la fila de usuario. Las modificaciones administrativas usan la misma serialización. Login válido sustituye la autorización anterior; login fallido no la cambia. Cambiar solo el nombre mantiene la sesión; cambiar username, contraseña, rol o permisos, dar de baja o cerrar remotamente la revoca. Una reactivación no recupera la autorización anterior. Las solicitudes ya iniciadas no se cancelan financieramente por revocar una sesión: sus controles de integridad siguen siendo los del negocio.

La duración absoluta es configurable, inicialmente 720 minutos; el aviso es 10 minutos. Se validan enteros positivos y aviso menor que duración. La actividad no mueve `expires_at` y no existe bloqueo adicional por inactividad ni remember me. `SESSION_LIFETIME` no puede reducirse por debajo del límite absoluto configurado. Renovar requiere contraseña y una autorización aún vigente; después del vencimiento se inicia una sesión nueva con la misma identidad verificada.

El aviso anticipado es no bloqueante. Ante vencimiento o fallo de comunicación se bloquean las operaciones mediante el cliente de API y un diálogo nativo sobre los modales antiguos. El borrador permanece solo en memoria y solo para el mismo trabajador. Cambiar trabajador o descartar expresamente el formulario desmonta contextos y cancela consultas; las respuestas anteriores se descartan por generación. Las pestañas notifican cambios sin transmitir credenciales. Los avisos antiguos se ignoran si preceden una nueva acción local. Las consultas normales no vuelven a emitir cookies de sesión o CSRF, evitando que una respuesta antigua sobrescriba un login posterior.

## Operaciones y datos locales

No se muestran cobros exitosos sin respuesta del backend. Los pagos nuevos usan UUID y reutilizan el mismo importe y medio fijados al iniciar esa operación; se aprovecha la idempotencia existente del servidor. Ante pérdida de respuesta se exige consultar `/api/sesion/operacion?uuid=...` antes de un reintento explícito; no hay reenvío automático. Un pago ya confirmado no se vuelve a cobrar si falla la finalización de la visita. Las garantías y carreras generales de pagos y ventas siguen bajo L06/L07; S03/S04 no cambian importes, movimientos, stock ni reglas de caja.

Se retira el fallback de identidad y la escritura de cachés financieros en almacenamiento persistente. La caché operativa utiliza TanStack Query existente exclusivamente en memoria; se conservan solamente preferencias con prefijo `saunavida_pref_` y la versión de novedades. Se retira el registro del Service Worker; su archivo de transición elimina únicamente cachés `saunavida-emergencia-*` y se desregistra. La página antigua de emergencia ya no lee datos del negocio.

**Excepción transitoria controlada:** la cola `pending_payments` y los respaldos antiguos se conservan si quedan cobros por conciliar. La SPA bloquea nuevas mutaciones hasta revisar cada uno. Un Administrador consulta los pagos registrados de esa visita y confirma expresamente la conciliación antes de retirar el pendiente local. No se registra ni se reenvía dinero desde ese control. Si no hay coincidencias, la cola es ilegible o el resultado es incierto, se conserva y se consulta al responsable. No se borra toda la cola ni `localStorage` indiscriminadamente. Al quedar vacía se retiran las cachés y respaldo antiguos. Debe inventariarse cada navegador/equipo real antes de activar la retirada definitiva; los contextos ficticios de Playwright no prueban la conciliación de todos los equipos.

## Configuración privada

Local y producción tienen archivos privados independientes. El código de aplicación lee `config()`; `env()` de las nuevas variables queda en archivos de configuración. Ejemplo local, sin secretos:

```dotenv
SESSION_DRIVER=database
SESSION_LIFETIME=720
SESSION_COOKIE=saunavida_local_session
SESSION_SECURE_COOKIE=false
AUTH_SESSION_DURATION=720
AUTH_SESSION_WARNING=10
```

En producción usar HTTPS, cookie `__Host-saunavida_session`, Secure, HttpOnly, SameSite=Lax, Path=/ y sin atributo Domain. El código impone alcance host-only y rechaza la configuración web de producción con driver distinto de database o cookie insegura. La CLI sigue disponible para corregir cachés/configuración. Verificar cabeceras reales del proveedor, no asumir que los archivos del repositorio representan al servidor.

CORS_ALLOWED_ORIGINS permite una lista exacta independiente por entorno. Los valores por defecto conservan los dos dominios de producción existentes y el patrón localhost solo fuera de producción. Verificar los consumidores reales de los dominios adicionales con S11 antes de activarlos o retirarlos. No se amplían orígenes por esta implementación.

**Nueva dependencia de APP_KEY:** los payloads de sesiones están cifrados. La rotación debe coordinar invalidación de sesiones y configuración; no generar claves a ciegas ni restaurar una clave comprometida. No se ha cambiado APP_KEY ni ninguna credencial operativa.

## XSS, CSP y archivos públicos

Las plantillas de impresión recibían nombres de clientes y catálogo dentro de `document.write`. Se sanitizan con DOMPurify 3.3.1, la misma versión ya instalada por jsPDF, ahora declarada directamente y fijada en el lock. Se elimina JavaScript de las plantillas y la impresión se dispara desde código de confianza. Se permite solamente el HTML necesario para el ticket. React mantiene el escape normal de texto.

La CSP se entrega en **Report-Only** en Laravel y en la configuración Apache del frontend; permite fuentes Google, CSS necesario, imágenes data/blob y conexiones del mismo origen. No se activa una política estricta sin revisar las violaciones del hosting, impresión, reportes y recursos legítimos. La prueba HTTPS comprueba el ticket, no certifica una impresora física ni todos los recursos del proveedor.

Se incorporan las defensas compatibles de S02: retiro de scripts públicos y sus copias PHP versionadas, validación recursiva antes/después de compilar y eliminación del workflow de despliegue automático. La publicación sigue siendo SSH manual. S01/S02 originales permanecen en sus ramas; coordinar integración para resolver cambios compartidos de `.htaccess`, plantillas y documentación.

## Pruebas y controles

El responsable autorizó usar **la base local existente**, sin crear otra. El runner verifica host loopback y obtiene la conexión privada sin mostrar valores. Se conserva respaldo previo en la carpeta existente `docs/_backup`. Las pruebas de negocio mantienen fixtures QA y su limpieza; los escenarios que necesitan caja cerrada utilizan una transacción con rollback verificado, visible solo en su conexión; no se usa RefreshDatabase ni migrate:fresh. El nuevo guard de pruebas requiere `SAUNAVIDA_PRUEBAS_LOCALES_AUTORIZADAS=true` para una base local distinta del MySQL efímero de CI. No ejecutar fixtures contra producción.

La suite cubre autenticación, roles, caja, clientes, pagos/ventas, compras/costos e inventario. Las pruebas de concurrencia usan procesos y conexiones MySQL independientes, reteniendo un bloqueo hasta que ambos procesos están listos. Las de navegador usan HTTPS local con certificado temporal, sesiones database y CSRF activo; cubren cookie Secure/HttpOnly, rechazo CSRF, sesión única, reautenticación y borrador de cobro, renovación, red, pestañas, cierre pendiente, cola antigua y sanitización de tickets. Algunos datos de pantalla y fechas de aviso se simulan expresamente para no crear movimientos reales desde las pruebas de interfaz.

Controles: `node scripts/validate-session-storage.mjs`, `node scripts/probar-almacenamiento.mjs`, `node scripts/validate-public-files.mjs` y `node scripts/probar-archivos-publicos.mjs`. Las excepciones de persistencia son preferencias, versión y la reescritura de la cola **existente** después de conciliación; no permiten guardar pagos nuevos. El análisis estático es una segunda barrera, no una prueba exhaustiva de ausencia de XSS.

El workflow `seguridad-sesiones.yml` usa MySQL efímero con datos ficticios, esquema versionado más migraciones idempotentes específicas, PHPUnit, TypeScript/Vite y Playwright HTTPS. No usa SSH, secretos operativos ni despliega. H04 debe hacer obligatorios los checks; crear YAML no configura protección de rama. La ejecución remota requiere publicación autorizada y no se ha efectuado. ESLint está declarado en el proyecto pero falta su configuración/dependencia; no se presenta como ejecutado.

## Activación manual y recuperación

1. Confirmar versión Laravel/PHP, ramas integradas, pruebas y esquema real; coordinar S06 sin actualizar Laravel dentro de S03/S04.
2. Inventariar consumidores Bearer, equipos y colas. Conciliar pagos inciertos; no revocar integraciones no identificadas ni borrar tablas legadas.
3. Verificar respaldo protegido, restauración y ventana. Registrar HEAD, estado de Git, permisos, PHP CLI/web, HTTPS y raíz pública. S03/S04 son cambios de alto riesgo.
4. Con autorización independiente y fuera de atención, publicar backend/frontend coordinadamente mediante SSH y `git pull --ff-only` sobre árbol revisado. Preparar `.env` privado y aplicar únicamente la nueva migración de sesiones; revisar tablas existentes antes de confiar en la historia de migraciones.
5. Limpiar/configurar solo las cachés afectadas. Revisar `env()` fuera de config antes de `config:cache`; no ejecutar limpiezas generales sistemáticamente ni reiniciar OPcache desde un endpoint.
6. Invalidar tokens SPA legados después del inventario y exigir nuevo login; conservar `personal_access_tokens` inicialmente. Probar cookies, CSRF, rutas, sesión única y funciones de negocio. No volver a habilitar Bearer como recuperación de la SPA.
7. Verificar `php artisan schedule:run` en cron cPanel y `php artisan sesiones:limpiar`. El comando retira sesiones nativas caducadas, revoca controles vencidos bajo bloqueo y audita el vencimiento. La autorización se comprueba aunque nunca se ejecute cron. Se conserva la auditoría; acordar su retención antes de habilitar cualquier purga de eventos.
8. Si falla la activación, mantener mantenimiento y corregir hacia adelante o recuperar código compatible con el esquema. No reactivar credenciales revocadas ni restaurar una base antigua sobre operaciones posteriores. Git no recupera `.env`, bases ni archivos persistentes. Las tablas de seguridad y auditoría no se borran automáticamente en `down()`.

## Límites pendientes

Sin merge, push ni cambios de hosting. Falta la ejecución real de CI, verificación del servidor/cron, inventario de integraciones y equipos, conciliación real de pendientes, restauración del respaldo y validación de CSP/impresora en el entorno operativo. Las diez condiciones inicialmente omitidas se completaron mediante transacciones con rollback verificado en la misma base; el turno original queda intacto. Estos puntos se reflejan sin marcar en la matriz de criterios y en Notion.

## Reglas implementadas

| S03 | Evidencia |
| --- | --- |
| RN01 sesión única | Clave primaria por usuario, bloqueo MySQL y prueba concurrente con procesos independientes |
| RN02 12 horas | Configuración validada y rechazo absoluto del servidor |
| RN03 caja compartida | Logout y cambio de trabajador conservan caja y visitas; pruebas API y navegador |
| RN04 borrador | Modal prioritario, identidad original y reautenticación con contraseña; prueba de cobro |
| RN05 online | Sin identidad offline, nuevas colas ni reenvíos automáticos; conciliación heredada explícita |
| RN06 sin bloqueo inactivo | Solo vencimiento absoluto; la actividad no renueva el plazo |
| RN07 revocaciones | Observer, middleware y cierre remoto con autorización administrativa |
| RN08 aviso/renovación | Aviso no bloqueante y renovación mediante contraseña probados |

| S04 | Evidencia |
| --- | --- |
| RN01 cookies | Guard web y CSRF nativos de Laravel/Sanctum; sin alternativa Bearer |
| RN02 MySQL | Tres tablas idempotentes, payload cifrado y autorización independiente |
| RN03 mismo dominio | Proxy HTTPS local probado; atributos seguros y configuración privada por entorno |
| RN04 capas de protección | CSRF real, DOMPurify y CSP Report-Only |
| RN05 React | AuthContext, Axios y TanStack Query existente en memoria, sin persister |
| RN06 control/auditoría | SesionSeguraService, VerificarSesionActiva y auth_session_events |
| RN07 migración | Conciliación individual y activación/recuperación manual preparadas; producción pendiente |
| RN08 prevención | PHPUnit, Playwright, verificadores estáticos y CI preparado; ejecución remota pendiente |

## Archivos y justificación

| Grupo | Archivos principales | Motivo |
| --- | --- | --- |
| Autenticación | AuthController, routes/api.php, Kernel, IniciarSesionSpa, VerifyCsrfToken, VerificarSesionActiva | Cookies/CSRF nativos y autorización vigente en cada petición |
| Integridad de sesión | SesionSeguraService, ObservadorUsuario, UserController, AppServiceProvider | Serializar cambios e impedir reactivaciones accidentales |
| Persistencia y mantenimiento | Migración crear_control_sesiones, config/session.php, config/sesiones.php, config/cors.php, LimpiarSesiones, Console/Kernel | Sesiones cifradas en MySQL, entorno independiente y limpieza |
| Identidad de navegador | AuthContext, axios, main, consultas, localCache, Modal | Caché en memoria, respuestas antiguas, pestañas y borrador protegido |
| Pagos inciertos y legado | CobroModal, syncQueue, ConciliacionPendientes, CajaContext, OfflineBanner, emergencia.html, sw.js | No inventar éxito ni reenviar dinero; preservar pendientes hasta conciliarlos |
| XSS | impresionSegura, TicketPago, ComandaTicket, ActaCierreModal, ReportesModulo, index.html | Sanitizar HTML interpolado y preparar CSP |
| Administración | UsuariosModulo, LoginPage | Cierre remoto y mensajes de autenticación precisos |
| Privacidad | PagoController | Retirar el log de todo el cuerpo de pagos; sin cambiar cálculos |
| Prevención | .gitignore, .gitleaks.toml, .githooks, workflows y scripts/validate-* | Evitar secretos, scripts públicos y almacenamiento inseguro |
| Pruebas | SesionSeguraTest, ConcurrenciaSesionTest, ContinuidadSesionTest, helpers existentes y e2e/05-sesiones | Validar seguridad y adaptar pruebas a cookies sin omitir middleware |

Se retira del seguimiento `backend/.env.nube` conservando su archivo privado local. La invalidación de sus credenciales y limpieza histórica siguen bajo S01; no se considera una rotación. Se retiran los PHP públicos heredados y el despliegue automático de S02. No se incorporan node_modules, vendor ni compilaciones generadas.

## Resultado local final

- PHPUnit: **179/179 pruebas aprobadas, 740 aserciones, sin omisiones**. Las diez condiciones de caja cerrada se preparan solo en la conexión de prueba con transacción InnoDB, rollback final y comprobación del estado original. No se cierra permanentemente el turno existente.
- Playwright Chromium con HTTPS local y CSRF activo: **11/11 aprobados**.
- Compilación TypeScript/Vite y validación de archivos públicos: aprobadas.
- Cuatro casos ficticios de almacenamiento y cuatro de archivos públicos: aprobados.
- Pint en los archivos PHP afectados: aprobado.
- Gitleaks sobre el diff preparado, sin hallazgos y con redacción habilitada; bloqueo del hook y redacción verificados con un secreto ficticio.
- Matriz: [27 criterios S03 y 40 S04](pruebas/s03-s04-criterios.md). Los checks certifican exclusivamente lo ejecutado localmente.
- Rendimiento: diez consultas calentadas por alternativa; mediana previa 62,77 ms y nueva 59,41 ms; máximos 79,22 y 89,18 ms. Muestra local pequeña con proxy TLS, sin conclusión sobre producción.

La base usada fue la local existente, sin crear una adicional. No se contactó Factiliza durante las pruebas ni se simuló una respuesta como integración real aprobada. Los casos de pantalla/tiempo acelerado y ticket usan datos ficticios de navegador; los controles backend, cookies, CSRF y concurrencia usan el servidor real. No se ejecutó íntegra la suite financiera histórica de Playwright; su regresión se cubrió con PHPUnit.

Advertencias de build preexistentes: datos Browserslist antiguos y chunk principal mayor de 500 kB. No se actualizan dependencias ni se rediseña la aplicación dentro de S03/S04 para silenciarlas.

## Repetir las comprobaciones

Con `.env` privado apuntando exclusivamente a la base local existente y con el respaldo ya verificado por el responsable, desde PowerShell:

```powershell
cd backend
$env:SAUNAVIDA_PRUEBAS_LOCALES_AUTORIZADAS='true'
$env:SESSION_DRIVER='database'
php vendor/bin/phpunit --testsuite Feature --display-skipped
cd ..
node scripts/probar-almacenamiento.mjs
node scripts/probar-archivos-publicos.mjs
npm run build --prefix frontend
```

Las pruebas no usan RefreshDatabase. No ejecutar migraciones históricas indiscriminadamente: el esquema real difiere. El guard de pruebas impide una conexión remota salvo la base específica del servicio CI. Las fixtures `preparar-e2e.php` crean únicamente usuarios QA y no deben utilizarse en producción.

La receta reproducible de HTTPS y Playwright está versionada en `.github/workflows/seguridad-sesiones.yml`: certificado temporal local, backend en 8013, servidor de pruebas `scripts/servidor-pruebas-https.mjs` en 8443, build en `.runtime/s03-web` y `E2E_BASE_URL=https://localhost:8443 npx playwright test e2e/05-sesiones.spec.ts`. En local se omite la creación de MySQL de CI y se usa el `.env` privado existente. No ejecutar el bloque de esquema ficticio de CI contra la base local.

## Gitleaks local

Usar Gitleaks 8.28.0 y verificar el SHA-256 del archivo descargado contra el manifiesto oficial de esa versión, antes de añadirlo al PATH. El workflow fija la versión y el checksum del binario Linux. No se requiere servicio externo ni GitHub Secrets.

```powershell
git config --local core.hooksPath .githooks
gitleaks git --staged --redact=100 --no-banner --log-level error
```

Desde Git Bash, `bash .github/scripts/probar-gitleaks.sh /ruta/a/gitleaks` comprueba detección, bloqueo del commit y redacción con un secreto ficticio. La configuración usa las reglas por defecto, sin exclusiones globales. Los hallazgos reales se gestionan sin mostrarlos ni incorporarlos a la documentación.
