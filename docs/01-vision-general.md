> **S02:** Las referencias históricas a scripts PHP públicos están obsoletas. No los ejecutes; consulta [la guía S02](docs/seguridad-s02.md) y utiliza SSH y Artisan según corresponda.

# Visión general

## Qué es

Sistema de punto de venta y control de caja para **Sauna Vida Salud**, un centro de
sauna y spa en Perú. Moneda: soles (S/). Medios de pago: `efectivo`, `yape`, `mixto`.

El negocio funciona con **cuenta abierta**: el cliente entra, recibe una llave de
casillero, va consumiendo (duchas, masajes, cervezas, alquiler de toallas) y paga al
salir. El sistema tiene que sostener esa cuenta viva, cuadrar la caja al final del turno
y saber cuánto costó lo que se vendió.

## Idioma

Todo el proyecto está en español: modelos, columnas, endpoints, interfaz y
documentación. El código nuevo se escribe igual.

---

## Las dos aplicaciones

Un solo repositorio, dos aplicaciones independientes.

### `backend/` — API REST en Laravel 10

- PHP 8.1+, MySQL (MariaDB vía XAMPP), autenticación con tokens de Sanctum.
- **No hay vistas Blade.** `routes/web.php` no se usa. Todo pasa por `routes/api.php`.
- 19 controladores, 20 modelos, 2 servicios, 85 rutas.
- La lógica de negocio vive repartida entre los controladores y **dos servicios que
  concentran lo delicado**: `CajaService` (dinero) e `InventarioCostoService` (existencias).

```bash
cd backend
php artisan serve            # http://localhost:8000
php artisan migrate          # leer antes la advertencia de "desfase de esquema"
php vendor/bin/phpunit
./vendor/bin/pint            # estilo de código
```

Con XAMPP el proyecto responde además en `http://localhost/saunavida/backend`
(`backend/.htaccess` reescribe todo hacia `public/`).

### `frontend/` — SPA en React 18 + TypeScript + Vite + Tailwind

- **Solo dos rutas**: `/login` y `/dashboard`. Todo lo demás es una pestaña o un modal
  dentro de `DashboardPage`.
- ~10 módulos de pestaña y ~28 modales.
- Sin capa de servicios: los componentes llaman directamente a `api.get/post`.
- `@tanstack/react-query` figura como dependencia **pero no se usa**. Los datos se
  refrescan con `useEffect` + `setInterval` de 30 s y recargas manuales.
- Reportes y tickets se generan en el cliente con `jspdf` + `jspdf-autotable`;
  los gráficos con `recharts`. `xlsx` es dependencia pero no se importa en ningún sitio.

```bash
cd frontend
npm run dev      # http://localhost:5173
npm run build    # tsc && vite build -> dist/
```

`npm run lint` está declarado pero **no hay configuración de ESLint ni la dependencia**:
falla siempre. Los errores de tipos se detectan con `npm run build` (`tsc`).

---

## Las dos columnas vertebrales

Todo el sistema se sostiene sobre dos reglas de fuente única. Están desarrolladas en
[03-reglas-negocio.md](03-reglas-negocio.md); aquí va el resumen.

### El dinero: `movimientos_caja`

`app/Services/CajaService.php` es el núcleo financiero. **Toda acción que mueve dinero
escribe una fila en `movimientos_caja`, y los saldos se calculan únicamente desde ahí.**

Nunca hay que volver a sumar desde `pagos` o `ventas` para obtener un saldo: cada pago y
cada venta ya escribieron su movimiento. Sumar dos veces es un bug que ya ocurrió una vez
en este proyecto, y por eso `CajaService` lleva comentarios que lo advierten.

### Las existencias: `movimientos_inventario`

`app/Services/InventarioCostoService.php` es al stock lo que `CajaService` es al dinero:
**la única vía para mover existencias.** Ningún controlador debería llamar a
`increment`/`decrement` sobre `inventario` por su cuenta.

Cada entrada y cada salida escribe una fila de kardex con `cantidad` **con signo**
(+ entrada, − salida), el costo vigente y el `stock_resultante`.

> Estas dos reglas son las que más se incumplen hoy. Cuatro defectos críticos
> ([C-02](errores/registro-de-errores.md#c-02), [C-03](errores/registro-de-errores.md#c-03),
> [C-08](errores/registro-de-errores.md#c-08), [C-10](errores/registro-de-errores.md#c-10))
> son exactamente esto: caminos que mueven stock sin pasar por el servicio.

---

## Cadena del dominio

```
Cliente
  └── Visita  (cuenta abierta, estado: activo)
        ├── ConsumoVisita   servicios y productos cargados a la cuenta
        ├── Alquiler        artículos prestados (toalla, sandalia)
        ├── Llave           casillero, muchos a muchos vía llave_visita
        └── Pago
              └── MovimientoCaja
                    └── Caja
```

En paralelo, sin pasar por la visita:

```
Venta (barra)  ──> VentaDetalle  ──> MovimientoCaja ──> Caja
Compra         ──> CompraDetalle ──> MovimientoCaja ──> Caja
                                 └─> MovimientoInventario (kardex)
```

### Servicio y Producto están unificados en la interfaz

El catálogo muestra las dos tablas juntas, pero se comportan distinto:

| | `Servicio` | `Producto` |
|---|---|---|
| Lleva stock | No | Sí, salvo `requiere_preparacion` |
| Tiene costo | No (su ingreso es utilidad completa) | Sí, `costo_unitario` promedio ponderado |
| Puede llevar temporizador | Sí, `control_tiempo` + `duracion_minutos` | No |
| Puede ser alquiler | No | Sí, `es_alquiler` |
| Puede ser comanda | No | Sí, `requiere_preparacion` |

`InventarioController::convertir` permite pasar un ítem de una tabla a la otra
conservando los consumos y el historial de precios.

### Cargos automáticos de entrada

`POST /ingresos` crea solo los cargos de entrada con **precios codificados en el
controlador**: adulto S/10, niño S/5, vía `Servicio::firstOrCreate`. El precio del
catálogo se ignora. `is_invitado` los pone a cero.

### Consulta de DNI contra Factiliza

Cuando un DNI no existe localmente, `ClienteIngresoController::searchByDni` consulta la
API externa Factiliza (`FACTILIZA_TOKEN` / `FACTILIZA_URL` en `backend/.env`) para traer
el nombre. El mismo endpoint busca también por **número de llave**, lo que permite
localizar una cuenta activa sin saber el DNI.

---

## Autenticación y roles

Tokens de acceso personal de Sanctum, **sin expiración**. Sin modo *stateful*, sin CSRF
(`EnsureFrontendRequestsAreStateful` está comentado en `Kernel.php`).

El login es por **`username`**, no por email: la tabla `users` eliminó `email` y añadió
`username` + `rol`.

Solo hay dos roles, como cadenas simples: `Administrador` y `Recepcionista`.

**El control de rol en el servidor es mínimo.** `app/Http/Middleware/VerificarRol.php`
(alias `rol`) protege exactamente cinco rutas:

```
/compras            (GET, POST, GET/{id}, DELETE/{id})
/proveedores        (GET, POST)
/inventario/costos-pendientes (GET, POST)
/reportes/ganancias (GET)
```

**Todo lo demás está abierto a cualquier usuario autenticado.** La verificación de rol
para el resto del sistema vive únicamente en React
(`user.rol === 'Administrador'` habilita la pestaña Usuarios), y ocultar un botón no es
una restricción. `UserController` añade su propia comprobación en cuatro de sus cinco
métodos — falta en `index()`, ver [A-01](errores/registro-de-errores.md#a-01).

---

## Sistema de color — `src/ui/` es la única fuente

Tema **claro** fijo: fondo `emerald-50`, superficies blancas, texto `emerald-950`.
No hay modo oscuro; cualquier panel oscuro es un residuo y se corrige.

`src/ui/tokens.ts` define el **código de color por acción**, y de ahí sale todo el color:

| Acción | Color |
|---|---|
| crear | emerald |
| editar | amber |
| stock | sky |
| historial | violet |
| eliminar | rose |
| neutro | gray |

El color comunica la intención, no decora: un botón ámbar edita en cualquier pantalla.
El verde es la identidad del sistema (menú, títulos, pestañas).

Reglas duras:

- **No escribir clases de color a mano en los módulos.** Pedir un `tono` a `Boton`,
  `BotonIcono`, `Insignia`, `Tarjeta`, `Tabs` o `Campo`.
- **Nunca construir clases en tiempo de ejecución** (`texto.replace('text-','bg-')`):
  Tailwind solo ve literales y la clase no llega al CSS. Para eso está el token `punto`.
- **Todos los modales usan `src/ui/Modal.tsx`** (portal + backdrop `emerald-950/40` +
  panel blanco, cierra con Escape, bloquea el scroll de fondo).
- Apilamiento con la escala nombrada de `tailwind.config.js`: `z-panel` 100,
  `z-modal` 200, `z-modalAlto` 300, `z-alerta` 400. No inventar valores.
- Paleta cerrada: emerald, gray, rose, sky, amber, violet. `cyan`, `teal`, `stone`,
  `indigo`, `slate`, `red`, `orange` y la paleta muerta `sauna` fueron retirados
  a propósito.
- `tailwindcss-animate` **no está instalado**: `animate-in`, `fade-in` y `zoom-in-95`
  no hacen nada. Las animaciones reales son `animate-fade-in`, `animate-slide-up` y
  `animate-zoom-in`.

Excepción deliberada: `TicketPago.tsx` y `ComandaTicket.tsx` imprimen en térmica y se
quedan en blanco y negro de alto contraste.

Se probó dar un color propio a cada módulo (Clientes azul, Inventario ámbar…) y
**se descartó**. No reintroducirlo sin pedirlo.

---

## Estado de la carpeta `modules/`

| Carpeta | Estilo |
|---|---|
| `inventario/`, `ingreso/`, `compras/`, `reportes/`, `ayuda/` | **Estilo nuevo.** Componentes chicos, español (`onCerrar`/`onExito`, `interface Props`), comentarios que explican el porqué. El modelo a copiar es `inventario/AjusteStockModal.tsx` |
| Archivos sueltos de `dashboard/` | Firmas antiguas (`onClose`/`onSuccess`), archivos de 300–1200 líneas con estado, peticiones y markup juntos. La capa visual ya está migrada |

---

## Versión y novedades

`src/version.ts` es la única fuente de la versión (`package.json` sigue en `0.0.0`).

Al publicar hay que hacer **las dos cosas**: subir `APP_VERSION` **y** agregar su entrada
en `src/data/novedades.ts`, o el modal de novedades se abre vacío.

`src/data/ayuda.ts` y `src/data/novedades.ts` son estáticos y versionados en git a
propósito, sin backend ni tabla: la ayuda tiene que poder leerse con la API caída, igual
que `public/emergencia.html`. Las capturas viven en `public/ayuda/`.

El aviso de novedades compara `APP_VERSION` con `localStorage['saunavida_version_vista']`.
Si la clave no existe (equipo nuevo) **no** se abre: solo se guarda la versión.

---

## Despliegue

`guia_despliegue_monolitico.md` es el documento autoritativo. Producción es hosting
compartido cPanel, **monolítico**:

- el contenido de `frontend/dist/` va a `public_html/`
- la carpeta `backend/` completa se renombra a `public_html/api/`
- dos `.htaccess`: el de la raíz ignora `/api` y reescribe a `index.html`;
  `api/.htaccess` reescribe hacia `public/index.php`

Consecuencias que afectan al código:

- **`RouteServiceProvider::boot()` quita condicionalmente el prefijo `api`** cuando la
  URL base ya contiene `/api`. Cambiarlo rompe el ruteo en local o en producción —
  leer la sección 8 de la guía antes de tocarlo.
- **No hay SSH.** La caché se limpia visitando `api/limpiar_cache.php` desde el
  navegador. `backend/public/limpiar_cache.php` y `frontend/public/{fix,diagnostico}.php`
  son scripts de reparación en producción, no herramientas de desarrollo.
- Los despliegues son subidas manuales de ZIP; la base se migra con export/import de
  phpMyAdmin.
- Los orígenes CORS están escritos a mano en `config/cors.php`
  (`app.saunavidasalud.com`, `app.bazareducando.com`, localhost:5173/3000).

---

## Trampas del repositorio

- **Desfase de esquema**: `database/migrations/` no coincide con la base real. Verificar
  siempre contra [02-esquema-base-datos.md](02-esquema-base-datos.md).
  Las migraciones nuevas se escriben idempotentes (`Schema::hasColumn` / `hasTable`).
- **`frontend/node_modules/`, `frontend/dist/`, `backend/vendor.zip` y
  `backend/composer.phar` están versionados** — no existe `.gitignore` en la raíz.
  Esperar diffs enormes; no incluir archivos generados en los commits.
- `frontend/.env` y `frontend/.env.production` están versionados. `backend/.env` no,
  pero en local contiene un token real de Factiliza.
- **`routes/api.php` termina con `GET /fix-caja` sin autenticación** que borra filas de
  `movimientos_caja`. Ver [A-02](errores/registro-de-errores.md#a-02).
- `backend/.env.nube` es una configuración alternativa que convive con `.env`.
- **No existe una suite de pruebas.** `tests/Feature/ExampleTest.php` y
  `tests/Unit/ExampleTest.php` son el esqueleto intacto de Laravel.
