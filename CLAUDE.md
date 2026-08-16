# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> Idioma: responder siempre en español. El proyecto está íntegramente en español (modelos, columnas, endpoints, UI); mantener así el código y la documentación nuevos.

## Qué es esto

Sistema de punto de venta y caja para un centro de sauna y spa ("Sauna Vida Salud", Perú — moneda S/, medios de pago `efectivo` / `yape` / `mixto`). Dos aplicaciones independientes en un solo repositorio:

- `backend/` — API REST en Laravel 10 (PHP 8.1+, MySQL, tokens de Sanctum). No hay vistas Blade; `routes/web.php` no se usa.
- `frontend/` — SPA en React 18 + TypeScript + Vite + Tailwind. Solo dos rutas (`/login`, `/dashboard`); todo lo demás es una pestaña o un modal dentro de `DashboardPage`.

## Comandos

Backend (`cd backend`, PHP vía XAMPP):

```bash
php artisan serve            # http://localhost:8000 — el frontend apunta por defecto a :8000/api
php artisan migrate          # leer antes la advertencia "Desfase de esquema"
php artisan tinker
php artisan config:clear && php artisan route:clear
php vendor/bin/phpunit                                   # todas las pruebas
php vendor/bin/phpunit --filter test_the_application_returns  # una sola prueba
./vendor/bin/pint            # estilo de código (Laravel Pint)
php composer.phar install    # composer.phar está incluido en backend/composer.phar
```

Las pruebas son el esqueleto intacto de Laravel (`tests/Feature/ExampleTest.php`, `tests/Unit/ExampleTest.php`) — no existe una suite real.

Frontend (`cd frontend`):

```bash
npm run dev      # http://localhost:5173
npm run build    # tsc && vite build -> dist/
npm run preview
```

`npm run lint` está declarado pero no hay configuración de ESLint ni la dependencia — falla. Los errores de tipos se detectan con `npm run build` (`tsc`).

Con XAMPP el proyecto también responde en `http://localhost/saunavida/backend` — `backend/.htaccess` reescribe todo hacia `public/`.

## Arquitectura

### Flujo del dinero — `movimientos_caja` es la única fuente de verdad

`app/Services/CajaService.php` es el núcleo financiero. Toda acción que mueve dinero escribe una fila en `MovimientoCaja`, y los saldos se calculan **únicamente** desde esa tabla:

- `PagoController` (pagos de cuenta de una visita) y `VentaController` (venta directa de barra) crean cada uno su propio `MovimientoCaja` enlazado por `pago_id` / `venta_id`.
- Nunca volver a sumar desde `pagos` o `ventas` al calcular un saldo — eso duplica el conteo. Los comentarios en `CajaService` existen porque ese bug ya ocurrió.
- `medio_pago = 'mixto'` se reparte entre `monto_efectivo` + `monto_yape`; el saldo en efectivo = movimientos en efectivo + la parte en efectivo de los mixtos. Yape/digital nunca afecta el efectivo físico.
- `obtenerResumen()` rearma el feed de movimientos para la UI desde tres fuentes — movimientos manuales (`pago_id` y `venta_id` en null, `editable: true`), pagos y ventas (`editable: false`) — con ids prefijados `m_` / `p_` / `v_`.
- Al cerrar caja se guardan `monto_final` (teórico), `saldo_fisico` (contado) y `diferencia`.

Casi todos los endpoints de escritura exigen una caja abierta (`CajaService::getCajaActiva()`) y devuelven 4xx si no la hay; el frontend difumina el dashboard detrás de `AperturaCajaModal` cuando `abierta === false`.

### Cadena del dominio

`Cliente` → `Visita` (cuenta abierta, `estado: activo`) → `ConsumoVisita` (servicios/productos cargados a la visita) + `Alquiler` + `Llave` (llaves de casillero, relación muchos a muchos vía `llave_visita`) → `Pago` → `MovimientoCaja` → `Caja`.

- `Servicio` y `Producto` están unificados en la UI: los servicios pueden llevar `control_tiempo` + `duracion_minutos` (temporizadores de ducha/masaje que dependen de `consumos_visitas.inicio_tiempo` y de `POST /consumos/{id}/iniciar`); los productos pueden ser `es_alquiler` o `requiere_preparacion` (comanda de cocina → `ConsumoVisita.estado = pendiente` hasta `PATCH /consumos/{id}/entregar`).
- Los cargos de entrada se crean automáticamente en `POST /ingresos` con **precios hardcodeados** (adulto S/10, niño S/5) vía `Servicio::firstOrCreate`, ignorando el precio del catálogo; `is_invitado` los pone en cero.
- Las llaves y alquileres perdidos generan multas (`Multa Llave Perdida`).
- La consulta por DNI recurre a la API externa Factiliza (`FACTILIZA_TOKEN` / `FACTILIZA_URL` en `backend/.env`) cuando el cliente no existe localmente.

### Autenticación y roles

Tokens de acceso personal de Sanctum, sin expiración, sin modo stateful ni CSRF (`EnsureFrontendRequestsAreStateful` está comentado en `Kernel.php`). El login es por `username`, no por email — la tabla `users` eliminó `email` y añadió `username` + `rol`. Los roles son cadenas simples, solo `Administrador` y `Recepcionista` (validados en `UserController`); no hay middleware ni policies — la verificación de rol existe **solo** en la UI de React (`user.rol === 'Administrador'` habilita la pestaña Usuarios). Cualquier usuario autenticado puede llamar a cualquier endpoint.

`AdminUserSeeder` todavía inserta la columna `email` y por lo tanto está roto; crear usuarios con `POST /users`.

### Estructura del frontend

- `src/context/AuthContext.tsx` — token en `localStorage`, replica el usuario en `saunavida_cached_user` para que un fallo de red (a diferencia de un 401) mantenga la sesión utilizable sin conexión.
- `src/context/CajaContext.tsx` — estado global de caja; `refrescarEstado()` consulta en paralelo `/caja/estado`, `/caja/balance` y `/visitas/activas`, cachea cada respuesta y escribe el backup de emergencia. Los componentes lo invocan después de cualquier acción que mueva dinero.
- `src/api/axios.ts` — interceptor que añade el bearer token; un 401 borra el token y redirige por completo a `/login`.
- `src/modules/dashboard/` — un archivo por pestaña (`ClientesModulo`, `InventarioModulo`, `ReportesModulo`, `CajaModulo`, `UsuariosModulo`, `ConfiguracionModulo`) más unos 15 modales. Los archivos son grandes (300–1200 líneas) y autocontenidos: estado, peticiones y markup conviven. No hay capa de servicios compartida — los componentes llaman directamente a `api.get/post`. `@tanstack/react-query` figura como dependencia pero no se usa; los datos se refrescan con `useEffect` + `setInterval` (30 s) y recargas manuales.
- Reportes y tickets se generan en el cliente con `jspdf` + `jspdf-autotable` + `xlsx`; los gráficos con `recharts`.

### Modo sin conexión / contingencia

El local tiene internet inestable, así que esto es deliberado, no accidental:

- `src/utils/localCache.ts` — caché con marca de tiempo en `localStorage` (`saunavida_cache_*`) al que recurren los contextos ante un error de red.
- `src/utils/syncQueue.ts` — los pagos tomados sin conexión se encolan en `pending_payments`, ajustan de forma optimista el saldo cacheado, quitan la visita de la lista activa cacheada y luego se reenvían en orden a `POST /pagos` (se detiene en el primer fallo para preservar el orden).
- `public/emergencia.html` + `public/sw.js` — un service worker precachea una página de emergencia autónoma servida desde el dominio real (para que pueda leer el mismo `localStorage`) cuando la API está totalmente caída.
- `useOffline` / `OfflineBanner` muestran el estado de conectividad.

## Despliegue

`guia_despliegue_monolitico.md` (en español) es el documento autoritativo de despliegue. Producción es hosting compartido cPanel, monolítico: el contenido de `frontend/dist/` en `public_html/`, la carpeta `backend/` completa renombrada a `public_html/api/`, con dos `.htaccess` (el de la raíz ignora `/api` y reescribe a `index.html`; `api/.htaccess` reescribe hacia `public/index.php`).

Consecuencias que afectan al código:

- `RouteServiceProvider::boot()` quita condicionalmente el prefijo `api` cuando la URL base ya contiene `/api`. Cambiarlo rompe el ruteo en local o en producción — leer la sección 8 de la guía antes de tocarlo.
- No hay SSH en el hosting: la caché se limpia visitando `api/limpiar_cache.php` desde el navegador. `backend/public/limpiar_cache.php` y `frontend/public/{fix,diagnostico}.php` son scripts de reparación en producción, no herramientas de desarrollo.
- Los despliegues son subidas manuales de ZIP; la base de datos se migra con export/import de phpMyAdmin.
- Los orígenes CORS están hardcodeados en `config/cors.php` (`app.saunavidasalud.com`, `app.bazareducando.com`, localhost:5173/3000).

## Trampas del repositorio

- **Desfase de esquema**: `database/migrations/` no coincide con el esquema real. `visitas` se crea con `fecha_entrada` / `llave_id` y sin `usuario_id`, `monto_total` ni `monto_pagado`, pero el código escribe `fecha_ingreso`, `usuario_id` y `monto_total` (y `Visita::$fillable` declara `fecha_entrada`, que nadie usa). La base de datos de producción se armó a mano y se importó como SQL. **Verificar las columnas contra la base MySQL real antes de confiar en una migración o en el `$fillable` de un modelo**, y no ejecutar `migrate:fresh` sobre una base con datos.
- `frontend/node_modules/`, `frontend/dist/`, `backend/vendor.zip` y `backend/composer.phar` están versionados — no existe `.gitignore` en la raíz. Esperar diffs enormes; no incluir archivos generados en los commits.
- `frontend/.env` y `frontend/.env.production` están versionados. `backend/.env` no lo está, pero en local contiene un token real de Factiliza.
- `routes/api.php` termina con una ruta `GET /fix-caja` sin autenticación que borra filas de `movimientos_caja` — un parche puntual de producción que sigue activo.
- `backend/.env.nube` es una configuración alternativa para la nube que convive con `.env`.
