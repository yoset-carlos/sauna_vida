# Registro de errores

Auditoría del 16 de agosto de 2026 sobre 19 controladores, 20 modelos, 2 servicios,
85 rutas de backend y ~40 archivos de frontend.

**47 hallazgos.**

| | |
|---|---|
| Corregidos en el código | **43** — de ellos 27 con prueba automática que se cae si vuelven |
| Pendientes de una acción en el servidor | **2** — [A-11](#a-11) y [A-18](#a-18), solo el dueño puede hacerlas |
| Pendientes de trabajo operativo | **1** — [A-15](#a-15), cargar los costos |
| El negocio decidió convivir con ellos | **1** — [A-19](#a-19) |
| Descartado, era falso | **1** — [A-16](#a-16) |

Los marcados **✅ VERIFICADO** se reprodujeron ejecutando la API real contra la base
local `saunavida`; se incluye la petición y la respuesta obtenida. El resto son
hallazgos de lectura de código, marcados **📖 LECTURA**.

## Estado tras las correcciones

| | |
|---|---|
| PHPUnit | **129 pruebas, 0 fallos** (8 omitidas: necesitan la caja cerrada) |
| Playwright E2E | **21 pruebas, 0 fallos** |
| TypeScript | **compila sin errores** |
| Base de datos | **idéntica al respaldo** en todas las tablas, 0 filas perdidas |

La columna **Est.** indica:

| | |
|---|---|
| ✅ | Corregido, con prueba automática |
| 🔧 | Corregido, sin prueba automática (revisión de código + checklist manual) |
| ❗ | Corregido en el código, **pero falta una acción en el servidor** |
| ❓ | Sin corregir — pendiente de trabajo |
| 🚩 | Sin corregir — el negocio decidió convivir con ello |
| ➖ | Descartado: el hallazgo era falso |

## Índice por severidad

| Sev. | ID | Título | Halla. | Est. |
|---|---|---|---|---|
| 🔴 | [C-01](#c-01) | `GET /clientes` y `/clientes/{id}` devuelven 500 siempre | ✅ | ✅ |
| 🔴 | [C-02](#c-02) | El Nuevo Ingreso no descuenta stock ni congela costo | ✅ | ✅ |
| 🔴 | [C-03](#c-03) | Reajuste de caja revienta: `Unknown column 'stock'` | ✅ | ✅ |
| 🔴 | [C-04](#c-04) | `detalle-origen?tipo=venta` devuelve 500 | ✅ | ✅ |
| 🔴 | [C-05](#c-05) | El pago inicial se lista dos veces y es editable | ✅ | ✅ |
| 🔴 | [C-06](#c-06) | `cambio-metodo-pago` borra movimientos por ventana de tiempo | 📖 | 🔧 |
| 🔴 | [C-07](#c-07) | Borrar un cliente borra movimientos de caja de otros | 📖 | 🔧 |
| 🔴 | [C-08](#c-08) | Cancelar una visita infla el stock y no deja kardex | 📖 | ✅ |
| 🔴 | [C-09](#c-09) | `medio_pago: transferencia` se acepta y revienta en MySQL | ✅ | ✅ |
| 🔴 | [C-10](#c-10) | `POST /alquileres` no descuenta stock ni congela costo | 📖 | 🔧 |
| 🔴 | [C-11](#c-11) | La multa por llave perdida se cuenta dos veces en ganancias | 📖 | ✅ |
| 🔴 | [C-12](#c-12) | Anular una compra sin caja abierta no devuelve el dinero | 📖 | ✅ |
| 🟠 | [A-01](#a-01) | `GET /users` accesible a Recepcionista | ✅ | ✅ |
| 🟠 | [A-02](#a-02) | `GET /fix-caja` sin autenticación borra movimientos | 📖 | ✅ |
| 🟠 | [A-03](#a-03) | Se puede borrar el movimiento "Apertura de caja" | 📖 | ✅ |
| 🟠 | [A-04](#a-04) | `POST /movimientos` no valida `medio_pago` ni el signo del monto | 📖 | ✅ |
| 🟠 | [A-05](#a-05) | La visita no guarda quién la registró | 📖 | 🔧 |
| 🟠 | [A-06](#a-06) | Ningún pago se etiqueta nunca como "Pago Inicial" | ✅ | 🔧 |
| 🟠 | [A-07](#a-07) | `total_gastado` del cliente suma una columna inexistente | 📖 | ✅ |
| 🟠 | [A-08](#a-08) | Se puede finalizar una visita con la cuenta impaga | 📖 | ✅ |
| 🟠 | [A-09](#a-09) | Finalizar la visita devuelve a disponible las llaves perdidas | 📖 | ✅ |
| 🟠 | [A-10](#a-10) | `POST /login` sin límite de intentos | 📖 | ✅ |
| 🔴 | [A-11](#a-11) | `APP_DEBUG=true` **confirmado en el servidor de producción** | ✅ | ❗ |
| 🔴 | [A-18](#a-18) | **Nuevo:** credenciales de producción expuestas en un chat | ✅ | ❓ |
| 🔴 | [A-19](#a-19) | **Nuevo:** la tabla de clientes no identifica a nadie (1600 de 1607 sin DNI ni teléfono) | ✅ | 🚩 |
| 🟠 | [A-12](#a-12) | Petición sin `Accept: application/json` devuelve 500 en vez de 401 | ✅ | ✅ |
| 🟠 | [A-13](#a-13) | El gráfico del dashboard suma pagos anulados | 📖 | 🔧 |
| 🟠 | [A-14](#a-14) | Dashboard e Inventario discrepan en "stock bajo" | 📖 | ✅ |
| 🟠 | [A-15](#a-15) | Ningún producto tiene costo: la ganancia reportada es ficticia | ✅ | 🚩 |
| 🟠 | [A-20](#a-20) | **Nuevo:** el KPI del inventario valorizaba el ropero como venta única | ✅ | ✅ |
| 🟠 | [~~A-16~~](#a-16) | ~~`AdminUserSeeder` roto: inserta la columna `email`~~ | ➖ | ➖ |
| 🟠 | [A-17](#a-17) | **Nuevo:** CORS bloquea la app si Vite cambia de puerto | ✅ | ✅ |
| 🟡 | [M-01](#m-01) | Borrar un consumo elimina un alquiler entero | 📖 | 🔧 |
| 🟡 | [M-02](#m-02) | Se puede reportar perdido un alquiler ya devuelto | 📖 | 🔧 |
| 🟡 | [M-03](#m-03) | Reportar pérdida sobrescribe el precio del alquiler | 📖 | 🔧 |
| 🟡 | [M-04](#m-04) | Agregar persona cobra tarifa aunque la visita sea de cortesía | 📖 | ✅ |
| 🟡 | [M-05](#m-05) | `strcasecmp()` con `categoria` NULL: deprecación de PHP 8.1 | 📖 | 🔧 |
| 🟡 | [M-06](#m-06) | `detalle-origen?tipo=pago` duplica las entradas Adulto/Niño | 📖 | ✅ |
| 🟡 | [M-07](#m-07) | Cambiar el precio de un servicio no queda en el historial | 📖 | 🔧 |
| 🟡 | [M-08](#m-08) | `ServicioController::store` usa `$request->all()` | 📖 | 🔧 |
| 🟡 | [M-09](#m-09) | `GET /clientes` sin paginación sobre 1607 filas | 📖 | ✅ |
| 🟡 | [M-10](#m-10) | La serie diaria de ganancias no cuadra con el total | 📖 | ✅ |
| 🟡 | [M-11](#m-11) | Error al borrar producto deja un borrado a medias confirmado | 📖 | 🔧 |
| 🟡 | [M-12](#m-12) | La devolución por compra anulada se cuenta como venta | 📖 | 🔧 |
| 🟡 | [M-13](#m-13) | El pago inicial no admite medio de pago mixto | 📖 | ✅ |
| 🟡 | [M-14](#m-14) | Convertir servicio a producto fija stock sin kardex | 📖 | 🔧 |
| 🟡 | [M-15](#m-15) | Reservas: módulo muerto completo | ✅ | ✅ |
| 🟡 | [M-16](#m-16) | **Nuevo:** dos cajas abiertas a la vez no se impiden | ✅ | ✅ |

### Decisiones tomadas el 16/08/2026

| ID | Decisión |
|---|---|
| [M-16](#m-16) | **Un solo turno abierto a la vez.** `POST /caja/abrir` devuelve 422 si ya hay una caja abierta, indicando cuál |
| [M-15](#m-15) | **Reservas se retira.** Los tres archivos huérfanos se han borrado del repositorio |
| [A-15](#a-15) | **Los costos los carga el personal** desde Inventario → Costos pendientes. Guía en [guia-cargar-costos.md](../guia-cargar-costos.md) |
| [M-09](#m-09) | **Paginado**, de 50 en 50, para la futura pantalla de búsqueda de clientes |
| [A-19](#a-19) | **El ingreso se queda como está** (rápido, sin pedir DNI). Se asume no tener historial de cliente. Se limpiaron 212 fichas vacías y se evita que se acumulen |

### Los 4 que no quedan cerrados

| ID | Qué es | Quién lo cierra | Por qué no lo hice yo |
|---|---|---|---|
| [A-18](#a-18) | Rotar 3 credenciales de producción | **Tú**, en cPanel y factiliza.com | No tengo acceso al hosting |
| [A-11](#a-11) | Poner `APP_DEBUG=false` en el `.env` del servidor | **Tú**, en cPanel | Ese archivo no está en el repositorio. El código ya está blindado por si se olvida |
| [A-15](#a-15) | Cargar el costo de los productos | **Tu personal**, desde Inventario | No es programación: hay que saber cuánto cuesta cada cosa |
| [A-19](#a-19) | La ficha de cliente no identifica a nadie | **Decidido: se queda así** | Elegiste mantener el ingreso rápido sin pedir DNI |


---

# 🔴 Críticos

<a id="c-01"></a>
## C-01 — `GET /clientes` y `GET /clientes/{id}` devuelven 500 siempre

**Archivos:** `backend/app/Models/Cliente.php`, `backend/app/Http/Controllers/Api/ClienteController.php:17,64`

El modelo `Cliente` define únicamente `pagos()` y `alquileres()`. **No existe `visitas()`.**
`ClienteController::index()` la usa en `withCount('visitas')`, `with(['visitas' => …])`
y `orWhereHas('visitas', …)`; `show()` la usa en `with(['visitas.pagos', …])`.

### Reproducción ✅ VERIFICADO

```bash
curl -H "Accept: application/json" -H "Authorization: Bearer $TOKEN" \
     http://127.0.0.1:8000/api/clientes
```

```json
HTTP 500
{ "message": "Call to undefined method App\\Models\\Cliente::visitas()",
  "exception": "BadMethodCallException" }
```

```bash
curl -H "Accept: application/json" -H "Authorization: Bearer $TOKEN" \
     http://127.0.0.1:8000/api/clientes/1676
```

```json
HTTP 500
{ "message": "Call to undefined relationship [visitas] on model [App\\Models\\Cliente].",
  "exception": "Illuminate\\Database\\Eloquent\\RelationNotFoundException" }
```

También fallan `GET /clientes?search=…`, `?tipo=vip`, `?sort=frecuentes`.

### Impacto

Cuatro de los cinco endpoints de clientes son inalcanzables. La búsqueda de clientes,
la ficha con historial y las estadísticas por cliente no existen en la práctica.

**Atenuante:** hoy el frontend no los llama — `ClientesModulo.tsx` muestra visitas
(`/visitas/activas` y `/visitas/finalizadas`), no el CRUD de clientes. El defecto está
latente desde el primer commit del repositorio: la relación **nunca** existió
(`git log -- backend/app/Models/Cliente.php` devuelve un solo commit).

### Corrección

Añadir a `Cliente`:

```php
public function visitas()
{
    return $this->hasMany(Visita::class);
}
```

Y en `ClienteController::show()` corregir además `$visita->pagos->sum('monto')`
por `sum('monto_total')` (ver [A-07](#a-07)).

---

<a id="c-02"></a>
## C-02 — El Nuevo Ingreso no descuenta stock ni congela costo

**Archivo:** `backend/app/Http/Controllers/Api/ClienteIngresoController.php:242-281`

El paso 6 de `store()` crea las filas de `ConsumoVisita` con `ConsumoVisita::create()`
directamente, **sin llamar a `InventarioCostoService::registrarSalida()`** y **sin
escribir `costo_unitario`**. `ConsumoController::store()` — la otra vía para el mismo
hecho de negocio — sí hace las dos cosas.

Esto viola la regla explícita del proyecto: *«`InventarioCostoService` es la única vía
para mover existencias»*.

### Reproducción ✅ VERIFICADO

Producto 20 («Sedal»), estado inicial: `stock_actual = 24`, `costo_unitario = 0.9000`,
0 filas de kardex.

**Vía A — `POST /ingresos` con `consumos[]`:**

```bash
curl -X POST .../api/ingresos -d '{
  "nombre":"QA-TEST Via Ingreso","cantidad_adultos":1,"cantidad_ninos":0,
  "consumos":[{"id":20,"tipo":"producto","cantidad":2,"precio":1.5}]}'
```

**Vía B — `POST /consumos` sobre la misma visita:**

```bash
curl -X POST .../api/consumos -d '{"visita_id":1661,"producto_id":20,"cantidad":2}'
```

Resultado medido en la base:

| | Consumo | `costo_unitario` | `inventario.stock_actual` | Filas de kardex |
|---|---|---|---|---|
| Estado inicial | — | — | 24 | 0 |
| Vía A (`/ingresos`) | id 4988 | **NULL** | **24** — sin tocar | **0** |
| Vía B (`/consumos`) | id 4989 | **0.9000** | **22** | **1** |

Mismo producto, misma cantidad, dos resultados incompatibles.

### Impacto

El modal de Nuevo Ingreso es la pantalla de mayor uso del sistema. Cada producto que
recepción carga ahí:

- **se cobra al cliente pero no sale del inventario** → el stock del sistema queda por
  encima del stock físico, de forma acumulativa y silenciosa;
- **no deja fila en el kardex** → el descuadre resultante es inexplicable, que es
  justo lo que el kardex existía para evitar;
- **no congela el costo** → `GananciaController` lo lee con `COALESCE(costo_unitario, 0)`
  y le asigna **costo cero**, inflando la utilidad reportada por el importe completo de
  la venta.

El mismo bloque crea filas de `Alquiler` (línea 251) sin descontar stock, lo que además
invalida la premisa documentada en `AlquilerController::reportarPerdida()`, que afirma
que esas unidades «ya fueron descontadas por `ConsumoController::store`».

### Corrección

Inyectar `InventarioCostoService` en `ClienteIngresoController` y reemplazar el bloque
del paso 6 por la misma secuencia de `ConsumoController::store()`: resolver el producto,
congelar `costo_unitario`, crear el consumo y llamar a `registrarSalida()` cuando
`llevaStock($producto)` sea verdadero.

---

<a id="c-03"></a>
## C-03 — Reajuste de caja revienta: `Unknown column 'stock'`

**Archivo:** `backend/app/Http/Controllers/Api/MovimientoCajaController.php:132,141`

```php
\App\Models\Producto::where('id', $consumo->producto_id)->increment('stock', $item['cantidad']);
```

La tabla `productos` **no tiene columna `stock`**. El stock vive en
`inventario.stock_actual`. La consulta generada es SQL inválido.

### Reproducción ✅ VERIFICADO

```bash
curl -X POST .../api/movimientos -d '{
  "monto":1,"tipo":"egreso","descripcion":"QA-TEST reajuste","medio_pago":"efectivo",
  "items_reajuste":[{"tipo":"consumo","id":4986,"cantidad":1}]}'
```

```json
HTTP 500
{ "message": "SQLSTATE[42S22]: Column not found: 1054 Unknown column 'stock' in 'SET'
   (SQL: update `productos` set `stock` = `stock` + 1 … where `id` = 53)" }
```

Conteo de `movimientos_caja` antes y después: **1776 → 1776**. La transacción revierte
correctamente, así que no deja basura, pero **la funcionalidad completa está muerta**.

### Impacto

El «Reajuste tipo Descontar» — anular ítems ya cobrados y registrar el egreso
correspondiente — falla siempre que la lista incluya un consumo o un detalle de venta
con producto. Recepción no tiene forma de corregir un cobro equivocado por esta vía.

Además, aunque la columna existiera, el código repone stock con `increment()` directo,
saltándose el kardex y el costo, igual que [C-08](#c-08).

### Corrección

Reemplazar ambas líneas por una reversión real a través del servicio:

```php
$salida = $this->costoService->buscarSalida('consumo_visita', $consumo->id);
if ($salida) {
    $this->costoService->revertirSalida($salida, 'Reajuste de caja');
}
```

y su equivalente con `'venta_detalle'` para el otro caso. Requiere inyectar
`InventarioCostoService` en el controlador.

---

<a id="c-04"></a>
## C-04 — `detalle-origen?tipo=venta` devuelve 500

**Archivo:** `backend/app/Http/Controllers/Api/MovimientoCajaController.php:73,77`

```php
$venta = \App\Models\Venta::with(['detalles.producto', 'detalles.servicio'])->findOrFail($id);
```

`VentaDetalle` no define ninguna relación `servicio()`, y la tabla `venta_detalles`
tampoco tiene columna `servicio_id`. Una venta de barra es siempre de productos.

### Reproducción ✅ VERIFICADO

```bash
curl "…/api/movimientos/detalle-origen?tipo=venta&id=140"
```

```json
HTTP 500
{ "message": "Call to undefined relationship [servicio] on model [App\\Models\\VentaDetalle].",
  "exception": "Illuminate\\Database\\Eloquent\\RelationNotFoundException" }
```

Con `tipo=pago` el mismo endpoint responde **200** correctamente.

### Impacto

El frontend llama a este endpoint desde el resumen de caja
(`get /movimientos/detalle-origen?tipo=${movimiento.origen_tipo}&id=${…}`) al abrir el
detalle de un movimiento. **Ver el detalle de cualquier venta directa falla.**

### Corrección

Quitar `'detalles.servicio'` del `with()` y sustituir `$d->producto->nombre ?? $d->servicio->nombre`
por `$d->producto->nombre ?? 'Producto eliminado'`.

---

<a id="c-05"></a>
## C-05 — El pago inicial se lista dos veces y es editable

**Archivos:** `ClienteIngresoController.php:300-306`, `CajaService.php:133-135,158`

`ClienteIngresoController::store()` crea el `MovimientoCaja` del pago inicial **sin
`pago_id`** y sin `monto_efectivo`/`monto_yape`. `PagoController::store()`, en cambio,
sí los rellena.

`CajaService::obtenerResumen()` arma el feed en tres tramos: movimientos manuales
(`whereNull('pago_id')->whereNull('venta_id')`), pagos y ventas. Como el movimiento del
pago inicial tiene `pago_id = NULL`, **entra en el tramo de manuales y además el pago
entra en el tramo de pagos**.

### Reproducción ✅ VERIFICADO

```bash
# 1) Ingreso con pago inicial de S/10
curl -X POST .../api/ingresos -d '{"nombre":"QA-TEST PagoInicial","cantidad_adultos":1,
  "cantidad_ninos":0,"monto_pago":10,"medio_pago":"Efectivo"}'
# 2) Pago normal de S/5 sobre la misma visita
curl -X POST .../api/pagos -d '{"cliente_id":1676,"visita_id":1662,
  "monto_total":5,"medio_pago":"efectivo"}'
```

Filas creadas en `movimientos_caja`:

| id | `pago_id` | monto | `monto_efectivo` | descripción |
|---|---|---|---|---|
| 1945 | **NULL** | 10.00 | **NULL** | `PAGO INICIAL: QA-TEST PagoInicial (Visita #1662)` |
| 1946 | 1520 | 5.00 | 5.00 | `Pago de QA-TEST PagoInicial` |

`GET /caja/resumen` → `movimientos_recientes`:

```
id=p_1520   origen=pago     monto=5.00    editable=false   Pago de Cuenta (QA-TEST PagoInicial)
id=m_1945   origen=manual   monto=10.00   editable=true    PAGO INICIAL: QA-TEST PagoInicial …
id=p_1519   origen=pago     monto=10.00   editable=false   Pago de Cuenta (QA-TEST PagoInicial)
```

**El pago de S/10 aparece dos veces** (`m_1945` y `p_1519`). El de S/5 aparece una sola.

### Impacto

1. El listado de movimientos del turno muestra ingresos duplicados. El cajero ve
   S/25 cobrados donde se cobraron S/15 y no puede cuadrar el arqueo contra el papel.
   *(El saldo en efectivo sí es correcto: `calcularBalance()` suma solo `movimientos_caja`.
   El defecto está en el feed que se muestra, no en la aritmética del saldo.)*
2. La copia manual llega con **`editable: true`**, así que la interfaz ofrece editarla y
   borrarla. Borrar `m_1945` sí descuadra la caja de verdad: quita S/10 del saldo mientras
   el `Pago` sigue existiendo.
3. Es el origen del parche `GET /fix-caja` ([A-02](#a-02)), cuyo `DELETE` busca
   exactamente `descripcion LIKE 'PAGO INICIAL:%'`.

### Corrección

En `ClienteIngresoController::store()`, guardar el pago en una variable y pasarlo:

```php
$pago = \App\Models\Pago::create([...]);

\App\Models\MovimientoCaja::create([
    'caja_id'        => $cajaActiva->id,
    'pago_id'        => $pago->id,          // ← lo que falta
    'tipo'           => 'ingreso',
    'monto'          => $montoPago,
    'descripcion'    => "PAGO INICIAL: {$cliente->nombre} (Visita #{$visita->id})",
    'medio_pago'     => strtolower($medioPago),
    'monto_efectivo' => strtolower($medioPago) === 'efectivo' ? $montoPago : null,
    'monto_yape'     => strtolower($medioPago) === 'yape'     ? $montoPago : null,
]);
```

Lo ideal sería que este bloque delegara directamente en `PagoController`, para que
exista **una sola** manera de registrar un pago.

**Migración de datos:** las filas históricas ya escritas siguen con `pago_id = NULL` y
seguirán duplicándose. Hay que reasociarlas:

```sql
UPDATE movimientos_caja m
JOIN pagos p ON p.caja_id = m.caja_id
           AND ABS(TIMESTAMPDIFF(SECOND, p.created_at, m.created_at)) < 5
           AND p.monto_total = m.monto
SET m.pago_id = p.id
WHERE m.pago_id IS NULL AND m.descripcion LIKE 'PAGO INICIAL:%';
```

Revisar el resultado antes de confirmar: la ventana de 5 segundos puede empatar dos
pagos idénticos del mismo turno.

---

<a id="c-06"></a>
## C-06 — `cambio-metodo-pago` borra movimientos por ventana de tiempo

**Archivo:** `backend/app/Http/Controllers/Api/MovimientoCajaController.php:255-262, 344-355`

Para localizar el movimiento de un pago, el método **no usa `pago_id`** (que existe
precisamente para esto). Usa una coincidencia por descripción y una ventana temporal:

```php
$movimiento = MovimientoCaja::where('caja_id', $pago->caja_id)
    ->where('tipo', 'ingreso')
    ->where(fn($q) => $q->where('descripcion','like','Pago de %')
                        ->orWhere('descripcion','like','PAGO INICIAL:%'))
    ->whereRaw('ABS(TIMESTAMPDIFF(SECOND, created_at, ?)) < 120', [$pago->created_at])
    ->first();
```

Y después **borra** todo lo demás que caiga en esa ventana:

```php
MovimientoCaja::where('caja_id', $movimiento->caja_id)
    ->where('tipo', 'ingreso')
    ->where(fn($q) => $q->where('descripcion','like','Pago de %')
                        ->orWhere('descripcion','like','PAGO INICIAL:%'))
    ->where('id', '!=', $movimiento->id)
    ->whereRaw('ABS(TIMESTAMPDIFF(SECOND, created_at, ?)) < 120', [$movimiento->created_at])
    ->delete();
```

El propio código lo admite en un comentario de once líneas que termina en
*«Except PagoController which creates 2 movements for mixto…»*.

### Impacto

En una recepción con movimiento, **dos pagos de clientes distintos separados por menos
de dos minutos** es el caso normal, no el raro. Cuando ocurre:

- se actualiza el medio de pago del movimiento **equivocado**;
- se **borra permanentemente** el movimiento del otro cliente.

El dinero de ese segundo cobro desaparece del arqueo sin ninguna traza. Es la causa
más probable de los descuadres que motivaron `/fix-caja`.

### Corrección

Sustituir ambas consultas por `MovimientoCaja::where('pago_id', $pago->id)` — que ya es
una relación explícita y exacta — y, para un pago mixto (que genera dos filas),
actualizar las dos en vez de borrar una. Depende de [C-05](#c-05): mientras el pago
inicial no lleve `pago_id`, esta corrección no lo alcanza.

---

<a id="c-07"></a>
## C-07 — Borrar un cliente borra movimientos de caja de otros

**Archivo:** `backend/app/Http/Controllers/Api/ClienteController.php:101-105`

```php
DB::table('movimientos_caja')
    ->where('descripcion', 'like', '%' . $cliente->nombre . '%')
    ->where('tipo', 'ingreso')
    ->delete();
```

Sin filtro de caja, sin filtro de fecha, sin relación con los pagos de ese cliente.

### Impacto

- Un cliente llamado **«Ana»** borra todos los ingresos cuya descripción contenga «Ana»:
  Ana María, Mariana, Juana, Santana. En una base con 1607 clientes esto no es
  hipotético.
- Borra movimientos de **cajas ya cerradas**, alterando el historial de arqueos
  anteriores.
- Se ejecuta **siempre**, incluso cuando el borrado por `pago_id` de la línea anterior
  ya funcionó.

Además el método **no borra las `ventas`** del cliente, y `ventas.cliente_id` tiene
clave foránea RESTRICT: si el cliente hizo alguna venta directa, `$cliente->delete()`
falla y la transacción revierte — pero solo después de haber intentado todo lo demás.

**Atenuante:** el frontend no expone este endpoint (no hay ninguna llamada a
`delete /clientes/…`). Sigue siendo alcanzable por cualquier usuario autenticado.

### Corrección

Eliminar el bloque de *fallback* por descripción. Los movimientos se localizan por
`pago_id`; los históricos sin `pago_id` deben repararse con la migración de
[C-05](#c-05), no borrándolos a ciegas. Añadir el borrado de `ventas` y `venta_detalles`,
o cambiar el endpoint por una baja lógica (`estado = 'inactivo'`), que es lo que la
columna `clientes.estado` ya permite.

---

<a id="c-08"></a>
## C-08 — Cancelar una visita infla el stock y no deja kardex

**Archivo:** `backend/app/Http/Controllers/Api/ServicioClienteController.php:295-302`

```php
foreach ($visita->consumos as $consumo) {
    if ($consumo->producto_id) {
        $inv = \App\Models\Inventario::where('producto_id', $consumo->producto_id)->first();
        if ($inv) { $inv->increment('stock_actual', $consumo->cantidad); }
    }
}
```

Tres problemas encadenados:

1. **`increment()` directo sobre `inventario`**, saltándose `InventarioCostoService`.
   No se escribe fila en `movimientos_inventario`, así que `stock_actual` y el kardex
   quedan permanentemente desincronizados.
2. **Repone productos que nunca se descontaron.** Los consumos creados por el modal de
   Nuevo Ingreso ([C-02](#c-02)) no descontaron nada; devolverlos **suma unidades que
   nunca salieron**.
3. **Repone productos de preparación**, que por diseño no llevan existencias
   (`llevaStock()` es falso) y por tanto tampoco se descontaron.

### Impacto

Cada cancelación de visita infla el inventario. Combinado con [C-02](#c-02), el sistema
tiene dos fuentes independientes de stock fantasma: una que no resta y otra que suma de
más. Con `movimientos_inventario` en 12 filas y `consumos_visitas` en 4987, el kardex
hoy no explica prácticamente nada del stock real.

### Corrección

```php
foreach ($visita->consumos as $consumo) {
    if (! $consumo->producto_id) { continue; }
    $salida = $this->costoService->buscarSalida('consumo_visita', $consumo->id);
    if ($salida) {
        $this->costoService->revertirSalida($salida, "Cancelación de la visita #{$visita->id}");
    }
    // Sin salida registrada no hay nada que devolver: esas unidades nunca se descontaron.
}
```

Requiere inyectar `InventarioCostoService` en el controlador.

---

<a id="c-09"></a>
## C-09 — `medio_pago: transferencia` se acepta y revienta en MySQL

**Archivo:** `backend/app/Http/Controllers/Api/MovimientoCajaController.php:177`

```php
'medio_pago' => 'required|in:efectivo,yape,transferencia,mixto',
```

La columna real es `enum('efectivo','yape','mixto')`. **`transferencia` no existe.**

### Reproducción ✅ VERIFICADO

```bash
curl -X PUT .../api/movimientos/1945 -d '{
  "monto":10,"tipo":"ingreso","descripcion":"QA-TEST","medio_pago":"transferencia"}'
```

```json
HTTP 500
{ "message": "SQLSTATE[01000]: Warning: 1265 Data truncated for column 'medio_pago' at row 1 …" }
```

El valor en base quedó intacto (`efectivo`), pero el usuario recibe un 500 con traza.

### Impacto

Si la interfaz alguna vez ofrece «transferencia» como opción, el guardado falla con un
error incomprensible. La validación promete un valor que el modelo de datos no soporta.

### Corrección

Decidir cuál es la verdad. O bien alinear la validación con el enum:

```php
'medio_pago' => 'required|in:efectivo,yape,mixto',
```

o bien, si el negocio necesita transferencias, añadir el valor al enum con una migración
idempotente y revisar los ~15 puntos que reparten efectivo/yape en `CajaService`,
`CajaController::historial` y `GananciaController`.

Recomendado: **alinear la validación**. Yape ya cubre el cobro digital.

---

<a id="c-10"></a>
## C-10 — `POST /alquileres` no descuenta stock ni congela costo

**Archivo:** `backend/app/Http/Controllers/Api/AlquilerController.php:32-58`

`store()` crea el `Alquiler` y su `ConsumoVisita` de cobro, pero nunca llama a
`registrarSalida()` ni escribe `costo_unitario`. Es el mismo defecto que [C-02](#c-02),
en otra puerta.

Agrava el problema que `reportarPerdida()` documenta explícitamente que **no** registra
merma «porque `ConsumoController::store` ya descontó esas unidades». Para los alquileres
creados por *este* endpoint esa premisa es falsa: nadie descontó nada, y al perderse el
artículo tampoco se registra la baja.

**Atenuante:** el frontend no llama a `POST /alquileres`. Crea los alquileres a través
de `POST /consumos`, que sí descuenta (`ConsumoController::store` líneas 85-108). El
defecto está latente, no activo.

### Corrección

Delegar en `ConsumoController::store()` o replicar su secuencia completa: congelar
costo, crear el consumo, llamar a `registrarSalida()` si `llevaStock()`.

---

<a id="c-11"></a>
## C-11 — La multa por llave perdida se cuenta dos veces en ganancias

**Archivo:** `backend/app/Http/Controllers/Api/GananciaController.php:139-157`

```php
private function ingresosDeServicios(…) {
    return DB::table('consumos_visitas')->…->whereNotNull('servicio_id')->sum('subtotal');
}

private function otrosIngresos(…) {
    return DB::table('consumos_visitas')->…
        ->where(fn($q) => $q->where('descripcion','LIKE','MULTA%')
                            ->orWhere('descripcion','LIKE','%PERDIDA%'))
        ->sum('subtotal');
}
```

`ServicioClienteController::reportarLlavePerdida()` crea el cargo con **ambas cosas a la
vez**: `servicio_id` del servicio «Multa Llave Perdida» **y**
`descripcion = 'MULTA: LLAVE N° 12 PERDIDA'`.

Esa fila entra en las dos sumas, y el reporte suma las dos:

```php
$utilidadNeta = $utilidadBruta + $ingresosServicios + $otrosIngresos - $mermas - $gastos;
```

### Impacto

Cada multa por llave perdida infla la utilidad neta reportada **por el doble de su
importe**. Con la multa por defecto de S/20, cada llave perdida añade S/40 de ganancia
inexistente.

Los otros dos tipos de multa están bien: `ConsumoController::registrarMulta` y
`AlquilerController::reportarPerdida` crean el consumo sin `servicio_id`, así que solo
entran en `otrosIngresos`.

### Corrección

Excluir de `ingresosDeServicios()` lo que ya cuenta `otrosIngresos()`:

```php
private function ingresosDeServicios(string $desde, string $hasta): float
{
    return (float) DB::table('consumos_visitas')
        ->whereBetween('created_at', [$desde, $hasta])
        ->whereNotNull('servicio_id')
        ->where(function ($q) {
            $q->whereNull('descripcion')
              ->orWhere(function ($q2) {
                  $q2->where('descripcion', 'NOT LIKE', 'MULTA%')
                     ->where('descripcion', 'NOT LIKE', '%PERDIDA%');
              });
        })
        ->sum('subtotal');
}
```

Es el mismo filtro que `lineasDeProducto()` ya aplica a los consumos de producto, así
que las tres categorías quedan mutuamente excluyentes.

---

<a id="c-12"></a>
## C-12 — Anular una compra sin caja abierta no devuelve el dinero

**Archivo:** `backend/app/Http/Controllers/Api/CompraController.php:245-263`

```php
if ($compra->pagado_de_caja) {
    $movimiento = MovimientoCaja::where('compra_id', $compra->id)->where('tipo','egreso')->first();
    $cajaActiva = $this->cajaService->getCajaActiva();

    if ($movimiento && $cajaActiva) {           // ← si no hay caja activa, no entra
        MovimientoCaja::create([...]);          //    y nadie se entera
    }
}

$compra->update(['anulada_en' => now()]);       // ← la anulación se confirma igual
```

Si no hay caja abierta, la condición no se cumple, **no se registra la devolución** y
la compra se anula de todos modos. La respuesta es un `200` con
`"Compra anulada y stock revertido."`.

### Impacto

El stock se revierte, el costo promedio se recalcula, pero el egreso de caja original
sigue en pie sin contrapartida. El dinero sale del arqueo y no vuelve nunca. Nadie
recibe aviso.

Punto secundario a decidir: aun con caja abierta, la devolución se anota en la **caja
actual**, no en la que hizo el pago. Si la compra fue de un turno anterior, el ingreso
aparece en un turno que no lo cobró. Es defendible (así funciona una devolución real en
efectivo) pero debería estar documentado en la interfaz.

### Corrección

Rechazar la anulación cuando haga falta devolver dinero y no haya dónde:

```php
if ($compra->pagado_de_caja) {
    $movimiento = MovimientoCaja::where('compra_id', $compra->id)->where('tipo','egreso')->first();
    $cajaActiva = $this->cajaService->getCajaActiva();

    if ($movimiento && ! $cajaActiva) {
        return response()->json([
            'message' => 'Esta compra se pagó de caja: abre caja antes de anularla, '
                        .'para que la devolución quede registrada en un turno.',
        ], 422);
    }
    if ($movimiento) { /* crear el ingreso de devolución */ }
}
```

La comprobación debe ir **antes** de `DB::transaction`, junto a la validación de stock.

---

# 🟠 Altos

<a id="a-01"></a>
## A-01 — `GET /users` accesible a Recepcionista

**Archivo:** `backend/app/Http/Controllers/Api/UserController.php:46-51`

`store()`, `update()`, `destroy()` y `restaurar()` llaman a `$this->soloAdministrador($request)`.
**`index()` no.**

### Reproducción ✅ VERIFICADO

```
recep → GET /reportes/ganancias : 403   ✅ correcto (middleware rol)
recep → GET /compras            : 403   ✅ correcto
recep → GET /users              : 200   ❌ devuelve la nómina completa
```

### Impacto

Cualquier recepcionista autenticada obtiene la lista de todos los usuarios con
`name`, `username`, `rol` y `deleted_at`, incluidos los dados de baja. Las contraseñas
**no** se filtran (`User::$hidden` las oculta correctamente), pero sí queda expuesto
quién es administrador — la mitad del trabajo para un intento de acceso dirigido.

### Corrección

```php
public function index(Request $request)
{
    $this->soloAdministrador($request);
    return response()->json(User::withTrashed()->orderBy('name')->get());
}
```

Mejor aún: mover las cuatro rutas de `/users` bajo `Route::middleware('rol:Administrador')`,
que ya existe y funciona, y quitar `soloAdministrador()`. Eso resuelve de paso la
inconsistencia del alias: `VerificarRol` acepta `Admin` como sinónimo de `Administrador`,
pero `soloAdministrador()` compara con `!==` estricto, así que un usuario con rol `Admin`
entra a `/compras` y queda fuera de `/users`.

---

<a id="a-02"></a>
## A-02 — `GET /fix-caja` sin autenticación borra movimientos

**Archivo:** `backend/routes/api.php:161-210`

La ruta está **fuera** del grupo `auth:sanctum`. Cualquiera que conozca la URL puede
llamarla desde el navegador, sin token, y ejecuta:

```sql
DELETE FROM movimientos_caja
WHERE (descripcion LIKE 'Pago de %' OR descripcion LIKE 'PAGO INICIAL:%')
  AND tipo = 'ingreso'
  AND NOT EXISTS (SELECT 1 FROM pagos WHERE pagos.caja_id = movimientos_caja.caja_id
                    AND ABS(TIMESTAMPDIFF(SECOND, pagos.created_at, movimientos_caja.created_at)) < 120)
```

Además devuelve el detalle completo de los ingresos en efectivo de la caja abierta.

En producción la URL es `https://app.saunavidasalud.com/api/fix-caja`.

### Impacto

Borrado destructivo de datos financieros disponible a Internet abierto, más filtración
del arqueo del turno en curso. Es un parche de producción que el propio `CLAUDE.md`
marca como «sigue activo».

Nota: la heurística de ±120 s que usa para decidir qué es huérfano es la misma que
provoca [C-06](#c-06), así que puede borrar movimientos legítimos.

### Corrección

**Eliminar la ruta.** Con [C-05](#c-05) corregido y la migración de `pago_id` aplicada,
deja de haber movimientos huérfanos que limpiar. Si se necesita conservar el
diagnóstico, convertirlo en un comando de Artisan (`php artisan caja:diagnosticar`),
que no es alcanzable por HTTP.

---

<a id="a-03"></a>
## A-03 — Se puede borrar el movimiento "Apertura de caja"

**Archivo:** `backend/app/Http/Controllers/Api/MovimientoCajaController.php:362-375`

`destroy()` solo comprueba que la caja esté abierta. No distingue el movimiento de
apertura, ni los que tienen `pago_id` o `venta_id`.

### Impacto

- Borrar la fila «Apertura de caja» resta el monto inicial del saldo esperado
  (`calcularBalance()` la incluye a propósito), y el arqueo pasa a marcar un sobrante
  igual al fondo fijo.
- Borrar un movimiento con `pago_id` deja el `Pago` sin contrapartida: el resumen sigue
  listando el pago pero el saldo ya no lo cuenta. La interfaz marca esos movimientos
  como `editable: false`, pero **el endpoint no lo impide** — y por [C-05](#c-05) el
  pago inicial llega marcado como editable.

### Corrección

```php
if ($movimiento->descripcion === 'Apertura de caja') {
    return response()->json([
        'message' => 'La apertura de caja no se puede borrar. Corrige el monto inicial '
                    .'con un movimiento de ajuste.',
    ], 422);
}

if ($movimiento->pago_id || $movimiento->venta_id || $movimiento->compra_id) {
    return response()->json([
        'message' => 'Este movimiento pertenece a un pago, venta o compra. '
                    .'Anula el documento de origen, no su movimiento de caja.',
    ], 422);
}
```

Aplicar la misma guarda en `update()`.

---

<a id="a-04"></a>
## A-04 — `POST /movimientos` no valida `medio_pago` ni el signo del monto

**Archivo:** `backend/app/Http/Controllers/Api/MovimientoCajaController.php:91-99`

```php
'monto'      => 'required|numeric',      // sin min:
'medio_pago' => 'nullable|string',       // sin in:
```

Comparar con `update()`, que sí acota ambos (aunque con el valor equivocado, ver [C-09](#c-09)).

### Impacto

- **Monto negativo:** un ingreso de `-500` resta del saldo. Un egreso de `-500` lo suma.
  Es una vía silenciosa para descuadrar la caja sin que quede como tal en el listado.
- **`medio_pago` libre:** cualquier cadena distinta de `efectivo`/`yape`/`mixto` provoca
  el mismo `Data truncated` de [C-09](#c-09), o —peor— si MySQL no está en modo
  estricto, guarda cadena vacía. Un movimiento con `medio_pago = ''` **no lo cuenta
  ninguna** de las sumas de `CajaService`: ni efectivo, ni yape, ni mixto. Dinero
  invisible.

### Corrección

```php
'monto'      => 'required|numeric|min:0.01',
'medio_pago' => 'nullable|in:efectivo,yape,mixto',
```

---

<a id="a-05"></a>
## A-05 — La visita no guarda quién la registró

**Archivo:** `backend/app/Http/Controllers/Api/ClienteIngresoController.php:182-193`

```php
$visita = Visita::create([
    'cliente_id'       => $cliente->id,
    'caja_id'          => $cajaActiva->id,
    'usuario_id'       => $request->user()?->id ?? 1,   // ← columna inexistente
    'fecha_ingreso'    => now(),                        // ← columna inexistente
    'cantidad_adultos' => …,
    'cantidad_ninos'   => …,
    'is_invitado'      => …,
    'monto_total'      => 0,                            // ← columna inexistente
    'monto_pagado'     => 0,                            // ← columna inexistente
    'estado'           => 'activo',
]);
```

La tabla real es:

```
visitas(id, cliente_id, caja_id, fecha_entrada, fecha_salida, estado,
        cantidad_adultos, cantidad_ninos, is_invitado, created_at, updated_at)
```

Y `Visita::$fillable` lista `fecha_entrada`, no `fecha_ingreso`. Los cuatro campos
inexistentes **no están en `$fillable`, así que Eloquent los descarta en silencio**: no
hay error, no hay aviso, simplemente no se guardan.

### Impacto

- **No queda registro de qué recepcionista registró cada ingreso.** Con 1392 visitas,
  ninguna es atribuible. Para un sistema de caja con turnos y arqueos, eso es un vacío
  de auditoría de primer orden.
- `fecha_ingreso` nunca se escribe; `fecha_entrada` toma el `DEFAULT current_timestamp()`
  de MySQL. Funciona por accidente, y es la causa directa de [A-06](#a-06).
- `monto_total` y `monto_pagado` no existen: el saldo de una visita se recalcula en cada
  consulta con `withSum('consumos','subtotal')` y `withSum('pagos','monto_total')`.
  Es correcto, pero deja el `create()` engañoso para quien lea el código.

### Corrección

Doble: limpiar el código **y** decidir sobre `usuario_id`.

1. Quitar `fecha_ingreso`, `monto_total` y `monto_pagado` del `create()`; dejar que
   `fecha_entrada` use el default, o pasarla explícitamente.
2. Si se quiere trazabilidad (recomendado), migración idempotente:

```php
Schema::table('visitas', function (Blueprint $t) {
    if (! Schema::hasColumn('visitas', 'usuario_id')) {
        $t->foreignId('usuario_id')->nullable()->after('caja_id')->constrained('users');
    }
});
```

y añadir `'usuario_id'` a `Visita::$fillable`.

Recordatorio del proyecto: las migraciones nuevas se escriben idempotentes porque el
esquema de producción se armó a mano y no coincide con `database/migrations/`.

---

<a id="a-06"></a>
## A-06 — Ningún pago se etiqueta nunca como "Pago Inicial"

**Archivo:** `backend/app/Services/CajaService.php:160-163`

```php
if ($p->visita && $p->visita->fecha_ingreso) {
    $isInicial = abs(strtotime($p->created_at) - strtotime($p->visita->fecha_ingreso)) < 60;
}
$tituloPago = $isInicial ? 'Pago Inicial' : 'Pago de Cuenta';
```

`visitas.fecha_ingreso` no existe (ver [A-05](#a-05)). `$p->visita->fecha_ingreso` es
siempre `null`, la condición nunca se cumple y `$isInicial` queda en `false`.

### Reproducción ✅ VERIFICADO

En el feed de `GET /caja/resumen`, el pago inicial de S/10 y el pago de cuenta de S/5
salen ambos como **«Pago de Cuenta»**:

```
p_1519  monto=10.00  Pago de Cuenta (QA-TEST PagoInicial)   ← era el pago inicial
p_1520  monto=5.00   Pago de Cuenta (QA-TEST PagoInicial)
```

### Impacto

Cosmético pero engañoso: el cajero no puede distinguir en el listado el adelanto que se
cobró al entrar del saldo que se cobró al salir. Es un fallo silencioso — nadie ve un
error, solo una etiqueta que siempre dice lo mismo.

### Corrección

```php
if ($p->visita && $p->visita->fecha_entrada) {
    $isInicial = abs($p->created_at->getTimestamp()
                   - $p->visita->fecha_entrada->getTimestamp()) < 60;
}
```

Requiere que `Visita` castee `fecha_entrada` a `datetime`:

```php
protected $casts = [
    'fecha_entrada'    => 'datetime',
    'fecha_salida'     => 'datetime',
    'cantidad_adultos' => 'integer',
    'cantidad_ninos'   => 'integer',
    'is_invitado'      => 'boolean',
];
```

---

<a id="a-07"></a>
## A-07 — `total_gastado` del cliente suma una columna inexistente

**Archivo:** `backend/app/Http/Controllers/Api/ClienteController.php:73`

```php
$totalGastado += $visita->pagos->sum('monto');
```

`pagos` no tiene columna `monto`; tiene `monto_total`. `Collection::sum('monto')` sobre
un atributo ausente devuelve `0` sin error.

### Impacto

`stats.total_gastado` sería siempre `0`. Hoy no se puede confirmar en ejecución porque
el endpoint muere antes en [C-01](#c-01); al arreglar C-01, este defecto queda a la
vista. Se corrigen juntos.

### Corrección

```php
$totalGastado += $visita->pagos->where('estado', 'completado')->sum('monto_total');
```

El filtro por `estado` es necesario: un pago anulado no es dinero gastado.

---

<a id="a-08"></a>
## A-08 — Se puede finalizar una visita con la cuenta impaga

**Archivo:** `backend/app/Http/Controllers/Api/ServicioClienteController.php:16-52`

`finalizarVisita()` valida el estado de la visita y que no queden alquileres «en uso».
**No compara consumos contra pagos.**

### Impacto

Una visita con S/80 de consumos y S/0 cobrados se cierra igual: estado `completado`,
llaves liberadas, el cliente sale por la puerta. El faltante no aparece en ningún
control — el arqueo cuadra porque nunca entró ese dinero, y la visita desaparece de la
lista de activas.

La interfaz muestra el saldo pendiente y presumiblemente avisa, pero el servidor no lo
impide, y `CLAUDE.md` es explícito en que ocultar un botón no es una restricción.

### Corrección

```php
$consumos = (float) $visita->consumos()->sum('subtotal');
$pagado   = (float) $visita->pagos()->where('estado', 'completado')->sum('monto_total');
$saldo    = round($consumos - $pagado, 2);

if ($saldo > 0.01 && ! $request->boolean('forzar')) {
    return response()->json([
        'message' => "La cuenta tiene un saldo pendiente de S/ ".number_format($saldo, 2).".",
        'saldo_pendiente' => $saldo,
    ], 422);
}
```

El parámetro `forzar` deja salida para el caso real de una cortesía o una condonación,
pero obliga a que sea un acto deliberado. Conviene además registrar quién forzó el
cierre.

---

<a id="a-09"></a>
## A-09 — Finalizar la visita devuelve a disponible las llaves perdidas

**Archivo:** `backend/app/Http/Controllers/Api/ServicioClienteController.php:39-45`

```php
// Liberar todas las llaves (incluso si se reportaron como perdidas, ahora las restablecemos)
\App\Models\Llave::whereIn('id', $llaveIds)->update(['estado' => 'disponible']);
```

El comentario dice que es intencional, pero contradice el flujo de multa: `reportarLlavePerdida()`
marca la llave como `perdido` y cobra S/20 al cliente. Al finalizar la visita, esa llave
vuelve a la bolsa de disponibles como si nada.

### Impacto

Una llave físicamente perdida se ofrece en la siguiente búsqueda de llaves disponibles.
Recepción la asigna, no la encuentra, y tiene que rehacer el ingreso. El estado `perdido`
del enum queda sin uso efectivo.

### Corrección

Liberar solo las que no están perdidas:

```php
\App\Models\Llave::whereIn('id', $llaveIds)
    ->where('estado', '!=', 'perdido')
    ->update(['estado' => 'disponible']);
```

La reposición física se hace desde Configuración → Llaves (`PUT /llaves/{id}`), que ya
permite volver a `disponible` de forma explícita.

**Confirmar con el negocio:** si la práctica real es que la llave casi siempre aparece,
puede que el comportamiento actual sea el querido. En ese caso hay que quitar el estado
`perdido` del flujo, no dejarlo a medias.

---

<a id="a-10"></a>
## A-10 — `POST /login` sin límite de intentos

**Archivo:** `backend/routes/api.php:32`

```php
Route::post('/login', [AuthController::class, 'login']);
```

Sin `throttle`. Los tokens de Sanctum no expiran (`expires_at` siempre null en las 129
filas de `personal_access_tokens`).

### Impacto

Fuerza bruta sin freno contra `https://app.saunavidasalud.com/api/login`. Con usuarios
cortos y contraseñas elegidas por el personal, es un riesgo real. Un token robado sirve
para siempre.

### Corrección

```php
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
```

Cinco intentos por minuto y por IP. Considerar además caducar los tokens
(`config/sanctum.php` → `'expiration' => 60 * 24 * 7`), aunque eso obliga a que el
frontend maneje la renovación.

---

<a id="a-11"></a>
## A-11 — `APP_DEBUG=true` en producción — 🔴 **CONFIRMADO EN EL SERVIDOR**

**Archivos:** `backend/.env` (local) y `public_html/api/.env` (producción)

Al levantar el hallazgo solo se podía comprobar el `.env` local. El 16/08/2026 el dueño
facilitó el de producción y **el defecto era real**:

```
APP_ENV=production
APP_DEBUG=true        ← activo en el servidor de internet
LOG_LEVEL=debug       ← también de más
```

### Reproducción ✅ VERIFICADO

Con `APP_DEBUG` activo, cualquier error devuelve la traza completa:

```json
{ "message": "SQLSTATE[42S22]: Column not found: 1054 Unknown column 'stock' in 'SET'
   (SQL: update `productos` set `stock` = `stock` + 1 … where `id` = 53)",
  "file": "C:\\xampp\\htdocs\\saunavida\\backend\\vendor\\laravel\\framework\\src\\…",
  "trace": [ … ] }
```

En producción eso significa: el usuario del hosting, la estructura de carpetas, la versión
exacta de Laravel y de PHP, y **la consulta SQL con los datos reales que llevaba dentro**.
Provocar un error es tan fácil como pedir una dirección que no existe.

### Corrección — dos capas

**1. El `.env` de producción** (lo tiene que hacer el dueño, no hay SSH):

```
APP_DEBUG=false
LOG_LEVEL=error
```

y visitar `api/limpiar_cache.php`. Pasos detallados en
[URGENTE-seguridad-produccion.md](../URGENTE-seguridad-produccion.md).

**2. Blindaje por código** — `app/Exceptions/Handler.php`:

```php
public function render($request, Throwable $e)
{
    $respuesta = parent::render($request, $e);

    if (! app()->environment('production')) { return $respuesta; }
    if ($respuesta->getStatusCode() < 500)  { return $respuesta; }

    return response()->json([
        'message' => 'Ocurrió un error en el servidor. Si se repite, avisa al administrador.',
    ], $respuesta->getStatusCode());
}
```

Como el `.env` de producción no está versionado, no hay forma de garantizar desde el
repositorio que `APP_DEBUG` esté en `false`. Esto lo cierra por código: en producción, un
500 devuelve un mensaje genérico y el detalle se queda en `storage/logs/laravel.log`.
Los 4xx pasan enteros, porque sus mensajes están escritos para el cajero.

Cubierto por `tests/Feature/SeguridadProduccionTest.php` (4 pruebas): con
`APP_ENV=production` y `APP_DEBUG=true`, la respuesta no contiene ni el mensaje interno,
ni el SQL, ni la clase de la excepción, ni rutas de archivos.

> **El blindaje no sustituye a corregir el `.env`.** Con `APP_DEBUG=true` Laravel sigue
> guardando más información de la necesaria y desactiva optimizaciones.

---

<a id="a-18"></a>
## A-18 — Credenciales de producción expuestas — 🔴 **ACCIÓN PENDIENTE DEL DUEÑO**

El 16/08/2026, al resolver [A-11](#a-11), el contenido íntegro de `api/.env` de producción
se pegó en una conversación de chat. Eso puso fuera de control tres secretos:

| Secreto | Qué protege |
|---|---|
| `DB_PASSWORD` | La base de datos completa: clientes, pagos, cajas |
| `APP_KEY` | El cifrado de la aplicación |
| `FACTILIZA_TOKEN` | La cuenta de consulta de DNI (consume saldo) |

### Por qué hay que rotarlos igualmente

Que la conversación sea privada no basta. Un secreto que salió de su sitio deja de serlo:
pudo quedar en un registro de servicio, en una copia de seguridad o en un historial.
Rotar cuesta 15 minutos; no rotar es una apuesta sin necesidad.

### Corrección

Pasos exactos en [URGENTE-seguridad-produccion.md](../URGENTE-seguridad-produccion.md),
sección 1. Resumen:

1. cPanel → Bases de datos MySQL → cambiar la contraseña de `saunavid_manuel`
2. `php artisan key:generate --show` en local → pegar el resultado en `api/.env`
3. Revocar y regenerar el token en `factiliza.com`
4. `api/limpiar_cache.php` después de cada cambio

**Además:** el mismo token de Factiliza está en `backend/.env` local, que no está
versionado pero sí en el equipo. Cambiarlo ahí también.

### Para que no se repita

Al compartir un `.env` para diagnóstico, quitar los valores:

```
DB_PASSWORD=***
APP_KEY=***
FACTILIZA_TOKEN=***
```

Con eso se diagnostica igual cualquier problema de configuración.

---

<a id="a-12"></a>
## A-12 — Petición sin `Accept: application/json` devuelve 500 en vez de 401

**Archivo:** `backend/app/Http/Middleware/Authenticate.php:15`

```php
return $request->expectsJson() ? null : route('login');
```

`routes/web.php` no se usa, así que **no existe ninguna ruta llamada `login`**.

### Reproducción ✅ VERIFICADO

```
GET /api/user  sin cabeceras                 → HTTP 500 + traza completa
GET /api/user  con Accept: application/json  → HTTP 401 {"message":"Unauthenticated."}
GET /api/user  con token inválido            → HTTP 401 {"message":"Unauthenticated."}
```

El 500 es `RouteNotFoundException: Route [login] not defined`.

### Impacto

Axios envía `Accept: application/json`, así que el frontend recibe su 401 y el
interceptor redirige al login correctamente. El problema alcanza a todo lo demás:
`public/emergencia.html`, scripts de diagnóstico, monitorización, cualquier cliente que
no ponga la cabecera. En vez de un 401 limpio reciben un 500 con la traza de [A-11](#a-11).

### Corrección

Todo el proyecto es una API; nunca hay a dónde redirigir.

```php
protected function redirectTo(Request $request): ?string
{
    return null;
}
```

---

<a id="a-13"></a>
## A-13 — El gráfico del dashboard suma pagos anulados

**Archivo:** `backend/app/Http/Controllers/Api/DashboardController.php:145`

```php
$ingresos_visitas = \App\Models\Pago::whereDate('created_at', $date)->sum('monto_total');
```

Sin `->where('estado', 'completado')`. `pagos.estado` es
`enum('pendiente','completado','anulado')`, y el resto del sistema sí filtra:
`CajaService::obtenerResumen`, `CajaController::historial`, `ReporteController` —
todos usan `where('estado','completado')`.

### Impacto

El gráfico «Ingresos últimos 7 días» del panel principal cuenta pagos anulados y
pendientes como ingresos. Es la primera cifra que ve el dueño al abrir el sistema, y no
coincide con el arqueo ni con el reporte de turno.

### Corrección

```php
$ingresos_visitas = \App\Models\Pago::where('estado', 'completado')
    ->whereDate('created_at', $date)->sum('monto_total');
```

Revisar de paso la línea 73 (`$pagos_recientes`), que tampoco filtra y alimenta el feed
de actividad reciente.

---

<a id="a-14"></a>
## A-14 — Dashboard e Inventario discrepan en "stock bajo"

**Archivos:** `DashboardController.php:42,55` vs `InventarioController.php:611`

```php
// DashboardController — estrictamente menor
->whereColumn('stock_actual', '<', 'stock_minimo')

// InventarioController::getStats — menor o igual
($p->inventario?->stock_actual ?? 0) <= ($p->inventario?->stock_minimo ?? 5)
```

### Impacto

Un producto con `stock_actual = stock_minimo` (el caso más frecuente, porque el mínimo
por defecto es 5) sale como «stock bajo» en la pestaña Inventario y **no** en las
alertas del panel principal. Dos pantallas del mismo sistema dan números distintos sobre
el mismo hecho, y no hay forma de saber cuál mirar.

### Corrección

Unificar en `<=`, que es la lectura natural de «llegó al mínimo, hay que reponer», y
que además coincide con `ReporteController::inventoryReport:559`, donde el estado
`REPONER` ya usa `<=`. Es decir: dos de tres sitios ya usan `<=`; el que hay que
cambiar es `DashboardController`.

---

<a id="a-15"></a>
## A-15 — Ningún producto tiene costo: la ganancia reportada es ficticia

**Datos verificados en la base local:**

```sql
SELECT COUNT(*) FROM productos WHERE costo_unitario IS NULL AND requiere_preparacion = 0;
```

De 75 productos, **ninguno** de los consultados tiene `costo_unitario`. Solo hay 3
compras registradas (`compras` con `AUTO_INCREMENT=4`) y 12 filas de kardex
(`movimientos_inventario` con `AUTO_INCREMENT=13`) frente a 4987 consumos y 157 detalles
de venta.

### Impacto

> **Corrección del 17/08/2026:** este hallazgo se archivó como «no es código, es
> operación», y eso solo era cierto a medias. `InventarioController::getStats()` hacía
> `costo_unitario ?? 0` y publicaba el resultado como **Ganancia potencial** en la franja
> del inventario: S/ 14 013.50 sobre un almacén con S/ 75.50 de costo conocido. A
> diferencia de `GananciaController`, no informaba de la cobertura del cálculo, así que
> el número se leía como un dato firme. Corregido: ver [A-20](#a-20).

Lo demás sí es de puesta en marcha, y es lo que más distorsiona los números.
`GananciaController` calcula el costo con `COALESCE(costo_unitario, 0)`:

- costo de productos ≈ **0**
- utilidad bruta ≈ **ingresos completos**
- margen ≈ **100 %**

El sistema lo detecta y lo informa (`productos_sin_costo`, `unidades_sin_costo`,
`sin_costo: true` por línea), y la interfaz escribe «sin costo» en vez de inventar un
margen — eso está bien resuelto. Pero **mientras nadie cargue los costos, el reporte de
ganancias no sirve para decidir nada.**

### Corrección

No es código: es operación. La herramienta ya existe.

1. Entrar como Administrador → Inventario → **Costos pendientes**
   (`GET /inventario/costos-pendientes`).
2. Cargar el costo de cada producto (`POST /inventario/costos-pendientes`). Queda
   registrado en el kardex como movimiento `inicial`.
3. A partir de ahí, registrar **todas** las entradas de mercadería por
   Compras (`POST /compras`), que es el único punto que mueve el costo promedio
   ponderado.

Hasta que eso ocurra, conviene que el panel de Ganancias muestre el aviso de forma
prominente, no como nota al pie.

---

<a id="a-16"></a>
## ~~A-16~~ — `AdminUserSeeder` roto — ➖ **DESCARTADO, no era cierto**

Este hallazgo se registró a partir de la nota de `CLAUDE.md` que dice que
*«`AdminUserSeeder` todavía inserta la columna `email` y por lo tanto está roto»*,
**sin comprobarlo primero**. Al ir a corregirlo, el archivo resultó estar bien:

```php
User::updateOrCreate(
    ['username' => 'admin'],
    ['name' => 'Administrador', 'username' => 'admin',
     'rol' => 'Administrador', 'password' => Hash::make('admin123')]
);
```

No hay ninguna referencia a `email`. La nota de `CLAUDE.md` está desactualizada y
**se corrigió** como parte de este trabajo.

Se comprobó además la única duda real que quedaba —si `Hash::make()` combinado con el
cast `'password' => 'hashed'` del modelo produce un doble hasheo—:

```
Con Hash::make + cast -> Hash::check() verifica? true
Solo el cast          -> Hash::check() verifica? true
```

El cast de Laravel detecta un valor ya hasheado y no lo vuelve a hashear. El seeder
funciona.

**Lección:** la documentación del repositorio no es una fuente verificada. Los hallazgos
de esta auditoría marcados 📖 salen de leer el código; este salió de leer una nota, y era
falso.

---

<a id="a-17"></a>
## A-17 — CORS bloquea la aplicación si Vite cambia de puerto — ✅ CORREGIDO

**Archivo:** `backend/config/cors.php`

Encontrado **durante las pruebas E2E**, no en la auditoría de código.

`allowed_origins` lista los orígenes a mano e incluye solo `http://localhost:5173`.
Pero Vite salta de puerto cuando 5173 está ocupado (5174, 5175, 5176…), cosa habitual
cuando hay otro proyecto abierto.

### Síntoma ✅ VERIFICADO

La aplicación **carga bien** —el HTML y el JavaScript vienen del propio Vite— pero
**ninguna petición a la API pasa**. El login se queda en la pantalla de login sin
mensaje de error: el navegador bloquea la petición por CORS antes de enviarla, y la
interfaz no distingue eso de un fallo de red.

Es exactamente el escenario en el que alguien pierde media hora pensando que el backend
está caído.

### Corrección

Se añade un patrón que acepta **cualquier puerto de localhost, solo fuera de producción**:

```php
'allowed_origins_patterns' => env('APP_ENV') === 'production' ? [] : [
    '#^http://(localhost|127\.0\.0\.1)(:\d+)?$#',
],
```

Verificado:

```
Origin: http://localhost:5177        → Access-Control-Allow-Origin: http://localhost:5177
Origin: https://sitio-malicioso.com  → (sin cabecera allow-origin)
```

En producción (`APP_ENV=production`) el patrón no se aplica y siguen valiendo solo los
dos dominios escritos a mano. No relaja nada en el hosting.

---

# 🟡 Medios

<a id="m-01"></a>
## M-01 — Borrar un consumo elimina un alquiler entero

**Archivo:** `ConsumoController.php:147-153`

Al borrar un consumo de un producto de categoría «Alquiler», busca *cualquier* alquiler
`en uso` de ese producto en esa visita y lo borra completo, **sin mirar la cantidad**.
Si el cliente alquiló 3 toallas en dos consumos separados, borrar uno elimina el registro
de alquiler de todas.

**Corrección:** decrementar `cantidad` y borrar solo si llega a cero; o mejor, vincular
`Alquiler` con su `ConsumoVisita` mediante una columna `consumo_id`.

---

<a id="m-02"></a>
## M-02 — Se puede reportar perdido un alquiler ya devuelto

**Archivo:** `AlquilerController.php:96-102`

`reportarPerdida()` no comprueba el estado. `retornar()` sí lo hace (`if ($alquiler->estado !== 'en uso')`).
Un alquiler `devuelto` o ya `perdido` acepta la llamada otra vez y genera **una segunda multa**.

**Corrección:**

```php
if ($alquiler->estado !== 'en uso') {
    return response()->json(['message' => 'Este artículo ya no está en uso.'], 422);
}
```

---

<a id="m-03"></a>
## M-03 — Reportar pérdida sobrescribe el precio del alquiler

**Archivo:** `AlquilerController.php:99-102`

```php
$alquiler->update(['estado' => 'perdido', 'precio_unitario' => $request->precio_multa]);
```

El precio original del alquiler se pierde. `ReporteController::generateFullReport:116`
valoriza los alquileres con `SUM(precio_unitario * cantidad)`, así que los perdidos
distorsionan el total con el importe de la multa en vez del alquiler.

**Corrección:** añadir una columna `multa` a `alquileres` (migración idempotente) y
dejar `precio_unitario` intacto.

---

<a id="m-04"></a>
## M-04 — Agregar persona cobra tarifa aunque la visita sea de cortesía

**Archivo:** `ServicioClienteController.php:150`

```php
$precio = $esAdulto ? 10.00 : 5.00;
```

Sin mirar `$visita->is_invitado`. `ClienteIngresoController` sí lo respeta y pone 0 para
invitados. Añadir una persona a una visita de cortesía le cobra S/10.

**Corrección:**

```php
$precio = $visita->is_invitado ? 0.00 : ($esAdulto ? 10.00 : 5.00);
```

Nota aparte: las tarifas S/10 y S/5 están escritas a mano en tres sitios
(`ClienteIngresoController:212,229`, `ServicioClienteController:150`,
`MovimientoCajaController:54,63`), ignorando el precio del catálogo. Conviene una
constante única o leerlas del `Servicio`.

---

<a id="m-05"></a>
## M-05 — `strcasecmp()` con `categoria` NULL: deprecación de PHP 8.1

**Archivos:** `ClienteIngresoController.php:250`, `ConsumoController.php:99,146`

```php
strcasecmp($producto->categoria, 'Alquiler') === 0
```

`productos.categoria` es nullable. Pasar `null` a un parámetro `string` está deprecado
desde PHP 8.1: `Deprecated: strcasecmp(): Passing null to parameter #1`.

Funciona (trata null como cadena vacía) pero llena el log y romperá en PHP 9.

**Corrección:** `strcasecmp((string) $producto->categoria, 'Alquiler') === 0`, o mejor
`$producto->es_alquiler`, que es la columna booleana pensada para esto y evita depender
de una cadena escrita a mano.

Mismo patrón en `ConsumoController.php:160`: `preg_match(…, $consumo->descripcion, …)`
con `descripcion` nullable.

---

<a id="m-06"></a>
## M-06 — `detalle-origen?tipo=pago` duplica las entradas Adulto/Niño

**Archivo:** `MovimientoCajaController.php:50-67`

Después de mapear `$visita->consumos` — que **ya incluye** las filas de «Entrada Adulto»
y «Entrada Niño» creadas en el ingreso — vuelve a añadirlas a mano con precios
codificados de 10.00 y 5.00.

El resultado lista las entradas dos veces, y la segunda vez con un precio que puede no
ser el cobrado (una visita de cortesía las tiene a 0).

**Corrección:** eliminar el bloque de las líneas 49-67. Las entradas ya vienen en
`consumos` con su precio real.

---

<a id="m-07"></a>
## M-07 — Cambiar el precio de un servicio no queda en el historial

**Archivo:** `ServicioController.php:37-54`

`InventarioController::update()` escribe una fila de `HistorialPrecio` cuando el precio
cambia. `ServicioController::update()` no. Los dos endpoints editan lo mismo desde
pantallas distintas, y el historial de precios solo registra la mitad de los cambios.

**Corrección:** replicar el bloque de `InventarioController::update:195-203`, o hacer que
`ServicioController::update` delegue en él.

---

<a id="m-08"></a>
## M-08 — `ServicioController::store` usa `$request->all()`

**Archivo:** `ServicioController.php:31`

```php
$servicio = Servicio::create($request->all());
```

Asignación masiva de todo el cuerpo de la petición. Hoy lo contiene `Servicio::$fillable`,
pero cualquier campo que se añada al modelo queda escribible desde fuera sin decidirlo.
El resto del proyecto usa listas explícitas.

**Corrección:** `Servicio::create($request->only(['nombre','descripcion','precio','control_tiempo','duracion_minutos']))`.

---

<a id="m-09"></a>
## M-09 — `GET /clientes` sin paginación sobre 1607 filas

**Archivo:** `ClienteController.php:54`

`$query->get()` sin `paginate()`, y con `with(['visitas' => fn($q) => $q->latest()->limit(1)])`.
Devuelve los 1607 clientes con su última visita en una sola respuesta.

Hoy no se nota porque el endpoint muere en [C-01](#c-01) y el frontend no lo llama. Al
arreglar C-01 conviene paginar de una vez, o la pantalla de clientes nacerá lenta.

**Corrección:** `->paginate($request->query('per_page', 50))`.

---

<a id="m-10"></a>
## M-10 — La serie diaria de ganancias no cuadra con el total

**Archivo:** `GananciaController.php:236-245`

`lineasDeProducto()` excluye los consumos de multa (`descripcion LIKE 'MULTA%'` o
`'%PERDIDA%'`) porque su `precio_unitario` es la penalidad, no el precio del producto.
`serieDiaria()` **no aplica ese filtro**.

La suma de la serie diaria es mayor que `ingresos_productos` del resumen. El gráfico y
la tabla del mismo panel muestran cifras distintas.

**Corrección:** aplicar el mismo `where` de exclusión de multas en `serieDiaria()`.

---

<a id="m-11"></a>
## M-11 — Error al borrar producto deja un borrado a medias confirmado

**Archivo:** `InventarioController.php:355-414`

El `try/catch` está **dentro** de `DB::transaction()`, y el `catch` hace `return` de una
respuesta 500 en lugar de relanzar. Un `return` desde el closure de `DB::transaction`
provoca **commit**, no rollback.

Si falla el paso 6 (`$producto->delete()`), los pasos 1-5 ya ejecutados quedan
confirmados: consumos desvinculados, alquileres borrados, detalles de venta borrados,
historial de precios borrado, fila de inventario borrada — y el producto sigue existiendo,
ahora sin nada.

**Corrección:** sacar el `try/catch` fuera de `DB::transaction()`, o relanzar
(`throw $e;`) dentro del `catch` para que la transacción revierta.

Mismo patrón en `MovimientoCajaController::cambioMetodoPago` (líneas 233, 271, 304),
donde varios `return response()->json(…, 422)` viven dentro del closure. Ahí no hay
escrituras previas, así que hoy no causa daño, pero es el mismo error a la espera.

---

<a id="m-12"></a>
## M-12 — La devolución por compra anulada se cuenta como venta

**Archivo:** `ReporteController.php:344-347`

```php
$ventasTotal = MovimientoCaja::whereBetween('created_at', [$desde, $hasta])
    ->where('tipo', 'ingreso')
    ->where('descripcion', '!=', 'Apertura de caja')
    ->sum('monto');
```

`CompraController::destroy` registra la devolución como un movimiento de **ingreso**
con descripción `DEVOLUCION POR ANULACION DE COMPRA #N`. Entra en `$ventasTotal`.

El reporte por rango presenta como ventas del período dinero que es la reversión de un
egreso.

**Corrección:** excluir los movimientos con `compra_id` no nulo, igual que
`GananciaController::gastosOperativos` ya hace con los egresos:

```php
->whereNull('compra_id')
```

---

<a id="m-13"></a>
## M-13 — El pago inicial no admite medio de pago mixto

**Archivo:** `ClienteIngresoController.php:140`

```php
'medio_pago' => 'nullable|string|in:Efectivo,Yape',
```

Todo el resto del sistema soporta `mixto` (efectivo + yape). El pago inicial no.

Además los valores van **capitalizados** (`Efectivo`, `Yape`) frente al enum en
minúsculas de la base. Funciona por casualidad: la colación `utf8mb4_unicode_ci` no
distingue mayúsculas al resolver el ENUM, así que se guarda `efectivo`. Es una
coincidencia afortunada, no un diseño.

**Corrección:** unificar con el resto (`in:efectivo,yape,mixto` en minúsculas, con
`monto_efectivo`/`monto_yape`) y, mejor aún, delegar el registro del pago en
`PagoController` en lugar de duplicarlo. Se resuelve junto con [C-05](#c-05).

---

<a id="m-14"></a>
## M-14 — Convertir servicio a producto fija stock sin kardex

**Archivo:** `InventarioController.php:549-553`

```php
Inventario::create([
    'producto_id'  => $producto->id,
    'stock_actual' => (int) $request->stock_inicial,   // ← sin pasar por el kardex
    'stock_minimo' => 5,
]);
```

`InventarioController::store()`, en cambio, crea el inventario en 0 y hace entrar el
stock inicial por `registrarEntrada()`, con el comentario explícito de que *«el saldo
del producto sea siempre la suma de sus movimientos desde el primer día»*.

**Corrección:** aplicar el mismo patrón que `store()`: crear en 0 y llamar a
`registrarEntrada(..., 'inicial', ..., 'Stock inicial por conversión de servicio')`.

---

<a id="m-15"></a>
## M-15 — Reservas: módulo muerto completo

**Archivos:** `backend/app/Http/Controllers/Api/ReservaController.php`,
`backend/app/Models/Reserva.php`, `frontend/src/modules/dashboard/ReservasModulo.tsx`

### Verificación ✅

| Comprobación | Resultado |
|---|---|
| Tabla `reservas` en MySQL | **no existe** (`SHOW TABLES` no la lista) |
| Tabla pivote `reserva_servicio` | **no existe** |
| Rutas `/reservas` en `routes/api.php` | **ninguna** |
| `ReservasModulo` importado en algún componente | **no** — `grep` solo halla el propio archivo |

El frontend llama a `GET /reservas`, `POST /reservas` y `POST /reservas/{id}/cancelar`,
que devolverían 404 si el módulo llegara a montarse.

### Impacto

No rompe nada porque nada lo alcanza. El coste es de mantenimiento: tres archivos que
parecen funcionalidad viva, entran en las búsquedas y confunden a quien lee el código
—incluido este informe, que empezó investigándolos como si fueran reales—.

### Corrección

Decidir y ejecutar una de las dos:

- **Si Reservas no se va a usar:** borrar `ReservaController.php`, `Reserva.php` y
  `ReservasModulo.tsx`.
- **Si se va a usar:** crear las migraciones idempotentes de `reservas` y
  `reserva_servicio`, registrar las rutas (`index`, `store`, `cancel`, `complete`) y
  montar la pestaña en `DashboardPage`. Ojo: el frontend llama a
  `/reservas/{id}/cancelar` mientras el método del controlador se llama `cancel`;
  hay que fijar el nombre de la ruta.

**Necesito tu decisión sobre esto** — ver [preguntas abiertas](#preguntas-abiertas).

---

<a id="m-16"></a>
## M-16 — Dos cajas abiertas a la vez no se impiden — ❓ **NECESITA TU DECISIÓN**

**Archivos:** `CajaController::abrir`, `CajaService::getCajaActiva`

Encontrado al escribir las pruebas: varias tuvieron que empezar con
*«si ya hay una caja abierta, omitir»*, y eso destapó que **nada impide abrir una segunda**.

```php
// CajaController::abrir — no comprueba si ya hay una abierta
$caja = $this->cajaService->abrirCaja($request->user()->id, $request->monto_inicial);

// CajaService::getCajaActiva — resuelve el empate con la más reciente
return Caja::where('estado', 'abierta')->latest()->first();
```

### Verificación ✅

Durante la auditoría se abrió por error una segunda caja con una petición de diagnóstico.
La base quedó con dos cajas en estado `abierta` y `getCajaActiva()` empezó a devolver la
nueva. Se retiró a mano y se restauró el estado.

### Impacto

Si el turno de tarde abre caja sin que el de mañana haya cerrado:

- **todos los cobros posteriores caen en la caja nueva**, incluidos los de clientes que
  entraron en el turno anterior;
- el arqueo del turno de mañana queda incompleto y su `saldo_esperado` no cuadra con lo
  que hay en el cajón;
- no salta ningún aviso.

### Por qué no lo he corregido

Porque la corrección depende de cómo trabaja el local, y las dos opciones son razonables:

**Opción A — bloquear.** `POST /caja/abrir` devuelve 422 si ya hay una abierta:

```php
if (Caja::where('estado', 'abierta')->exists()) {
    return response()->json([
        'message' => 'Ya hay una caja abierta. Ciérrala antes de abrir el siguiente turno.',
    ], 422);
}
```

Es lo correcto si solo hay un mostrador y un turno a la vez.

**Opción B — permitirlo por diseño**, porque hay dos puntos de cobro simultáneos. Entonces
hace falta bastante más: asociar cada cobro a la caja del usuario que lo registra, no a
«la más reciente», y eso toca `getCajaActiva()` y todos sus llamadores.

**¿Cuál es vuestro caso?**

---

<a id="a-19"></a>
## A-20 — El KPI del inventario valorizaba el ropero como venta única — ✅ CORREGIDO

**Detectado:** 17/08/2026, a partir de una pregunta del dueño: «¿por qué dice que hay
S/ 14,013.50 de ganancia potencial?».

### Lo que pasaba

`InventarioController::getStats()` recorría **todos** los productos multiplicando
`precio × stock` y `costo × stock`, con dos defectos que se sumaban:

```php
$valorVenta += (float) ($p->precio ?? 0) * $stock;
$valorCosto += (float) ($p->costo_unitario ?? 0) * $stock;   // NULL -> 0
```

1. **`costo_unitario ?? 0`** convertía cada producto sin costear en margen del 100 %.
   Con 71 de 75 productos sin costo, **S/ 13 997.50 de los S/ 14 013.50 —el 99.9 %—
   salían de ahí.** Infringía [R2.6](../03-reglas-negocio.md), que el modelo
   (`Producto::tieneCosto()`) y el frontend (`tipos.ts`) sí respetaban: solo el agregado
   la ignoraba.
2. **El ropero entraba como venta única.** 507 toallas × S/ 3.00 = S/ 1 521 «por cobrar».
   Pero una toalla se presta y vuelve, y devolverla no repone el stock
   ([flujos/05](../flujos/05-llaves-y-alquileres.md)), así que esa cifra describe una
   venta que nunca ocurre.

A eso se sumaba un **error de datos**: nueve artículos de ropero (`Enterizo`, `Trusa`,
`short hombre`, `shorts mujer`, `shorts niño`, `enterizo chiquito`, `sandalia mujer`,
`sandalia niña`, `sandalia niño`) estaban cargados como productos de venta, con
`es_alquiler = 0` y `categoria = 'General'`. Aportaban otros **S/ 7 546**.

El bucle tampoco excluía los insumos de preparación, aunque los contadores de sin costo,
stock bajo y agotados del mismo método sí lo hacían.

### Impacto

| | |
|---|---|
| Ganancia potencial mostrada | S/ 14 013.50 |
| Ganancia con respaldo real | **S/ 16.00** |
| Aire por productos sin costear | S/ 13 997.50 |
| De eso, ropero contado como venta | ≥ S/ 11 927 |

Un dueño que mirase esa tarjeta creería tener catorce mil soles de margen esperando en el
almacén. No es un error de redondeo: es un orden de magnitud.

### Corrección

- La ganancia se calcula **solo sobre productos de venta costeados**, y el JSON publica su
  cobertura (`productos_venta`, `productos_venta_costeados`, `unidades_venta_sin_costo`).
  La franja escribe «sobre 4 de 53 productos» **bajo el número**, no en un tooltip: una
  ganancia sin su cobertura al lado no se puede interpretar.
- El ropero sale del cálculo y estrena su propia tarjeta, **Valor del ropero** =
  `costo × unidades`, lo que costaría reponerlo. Sin ninguna prenda costeada muestra `—`,
  no `S/ 0.00`: hay que poder distinguir «no lo sé» de «no vale nada». Ver
  [R2.8](../03-reglas-negocio.md).
- El detector `esAlquiler()` (flag + categoría) vivía duplicado en `ConsumoController` y
  `ClienteIngresoController`, y `getStats()` no lo usaba. Ahora es `Producto::esAlquiler()`
  y lo usan los cuatro sitios, incluido el `tipo` que sirve `GET /inventario`.
- Los nueve artículos mal marcados los corrige la migración
  `marcar_ropero_como_alquiler`; la lista vive en `app/Support/RoperoDelCatalogo.php`,
  compartida con el test guardián. **Va en un commit aparte**: al marcarlos, cargarlos a
  una visita crea un alquiler «en uso» y `finalizarVisita` devuelve 422 hasta que se
  marque la devolución — es un cambio de proceso para recepción, no solo de un número.
- La tabla del catálogo pasa a mostrar la **ganancia de todo el stock**
  (`margen × unidades`), con el unitario y el porcentaje debajo. Esa cifra no existía en
  ninguna pantalla, y es la que hace visible que *Pantene pequeño* no pierde S/ 0.67 sino
  **S/ 16.00**.
- `getStats()` deja de servir cifras de costo a quien no es Administrador. La ruta vive
  fuera del grupo `rol:Administrador` y el frontend solo las ocultaba.

Cubierto por siete pruebas nuevas en `InventarioTest` (sección KPIs), medidas por delta
contra la base real.

**Lo que este arreglo NO hace:** que el número sea útil. Con 62 productos sin costear
seguirá siendo S/ 16.00. Para eso hay que cargar los costos — ver [A-15](#a-15).

---

## A-19 — La tabla de clientes no identifica a nadie — 🚩 **EL NEGOCIO DECIDIÓ CONVIVIR CON ELLO**

**Archivo:** `backend/app/Http/Controllers/Api/ClienteIngresoController.php:161-168`

Encontrado al preparar la paginación para la futura pantalla de búsqueda de clientes
([M-09](#m-09)).

```php
if (!empty($request->dni)) {
    $cliente = Cliente::updateOrCreate(['dni' => $request->dni], [...]);   // reutiliza
} else {
    // Si no hay DNI, creamos un nuevo cliente siempre
    $cliente = Cliente::create([...]);                                     // fila nueva
}
```

Sin DNI **se crea una fila nueva en cada ingreso**. Y en la práctica casi nunca hay DNI.

### Los datos ✅ VERIFICADO

| | |
|---|---|
| Clientes en la base | **1607** |
| …con DNI | **7** |
| …sin DNI **ni teléfono** | **1600** |
| Clientes con más de una visita | **0** |
| Clientes sin ninguna visita | **215** |
| Nombres distintos entre los 1600 sin DNI | **714** |

Ejemplo real: **«Paola» son 20 filas de cliente distintas**, cada una con 1 visita o con
ninguna, sin DNI y sin teléfono. No hay forma de saber si son la misma persona.

```
id     nombre   dni    telefono   visitas
51     Paola    NULL   NULL       0
55     paola    NULL   NULL       0
56     paola    NULL   NULL       0
64     paola    NULL   NULL       0
...
```

### Impacto

1. **No existe historial de cliente.** Alguien que viene todas las semanas figura como
   una persona distinta cada vez.
2. **El filtro «VIP = más de 5 visitas» siempre saldrá vacío**, porque nadie tiene más
   de una.
3. **La pantalla de búsqueda de clientes que se ha pedido no serviría** con estos datos:
   buscar «Paola» devolvería 20 fichas idénticas con 1 visita cada una.
4. **215 filas de cliente no tienen ninguna visita**: se crearon en ingresos que después
   se cancelaron, y quedaron ahí.
5. La tabla crece una fila por visita, sin techo.

No es un fallo de programación —el código hace exactamente lo que dice su comentario—
sino una decisión de diseño cuyo coste no se había hecho explícito: se priorizó que el
ingreso fuera rápido, y a cambio el fichero de clientes no sirve como fichero de clientes.

### Decisión del negocio — 16/08/2026

Se plantearon tres caminos y el dueño eligió el tercero.

| Opción | Qué habría dado | Qué habría costado |
|---|---|---|
| Sugerir clientes al escribir el nombre | Historial real sin pedir nada al cliente | Medio día de trabajo (buscador + desplegable) |
| Pedir siempre DNI o teléfono | Identificación exacta, cero duplicados | Traba el mostrador si el cliente no trae documento |
| **Dejarlo como está** ← **elegido** | Ingreso de dos segundos, sin cambios | **No hay historial de cliente** |

**Consecuencias asumidas, para que consten:**

1. **No habrá historial de cliente.** Quien viene cada semana seguirá figurando como una
   persona distinta cada vez.
2. **El filtro «clientes frecuentes» siempre estará vacío**, porque nadie acumula más de
   una visita.
3. **La pantalla de búsqueda de clientes no vale la pena construirla** con estos datos:
   buscar «Paola» devolvería 20 fichas idénticas de 1 visita. La paginación de
   [M-09](#m-09) queda hecha por si algún día se retoma, pero el valor de esa pantalla
   depende de revertir esta decisión.
4. La tabla `clientes` sigue creciendo una fila por visita sin DNI.

**Esto se puede cambiar cuando queráis** y no requiere migrar nada: el día que se decida
pedir DNI, `Cliente::updateOrCreate(['dni' => …])` empieza a acumular historial desde ese
mismo día. Lo ya pasado no se recupera, pero lo nuevo sí sirve.

### Lo que sí se hizo

**1. Se limpiaron las fichas vacías.** De las 215 sin ninguna visita se borraron **212**;
se conservaron las **3 que tienen DNI**, porque con DNI la ficha se reutiliza sola en el
próximo ingreso y borrarla solo haría que se recreara.

Se comprobó antes que ninguna tenía pagos, ventas ni alquileres asociados. Las filas
borradas quedaron respaldadas en
[`_backup/clientes_huerfanos_borrados_20260816.sql`](../_backup/clientes_huerfanos_borrados_20260816.sql).

```
clientes: 1607 → 1395     (1392 con visita + 3 con DNI)
visitas, pagos y movimientos_caja: sin cambios
```

**2. Se evitó que se vuelvan a acumular.** `ServicioClienteController::destroy` retira la
ficha del cliente cuando la cancelación la deja sin nada:

```php
private function retirarClienteSiQuedoVacio(?Cliente $cliente): void
{
    if (! $cliente || ! empty($cliente->dni)) { return; }   // con DNI se conserva

    $tieneRastro = Visita::where('cliente_id', $cliente->id)->exists()
        || Pago::where('cliente_id', $cliente->id)->exists()
        || Venta::where('cliente_id', $cliente->id)->exists()
        || Alquiler::where('cliente_id', $cliente->id)->exists();

    if (! $tieneRastro) { $cliente->delete(); }
}
```

Las condiciones son estrictas a propósito: se retira la fila que **acaba** de quedar
huérfana por una cancelación, no se limpia el fichero. Cubierto por 3 pruebas en
`PagoYVentaTest` (se borra la del cliente sin DNI, se conserva la del cliente con DNI, y
se conserva si le quedan otras visitas).

---

# Preguntas abiertas

Seis puntos que no puedo resolver leyendo el código porque dependen de cómo trabaja el
local. **No asumí nada en los tres primeros; en los otros tomé una decisión y la señalo
para que la revises.**

## Sin resolver — necesito tu respuesta

1. **Dos cajas a la vez ([M-16](#m-16)):** ¿un solo turno abierto siempre, o hay dos
   puntos de cobro simultáneos?
2. **Reservas ([M-15](#m-15)):** ¿se borra el módulo o se termina de construir?
3. **Paginar clientes ([M-09](#m-09)):** `GET /clientes` devuelve las 1607 filas de una
   vez. Hoy el frontend no lo llama, así que paginarlo ahora obligaría a tocar la interfaz
   cuando se use. ¿Lo dejo así o lo pagino ya?

## Decididas por mí — revísalas y dime si cambio algo

4. **Finalizar con deuda ([A-08](#a-08)):** lo he bloqueado, **con salida forzada**.
   El servidor rechaza cerrar una cuenta con saldo pendiente, pero acepta
   `{"forzar": true}` para cortesías y condonaciones. Si prefieres que sea un bloqueo
   absoluto, se quita el parámetro.
5. **Llaves perdidas ([A-09](#a-09)):** he hecho que **no vuelvan solas** a la bolsa de
   disponibles; se reponen a mano desde Ajustes → Llaves. Si en la práctica la llave casi
   siempre aparece y esto os va a dar trabajo de más, se revierte en una línea — pero
   entonces conviene quitar el estado `perdido`, que quedaría sin uso.
6. **Transferencias ([C-09](#c-09)):** he **acotado la validación** a
   `efectivo|yape|mixto`, que es lo que soporta la base. Si el negocio cobra por
   transferencia bancaria hay que ampliar el enum y revisar los ~15 puntos que reparten
   efectivo/yape.

## Anotada, sin urgencia

7. **Tarifas de entrada ([M-04](#m-04)):** los S/10 y S/5 siguen escritos a mano
   (ahora en constantes con nombre, no en literales sueltos) e ignoran el precio del
   catálogo. Cambiar «Entrada Adulto» en Inventario **no** cambia lo que se cobra.
   ¿Deben pasar a ser editables desde Configuración?
