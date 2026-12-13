> **S02:** Las referencias históricas a scripts PHP públicos están obsoletas. No los ejecutes; consulta [la guía S02](docs/seguridad-s02.md) y utiliza SSH y Artisan según corresponda.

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
php vendor/bin/phpunit --testsuite Feature   # la suite de integración (129 pruebas)
php vendor/bin/phpunit --filter CajaTest     # un solo archivo
php artisan caja:diagnosticar                # arqueo y movimientos sin enlazar; no modifica nada
./vendor/bin/pint            # estilo de código (Laravel Pint)
php composer.phar install    # composer.phar está incluido en backend/composer.phar
```

**Las pruebas corren contra la base real `saunavida`, no contra una copia**, y por eso
**no usan `RefreshDatabase`**: borraría 1607 clientes y 1392 visitas de verdad. Todo lo
que crean lleva el prefijo `QA-TEST` y se limpia en `tearDown` (`tests/SaunaVidaTestCase.php`).
Haz un respaldo antes de la primera ejecución; hay uno en `docs/_backup/`.

Las 8 pruebas que salen **omitidas** necesitan que **no** haya una caja abierta (cierre de
caja, anulación de compra sin turno). Se ejecutan solas cuando la caja está cerrada.

Frontend, pruebas E2E con Playwright (21 pruebas):

```bash
cd frontend
npm run test:e2e         # si Vite no está en 5173: E2E_BASE_URL=http://localhost:5177 npm run test:e2e
npm run e2e:limpiar      # borra lo que dejan (prefijo QA-E2E)
./node_modules/.bin/tsc --noEmit
```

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

### Flujo de las existencias — `movimientos_inventario` es el kardex

`app/Services/InventarioCostoService.php` es al stock lo que `CajaService` es al dinero: **la única vía** para mover existencias. Ningún controlador debe llamar a `increment`/`decrement` sobre `inventario` por su cuenta.

- Cada entrada y cada salida escribe una fila en `MovimientoInventario`, con `cantidad` **con signo** (+ entrada, − salida), el costo vigente y el `stock_resultante`.
- `productos.costo_unitario` es el **costo promedio ponderado**, y solo lo mueven las entradas: `nuevoCosto = (stock*costoActual + unidades*costoEntrada) / (stock + unidades)`. Una venta consume al costo vigente pero nunca lo recalcula.
- `costo_unitario` es **NULL** mientras el producto no se haya costeado. Eso es distinto de cero: la UI escribe "sin costo" en vez de inventar un margen igual al precio. `GET /inventario/costos-pendientes` lista los que faltan.
- Toda salida **congela** el costo en su línea (`venta_detalles.costo_unitario`, `consumos_visitas.costo_unitario`), igual que ya se congelaba el precio. El reporte lee ese valor congelado, nunca el vigente: si no, la utilidad de un período cerrado cambiaría al subir el proveedor.
- Una devolución repone al costo con el que salió (`revertirSalida`), no al vigente.
- `CompraController` es el único punto que conoce el precio pagado, y por eso el único que puede mover el costo. `POST /inventario/{id}/stock` quedó solo para ajustes y mermas: exige `motivo` y no toca el promedio.
- **`movimientos_caja.compra_id` evita el doble conteo**: una compra pagada de caja sale del efectivo pero no es gasto del período (el dinero se volvió inventario). `GananciaController` excluye esos egresos de los gastos operativos; si se cuentan, el costo se resta dos veces.
- `AlquilerController::reportarPerdida()` **no** registra merma a propósito: los alquileres se cargan por `ConsumoController::store()`, que ya descontó y costeó esas unidades.

### Roles en el servidor

`app/Http/Middleware/VerificarRol.php` (alias `rol`) es el **único** control de rol real del backend; el resto de la API sigue abierta a cualquier usuario autenticado. Protege `/compras`, `/proveedores`, `/inventario/costos-pendientes` y `/reportes/ganancias` con `rol:Administrador`. Acepta `Admin` como alias de `Administrador`, porque las bases armadas a mano usan ese valor.

### Cadena del dominio

`Cliente` → `Visita` (cuenta abierta, `estado: activo`) → `ConsumoVisita` (servicios/productos cargados a la visita) + `Alquiler` + `Llave` (llaves de casillero, relación muchos a muchos vía `llave_visita`) → `Pago` → `MovimientoCaja` → `Caja`.

- `Servicio` y `Producto` están unificados en la UI: los servicios pueden llevar `control_tiempo` + `duracion_minutos` (temporizadores de ducha/masaje que dependen de `consumos_visitas.inicio_tiempo` y de `POST /consumos/{id}/iniciar`); los productos pueden ser `es_alquiler` o `requiere_preparacion` (comanda de cocina → `ConsumoVisita.estado = pendiente` hasta `PATCH /consumos/{id}/entregar`).
- Los cargos de entrada se crean automáticamente en `POST /ingresos` con **precios hardcodeados** (adulto S/10, niño S/5) vía `Servicio::firstOrCreate`, ignorando el precio del catálogo; `is_invitado` los pone en cero.
- Las llaves y alquileres perdidos generan multas (`Multa Llave Perdida`).
- La consulta por DNI recurre a la API externa Factiliza (`FACTILIZA_TOKEN` / `FACTILIZA_URL` en `backend/.env`) cuando el cliente no existe localmente.

### Autenticación y roles

Tokens de acceso personal de Sanctum, sin expiración, sin modo stateful ni CSRF (`EnsureFrontendRequestsAreStateful` está comentado en `Kernel.php`). El login es por `username`, no por email — la tabla `users` eliminó `email` y añadió `username` + `rol`. Los roles son cadenas simples, solo `Administrador` y `Recepcionista` (validados en `UserController`); no hay middleware ni policies — la verificación de rol existe **solo** en la UI de React (`user.rol === 'Administrador'` habilita la pestaña Usuarios). Cualquier usuario autenticado puede llamar a cualquier endpoint.

El login lleva un freno a la fuerza bruta que cuenta **solo los intentos fallidos**, por usuario + IP (`AuthController::login` con `RateLimiter`). Un `throttle` de ruta contaría también los accesos correctos, y en producción todas las terminales del local salen por la misma IP.

Para el arranque en frío hay `AdminUserSeeder` (`php artisan db:seed --class=AdminUserSeeder`), que sí funciona — la nota anterior de este archivo decía que estaba roto por insertar `email` y **no era cierto**.

### Estructura del frontend

- `src/context/AuthContext.tsx` — token en `localStorage`, replica el usuario en `saunavida_cached_user` para que un fallo de red (a diferencia de un 401) mantenga la sesión utilizable sin conexión.
- `src/context/CajaContext.tsx` — estado global de caja; `refrescarEstado()` consulta en paralelo `/caja/estado`, `/caja/balance` y `/visitas/activas`, cachea cada respuesta y escribe el backup de emergencia. Los componentes lo invocan después de cualquier acción que mueva dinero.
- `src/api/axios.ts` — interceptor que añade el bearer token; un 401 borra el token y redirige por completo a `/login`.
- `src/modules/dashboard/` — un archivo por pestaña (`ClientesModulo`, `InventarioModulo`, `ReportesModulo`, `CajaModulo`, `UsuariosModulo`, `ConfiguracionModulo`) más unos 15 modales. Los archivos son grandes (300–1200 líneas) y autocontenidos: estado, peticiones y markup conviven. No hay capa de servicios compartida — los componentes llaman directamente a `api.get/post`. `@tanstack/react-query` figura como dependencia pero no se usa; los datos se refrescan con `useEffect` + `setInterval` (30 s) y recargas manuales.
- Reportes y tickets se generan en el cliente con `jspdf` + `jspdf-autotable`; los gráficos con `recharts`. (`xlsx` figura como dependencia pero no se importa en ningún archivo.)
- Las carpetas `inventario/`, `ingreso/`, `compras/`, `reportes/` y `ayuda/` sí están divididas en componentes chicos y usan el estilo nuevo — español (`onCerrar`/`onExito`, `interface Props`) y comentarios que explican el porqué. El modelo a copiar es `inventario/AjusteStockModal.tsx`. Los archivos sueltos de `dashboard/` conservan las firmas antiguas (`onClose`/`onSuccess`), pero su capa visual ya está migrada.

### Sistema de color — `src/ui/` es la única fuente

Tema **claro** fijo: fondo `emerald-50`, superficies blancas, texto `emerald-950`. No hay modo oscuro; cualquier panel oscuro es un residuo y se corrige.

- `src/ui/tokens.ts` define el **código de color por acción**, y es de donde sale todo el color: `crear` (emerald) · `editar` (amber) · `stock` (sky) · `historial` (violet) · `eliminar` (rose) · `neutro`. El color comunica la intención, no decora: un botón ámbar edita en cualquier pantalla. `tonoDeTipo()` mapea el tipo de ítem del catálogo (producto → ámbar, alquiler → azul, servicio → violeta) y debe usarse en las tres pantallas que listan ítems (catálogo, modal de consumos, venta de barra).
- El verde es la identidad del sistema: menú, títulos y pestañas van en emerald. El color de acción vive en los controles, y las cuatro tarjetas del panel llevan cada una el color de lo que miden (aforo azul, ingresos verde, caja violeta, llaves ámbar). Se probó dar un color propio a cada módulo (Clientes azul, Inventario ámbar…) y **se descartó**: no convenció visualmente. No reintroducirlo sin pedirlo.
- Nunca construir clases de color en tiempo de ejecución (`texto.replace('text-','bg-')`): Tailwind solo ve literales y la clase no llega al CSS. Para eso está el token `punto`.
- No escribir clases de color a mano en los módulos: pedir un `tono` a `Boton`, `BotonIcono`, `Insignia`, `Tarjeta`, `Tabs` o `Campo` (todos en `src/ui/`, reexportados por `src/ui/index.ts`).
- Los botones de acción muestran su color **en reposo**, no solo al hover. La tabla de inventario tenía los cinco botones en `text-gray-400` y la fila entera se leía gris.
- **Todos los modales usan `src/ui/Modal.tsx`** (portal + backdrop `emerald-950/40` + panel blanco). Antes había 39 overlays copiados a mano con cuatro fondos distintos y z-index inventados; el modal de consumos llegó a tener backdrop verde con panel azul-noche. `Modal` además cierra con Escape y bloquea el scroll del fondo.
- El apilamiento usa la escala con nombre de `tailwind.config.js` (`z-panel` 100 · `z-modal` 200 · `z-modalAlto` 300 · `z-alerta` 400). No inventar valores: `modalAlto` es para un modal abierto desde otro.
- Paleta cerrada: emerald, gray (solo texto tenue y bordes), rose, sky, amber, violet. `cyan`, `teal`, `stone`, `indigo`, `slate`, `red`, `orange` y la paleta muerta `sauna` fueron retirados a propósito — no reintroducirlos.
- `tailwindcss-animate` **no está instalado**: `animate-in`, `fade-in` y `zoom-in-95` no hacen nada. Las animaciones reales son `animate-fade-in`, `animate-slide-up` y `animate-zoom-in`.
- Excepción deliberada: `TicketPago.tsx` y `ComandaTicket.tsx` imprimen en térmica y se quedan en blanco y negro de alto contraste.
- `src/version.ts` es la única fuente de la versión (`package.json` sigue en `0.0.0`). Al publicar: subir `APP_VERSION` **y** agregar su entrada en `src/data/novedades.ts`, o el modal de novedades se abre vacío.
- `src/data/ayuda.ts` y `src/data/novedades.ts` son estáticos y versionados en git a propósito, sin backend ni tabla: la ayuda tiene que poder leerse con la API caída, igual que `public/emergencia.html`. Las capturas viven en `public/ayuda/`.
- El aviso de novedades compara `APP_VERSION` con `localStorage['saunavida_version_vista']`. Si la clave no existe (equipo nuevo) **no** se abre: solo se guarda la versión.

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

- **Desfase de esquema**: `database/migrations/` no coincide con el esquema real. `visitas` se crea con `fecha_entrada` / `llave_id` y sin `usuario_id`, `monto_total` ni `monto_pagado`, pero el código escribe `fecha_ingreso`, `usuario_id` y `monto_total` (y `Visita::$fillable` declara `fecha_entrada`, que nadie usa). La base de datos de producción se armó a mano y se importó como SQL. **Verificar las columnas contra la base MySQL real antes de confiar en una migración o en el `$fillable` de un modelo**, y no ejecutar `migrate:fresh` sobre una base con datos. Por lo mismo, las migraciones nuevas se escriben idempotentes (`Schema::hasColumn` / `hasTable` antes de agregar): `add_pago_id_to_movimientos_caja` quedó pendiente durante meses porque esas columnas ya existían y su `Duplicate column` bloqueaba todo lo posterior.
- `frontend/node_modules/`, `frontend/dist/`, `backend/vendor.zip` y `backend/composer.phar` están versionados — no existe `.gitignore` en la raíz. Esperar diffs enormes; no incluir archivos generados en los commits.
- `frontend/.env` y `frontend/.env.production` están versionados. `backend/.env` no lo está, pero en local contiene un token real de Factiliza.
- `GET /fix-caja` **ya no existe**: era una ruta sin autenticación que borraba filas de `movimientos_caja`. Su causa (el pago inicial sin `pago_id`) está corregida y los registros históricos se repararon con `2026_08_16_000002_enlazar_movimientos_de_pago_inicial`. El diagnóstico que ofrecía es ahora `php artisan caja:diagnosticar`.
- `backend/.env.nube` es una configuración alternativa para la nube que convive con `.env`.
- **Un solo turno abierto a la vez.** `CajaController::abrir` devuelve 422 si ya hay una caja abierta. Antes no lo comprobaba y `getCajaActiva()` resolvía el empate con `->latest()`, así que los cobros caían en la más reciente y el arqueo del turno anterior quedaba incompleto sin avisar.
- **La ficha de cliente no identifica a nadie, y es una decisión asumida.** Un ingreso sin DNI crea una fila nueva siempre; en la práctica casi nadie da DNI (7 de 1607). No hay historial de cliente ni clientes frecuentes. Se decidió mantener el ingreso rápido; ver `docs/errores/registro-de-errores.md#a-19` antes de construir cualquier pantalla de clientes.
- En desarrollo, `config/cors.php` acepta cualquier puerto de localhost, porque Vite salta de puerto si 5173 está ocupado y entonces el navegador bloqueaba todas las peticiones sin ningún error visible en la interfaz. El patrón **no** se aplica con `APP_ENV=production`.

## Documentación

`docs/` tiene la documentación funcional y técnica completa: los 13 flujos de negocio, el esquema MySQL **real** (que no coincide con las migraciones), las 25 reglas de negocio con su consulta de verificación, la referencia de los 85 endpoints, el plan de pruebas y el registro de los 47 hallazgos de la auditoría del 16/08/2026. Empieza por `docs/README.md`.
