# Referencia de la API

**85 rutas** definidas en `backend/routes/api.php`.

- **Base local:** `http://localhost:8000/api`
- **Base producción:** `https://app.saunavidasalud.com/api`
- **Autenticación:** `Authorization: Bearer <token>` (Sanctum, sin expiración)
- **Cabecera obligatoria:** `Accept: application/json` — sin ella, un error de
  autenticación devuelve **500** en vez de 401
  ([A-12](errores/registro-de-errores.md#a-12))

## Convenciones de esta página

| Marca | Significado |
|---|---|
| 🔓 | Sin autenticación |
| 👤 | Cualquier usuario autenticado |
| 🔑 | Requiere rol Administrador (middleware `rol:Administrador`) |
| 🔒 | Requiere Administrador, comprobado dentro del controlador |
| 💰 | Exige caja abierta |
| ❌ | **Roto** — ver el registro de errores |
| 💀 | Definido pero el frontend no lo llama |

---

## Autenticación

| | Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|---|
| 🔓 | `POST` | `/login` | `username`, `password` | `access_token`, `token_type`, `user` |
| 👤 | `POST` | `/logout` | — | Borra el token actual |
| 👤 | `GET` | `/user` | — | El usuario del token |

`POST /login` **no tiene límite de intentos** ([A-10](errores/registro-de-errores.md#a-10)).
Credenciales incorrectas → 422 con `{"errors":{"username":["Las credenciales son incorrectas."]}}`.
Un usuario dado de baja (`deleted_at`) no puede entrar: `User` usa SoftDeletes y el
`where('username')` ya excluye los borrados.

---

## Caja

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/caja/estado` | `{abierta: bool, caja: {…}\|null}` |
| 👤 | `POST` | `/caja/abrir` | `monto_inicial` (numeric, min 0) |
| 👤 | `POST` | `/caja/cerrar` | `saldo_fisico` (requerido), `observaciones` |
| 👤 | `GET` | `/caja/balance` | Saldo en efectivo. **200 con `message` si no hay caja** |
| 👤 | `GET` | `/caja/resumen` | Desglose completo + feed de movimientos. 400 si no hay caja |
| 👤 | `GET` | `/caja/historial` | Todas las cajas con totales agregados |

### `POST /caja/abrir`

```json
{ "monto_inicial": 200 }
```

Crea la `Caja` y su movimiento «Apertura de caja» en efectivo.

> **No comprueba si ya hay una caja abierta.** Se pueden tener dos simultáneas;
> `getCajaActiva()` resuelve el empate con `->latest()->first()`, así que los cobros
> caen en la más reciente.

### `POST /caja/cerrar`

```json
{ "saldo_fisico": 1250.50, "observaciones": "Falta un billete de 10" }
```

Calcula `monto_final` (teórico), guarda `saldo_fisico` (contado) y
`diferencia = saldo_fisico − monto_final`. No valida que no queden visitas activas
ni cuentas impagas.

### `GET /caja/resumen`

```json
{
  "monto_inicial": 200,
  "ingresos_ventas": 1430.50,
  "num_ventas": 12,
  "egresos": 85,
  "saldo_esperado": 1545.50,
  "movimientos_recientes": [
    { "id": "m_1945", "real_id": 1945, "origen_tipo": "manual",
      "tipo": "ingreso", "monto": "10.00", "medio_pago": "efectivo",
      "cliente_nombre": null, "editable": true, "descripcion": "…" },
    { "id": "p_1519", "origen_tipo": "pago",  "editable": false, "…": "…" },
    { "id": "v_140",  "origen_tipo": "venta", "editable": false, "…": "…" }
  ],
  "desglose": { "efectivo": 1430.50, "digital": 320,
                "egresos_efectivo": 85, "efectivo_neto": 1345.50 },
  "yape_detalle": [ { "cliente": "…", "monto": 40, "hora": "18:32" } ]
}
```

Los `id` llevan prefijo según el origen: `m_` manual, `p_` pago, `v_` venta.
`editable: true` marca los movimientos manuales, los únicos que la interfaz deja tocar.

> ❌ **El pago inicial aparece dos veces** en `movimientos_recientes`, una de ellas con
> `editable: true` ([C-05](errores/registro-de-errores.md#c-05)).
> Y ningún pago se etiqueta nunca «Pago Inicial»
> ([A-06](errores/registro-de-errores.md#a-06)).

`yape_detalle` existe para que la dueña pueda cotejar contra su aplicación de Yape.

---

## Movimientos de caja

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤💀 | `GET` | `/movimientos` | Movimientos crudos de la caja activa |
| 👤 | `GET` | `/movimientos/detalle-origen` | `?tipo=pago\|venta&id=N` |
| 👤💰 | `POST` | `/movimientos` | Ingreso o egreso manual |
| 👤 | `PUT` | `/movimientos/cambio-metodo-pago` | ⚠️ **destructivo** |
| 👤 | `PUT` | `/movimientos/{id}` | Solo si la caja está abierta |
| 👤 | `DELETE` | `/movimientos/{id}` | Solo si la caja está abierta |

### `GET /movimientos/detalle-origen`

```
?tipo=pago&id=1519    → 200, lista de ítems de la cuenta
?tipo=venta&id=140    → ❌ 500
```

> ❌ Con `tipo=venta` **siempre falla** ([C-04](errores/registro-de-errores.md#c-04)):
> `Call to undefined relationship [servicio] on model [VentaDetalle]`.
> Con `tipo=pago` funciona, pero **duplica las entradas Adulto/Niño**
> ([M-06](errores/registro-de-errores.md#m-06)).

### `POST /movimientos`

```json
{ "monto": 50, "tipo": "egreso", "descripcion": "Compra de hielo",
  "medio_pago": "efectivo", "monto_efectivo": null, "monto_yape": null,
  "items_reajuste": [] }
```

Validación: `monto` **numeric sin mínimo** y `medio_pago` **string sin lista cerrada**
([A-04](errores/registro-de-errores.md#a-04)) — acepta montos negativos y medios de pago
que MySQL rechaza.

> ❌ Con `items_reajuste` no vacío **siempre falla** con
> `Unknown column 'stock'` ([C-03](errores/registro-de-errores.md#c-03)).
> La transacción revierte, así que no deja datos a medias, pero la función está muerta.

### `PUT /movimientos/{id}`

Valida `medio_pago` como `in:efectivo,yape,transferencia,mixto`.

> ❌ **`transferencia` no existe en el enum de la base**: enviarlo devuelve 500
> `Data truncated for column 'medio_pago'` ([C-09](errores/registro-de-errores.md#c-09)).

### `PUT /movimientos/cambio-metodo-pago`

```json
{ "origen_tipo": "pago", "origen_id": 1519, "medio_pago": "mixto",
  "monto_efectivo": 30, "monto_yape": 20 }
```

> ⚠️ **Este endpoint borra movimientos.** Localiza el movimiento del pago por
> descripción y una ventana de ±120 segundos, y borra todo lo demás que caiga dentro.
> Dos pagos separados por menos de dos minutos: actualiza el equivocado y **borra el
> otro** ([C-06](errores/registro-de-errores.md#c-06)).

### `DELETE /movimientos/{id}`

Solo comprueba que la caja esté abierta. **Permite borrar la apertura de caja y
movimientos enlazados a un pago o venta** ([A-03](errores/registro-de-errores.md#a-03)).

---

## Pagos

| | Método | Ruta |
|---|---|---|
| 👤💰 | `POST` | `/pagos` |

```json
{ "cliente_id": 42, "visita_id": 1662, "monto_total": 80,
  "medio_pago": "mixto", "monto_efectivo": 50, "monto_yape": 30 }
```

| Campo | Regla |
|---|---|
| `cliente_id` | requerido, `exists:clientes,id` |
| `monto_total` | requerido, numeric, min 0 — **permite 0** |
| `medio_pago` | requerido, `in:efectivo,yape,mixto` |
| `monto_efectivo` / `monto_yape` | requeridos si `medio_pago=mixto` |
| `visita_id` | opcional, `exists:visitas,id` |

Si es mixto, valida que `monto_efectivo + monto_yape = monto_total` (±0.01) → 422.
Sin caja abierta → 400.

**Crea el `Pago` y sus movimientos con `pago_id`.** Para mixto crea **dos** filas
(una `efectivo`, otra `yape`), no una fila `mixto`.

No valida que `monto_total` no supere la deuda de la visita, ni que la visita pertenezca
al cliente indicado. No cambia el estado de la visita.

**No existe ningún endpoint para anular un pago**, pese a que `pagos.estado` contempla
`anulado` y `ReporteController` lista las anulaciones del turno.

---

## Clientes e ingresos

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤💀 | `GET` | `/clientes` | ❌ **500 siempre** |
| 👤💀 | `GET` | `/clientes/{id}` | ❌ **500 siempre** |
| 👤 | `PUT` | `/clientes/{id}` | Funciona |
| 👤💀 | `DELETE` | `/clientes/{id}` | ⚠️ **destructivo** |
| 👤 | `GET` | `/clientes/buscar/{dni}` | Busca por DNI, por llave y en Factiliza |
| 👤 | `GET` | `/llaves/disponibles` | |
| 👤💰 | `POST` | `/ingresos` | El endpoint más importante del sistema |

> ❌ `GET /clientes` y `GET /clientes/{id}` devuelven **500** porque el modelo `Cliente`
> no tiene relación `visitas()` ([C-01](errores/registro-de-errores.md#c-01)).
> Afecta también a `?search=`, `?tipo=vip` y `?sort=frecuentes`.

### `GET /clientes/buscar/{identificador}`

Tres intentos en cascada:

1. **DNI local** → `{cliente, visita_activa, origen: "local"}`
2. **Número de llave** de una visita activa → `{cliente, visita_activa: true, origen: "llave"}`
3. **API Factiliza** (solo si el identificador tiene 8+ caracteres) →
   `{cliente: {dni, nombre, telefono:""}, visita_activa: false, origen: "api_externa"}`

Si nada da resultado → 404 `{"message":"Cliente no encontrado"}`.
Un fallo de Factiliza se traga con `try/catch` y se registra en el log; no rompe la
búsqueda.

### `POST /ingresos`

```json
{
  "dni": "12345678",
  "nombre": "Juan Pérez",
  "telefono": "987654321",
  "llaves_ids": [12, 13],
  "cantidad_adultos": 2,
  "cantidad_ninos": 1,
  "is_invitado": false,
  "is_solo_ducha": false,
  "monto_pago": 25,
  "medio_pago": "Efectivo",
  "consumos": [
    { "id": 20, "tipo": "producto", "cantidad": 2, "precio": 1.5 },
    { "id": 7,  "tipo": "servicio", "cantidad": 1, "precio": 15 }
  ]
}
```

| Campo | Regla |
|---|---|
| `nombre` | **requerido** |
| `cantidad_adultos` / `cantidad_ninos` | requeridos, integer, min 0 |
| `dni` | opcional. Con DNI hace `updateOrCreate`; sin DNI crea un cliente nuevo siempre |
| `llaves_ids[]` | opcional, `exists:llaves,id`. Se bloquean con `lockForUpdate` |
| `monto_pago` | opcional. Si > 0 registra el pago inicial |
| `medio_pago` | ⚠️ solo `Efectivo` o `Yape`, **capitalizados**, sin `mixto` ([M-13](errores/registro-de-errores.md#m-13)) |
| `is_solo_ducha` | si es `true`, **no** crea los cargos de entrada |
| `consumos[]` | **no está validado** — se lee con `$request->has('consumos')` |

Sin caja abierta → 422.

Los siete pasos que ejecuta dentro de una transacción:

1. Buscar o crear el cliente
2. Bloquear y validar las llaves
3. Crear la `Visita` — ⚠️ pasa 4 campos inexistentes que se descartan en silencio
   ([A-05](errores/registro-de-errores.md#a-05))
4. Vincular llaves y ponerlas `en uso`
5. Cargos de entrada con precio codificado (adulto 10, niño 5; 0 si `is_invitado`)
6. Consumos adicionales — ❌ **no descuenta stock ni congela costo**
   ([C-02](errores/registro-de-errores.md#c-02))
7. Pago inicial — ❌ **crea el movimiento sin `pago_id`**
   ([C-05](errores/registro-de-errores.md#c-05))

Respuesta **201** con `{message, cliente, visita}` (la visita con `llaves` y `consumos`).

> Si una llave dejó de estar disponible, lanza `\Exception` genérica dentro de la
> transacción → sale como **500**, no como un 422 legible.

---

## Visitas

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/visitas/activas` | Con sumas de consumos y pagos |
| 👤 | `GET` | `/visitas/finalizadas` | Últimas 50 |
| 👤 | `POST` | `/visitas/{id}/finalizar` | |
| 👤 | `POST` | `/visitas/{id}/llaves` | Sincroniza el conjunto de llaves |
| 👤 | `POST` | `/visitas/{id}/llaves/{llaveId}/perdida` | Marca perdida y cobra multa |
| 👤 | `POST` | `/visitas/{id}/personas` | `tipo: adulto\|nino` |
| 👤 | `POST` | `/visitas/{id}/personas/quitar` | `tipo: adulto\|nino` |
| 👤 | `DELETE` | `/visitas/{id}` | ⚠️ borra todo físicamente |

### `GET /visitas/activas`

Cada visita trae `consumos_sum_subtotal`, `pagos_sum_monto_total`,
`consumos_pendientes_count` y `total_personas` (atributo calculado).
El saldo pendiente es `consumos_sum_subtotal − pagos_sum_monto_total`.

⚠️ `pagos_sum_monto_total` **no filtra por `estado='completado'`**, así que un pago
anulado contaría como cobrado.

### `POST /visitas/{id}/finalizar`

Valida: visita activa (400) y sin alquileres `en uso` (422).

> ❌ **No valida la deuda**: una cuenta con saldo pendiente se cierra igual
> ([A-08](errores/registro-de-errores.md#a-08)).
> ⚠️ Devuelve a `disponible` **incluso las llaves marcadas `perdido`**
> ([A-09](errores/registro-de-errores.md#a-09)).

### `POST /visitas/{id}/personas`

Incrementa el contador y crea un consumo con precio codificado (10 / 5).
⚠️ **Ignora `is_invitado`**: cobra tarifa a una visita de cortesía
([M-04](errores/registro-de-errores.md#m-04)).

### `POST /visitas/{id}/llaves/{llaveId}/perdida`

```json
{ "precio_multa": 20 }
```

`precio_multa` **no está validado** (acepta negativos o texto). Por defecto 20.
Marca la llave `perdido` y crea el consumo `MULTA: LLAVE N° {n} PERDIDA` con
`servicio_id` del servicio «Multa Llave Perdida».

> ❌ Esa combinación de `servicio_id` + descripción hace que la multa **se cuente dos
> veces** en el reporte de ganancias ([C-11](errores/registro-de-errores.md#c-11)).

### `DELETE /visitas/{id}`

Borrado **físico** de la visita, sus consumos, alquileres, pagos, vínculos de llave y
movimientos de caja asociados.

> ❌ Devuelve stock con `increment()` directo, sin kardex, incluyendo productos que
> nunca se descontaron ([C-08](errores/registro-de-errores.md#c-08)).
> Para localizar los movimientos usa un *fallback* por `descripcion LIKE '%nombre%'`
> que puede alcanzar movimientos de otras visitas del mismo cliente.

---

## Consumos

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/visitas/{visitaId}/consumos` | |
| 👤💀 | `GET` | `/consumos/pendientes` | Comandas de barra/cocina |
| 👤 | `POST` | `/consumos` | ✅ **la vía correcta** |
| 👤 | `POST` | `/consumos/multa` | Cargo por rotura |
| 👤 | `PATCH` | `/consumos/{id}/entregar` | |
| 👤 | `POST` | `/consumos/{id}/iniciar` | Arranca el temporizador |
| 👤 | `DELETE` | `/consumos/{id}` | Devuelve stock al costo original |

### `POST /consumos`

```json
{ "visita_id": 1662, "producto_id": 20, "cantidad": 2 }
```

o bien `{"visita_id": 1662, "servicio_id": 7, "cantidad": 1}`.

Es **el único camino que hace todo bien**:

1. Valida que la visita esté activa (422)
2. Toma el precio del catálogo (no del cliente)
3. **Congela `costo_unitario`** desde el producto
4. Crea el consumo (`pendiente` si `requiere_preparacion`)
5. **Llama a `registrarSalida()`** si el producto lleva stock → escribe kardex
6. Si la categoría es «Alquiler», crea también la fila de `Alquiler`

Stock insuficiente → excepción → toda la transacción revierte.

⚠️ No valida que `producto_id` y `servicio_id` sean excluyentes: si llegan los dos,
gana el producto pero el consumo se guarda con ambos identificadores.

### `POST /consumos/multa`

```json
{ "visita_id": 1662, "monto": 35, "descripcion": "vaso roto" }
```

Crea un consumo sin producto ni servicio, con descripción
`MULTA/ROTURA: {DESCRIPCIÓN EN MAYÚSCULAS}`. Requiere visita activa. **No exige caja abierta.**

### `DELETE /consumos/{id}`

Busca la salida de kardex con `buscarSalida('consumo_visita', id)` y la revierte al
**costo con el que salió**. Si no hay salida registrada (consumo anterior al kardex)
solo devuelve las unidades.

Si el consumo era un alquiler, borra el `Alquiler` correspondiente —
⚠️ **entero, sin mirar la cantidad** ([M-01](errores/registro-de-errores.md#m-01)).

Si era una multa de llave, extrae el número con
`preg_match('/N°\s+(\d+)/', descripcion)` y devuelve la llave a `en uso`.

### `PATCH /consumos/{id}/entregar` y `POST /consumos/{id}/iniciar`

`entregar` no comprueba que el consumo estuviera `pendiente` ni que la visita siga
activa. `iniciar` devuelve 422 si el temporizador ya arrancó, pero tampoco comprueba la
visita.

---

## Alquileres

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/visitas/{visitaId}/alquileres/activos` | |
| 👤💀 | `POST` | `/alquileres` | ❌ no descuenta stock |
| 👤 | `POST` | `/alquileres/{id}/retornar` | |
| 👤 | `POST` | `/alquileres/{id}/perdida` | |

El frontend **no usa `POST /alquileres`**: crea los alquileres a través de
`POST /consumos` con un producto de categoría «Alquiler», que sí descuenta stock.
El endpoint directo existe y está roto ([C-10](errores/registro-de-errores.md#c-10)).

### `POST /alquileres/{id}/perdida`

```json
{ "precio_multa": 25, "motivo": "no la devolvió" }
```

Marca `perdido` y crea el consumo `MULTA POR PERDIDA: {motivo}`.

> ⚠️ **No valida que el alquiler siguiera `en uso`**: llamarlo dos veces genera dos
> multas ([M-02](errores/registro-de-errores.md#m-02)).
> Sobrescribe `precio_unitario` con la multa, perdiendo el precio del alquiler
> ([M-03](errores/registro-de-errores.md#m-03)).

**No registra merma a propósito** — ver [R2.9](03-reglas-negocio.md#r29--los-alquileres-no-registran-merma-al-perderse).

---

## Venta directa (POS)

| | Método | Ruta |
|---|---|---|
| 👤💰 | `POST` | `/ventas/directa` |

```json
{
  "items": [ { "producto_id": 20, "cantidad": 2, "precio_unitario": 1.5 } ],
  "medio_pago": "mixto", "monto_efectivo": 2, "monto_yape": 1,
  "cliente_id": null
}
```

Todos los campos de `items[]` son requeridos. `cliente_id` puede ser nulo (venta anónima).
Sin caja abierta → 422. Si es mixto y la suma no cuadra → excepción → 500.

Por cada ítem: crea el `VentaDetalle` con **el costo congelado** y llama a
`registrarSalida()` si el producto lleva stock. Al final crea **un solo** `MovimientoCaja`
con `venta_id` y el reparto efectivo/yape.

Es, junto con `POST /consumos`, uno de los dos caminos que respetan todas las reglas.

⚠️ El `precio_unitario` viene **del cliente**, no del catálogo: la petición decide a qué
precio se vende.

---

## Inventario

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/inventario` | Productos **y** servicios juntos |
| 👤 | `GET` | `/inventario/stats` | KPIs financieros |
| 👤 | `POST` | `/inventario` | Crear producto o servicio |
| 👤 | `PUT` | `/inventario/{id}` | `?tipo=` en el cuerpo |
| 👤 | `DELETE` | `/inventario/{id}` | `?tipo=producto\|servicio` |
| 👤 | `POST` | `/inventario/{id}/stock` | Ajuste manual, exige `motivo` |
| 👤 | `GET` | `/inventario/{id}/impacto` | Vista previa de una conversión |
| 👤 | `POST` | `/inventario/{id}/convertir` | Producto ↔ servicio |
| 👤 | `GET` | `/inventario/historial/{id?}` | Historial de precios |
| 👤 | `GET` | `/inventario/kardex/{id?}` | Kardex, últimas 300 filas |
| 🔑 | `GET` | `/inventario/costos-pendientes` | Productos sin costo |
| 🔑 | `POST` | `/inventario/costos-pendientes` | Carga inicial de costos |

### `GET /inventario`

Devuelve productos y servicios concatenados. Cada uno lleva un campo `tipo` sintético:

| `tipo` | Origen |
|---|---|
| `venta` | Producto con `es_alquiler = 0` |
| `alquiler` | Producto con `es_alquiler = 1` |
| `servicio` | Fila de `servicios` |

Los servicios traen `inventario: {stock_actual: "N/A", stock_minimo: 0}` simulado, para
que el frontend pueda pintar la misma tabla.

### `POST /inventario`

```json
{ "tipo": "venta", "nombre": "Cerveza Cusqueña", "precio": 8,
  "stock_inicial": 24, "costo_unitario": 5.2,
  "categoria": "Bebidas", "requiere_preparacion": false,
  "unidades_por_paquete": 12 }
```

`stock_inicial` es requerido para `venta` y `alquiler`; `duracion_minutos` lo es para
`servicio`. `costo_unitario` es **opcional**: si no se sabe, el producto queda «sin
costo» y aparece en el asistente de costos pendientes.

El inventario se crea en **0** y el stock inicial entra por `registrarEntrada()`, para
que el saldo sea siempre la suma de sus movimientos desde el primer día.

### `POST /inventario/{id}/stock`

```json
{ "cantidad": 3, "tipo": "decrement", "motivo": "rotura en almacén", "es_merma": true }
```

`tipo` es `increment`, `decrement` o `set` (conteo físico, se traduce a la diferencia).
**`motivo` es obligatorio**: sin él, un descuadre vuelve a ser inexplicable.

**Nunca recalcula el costo promedio** — un ajuste no sabe cuánto costó.
Las salidas no validan stock: un conteo a la baja registra un hecho consumado y puede
dejar el saldo en negativo a propósito.

### `GET /inventario/stats`

```json
{ "valor_venta": 2119.00,               // precio de lista del stock DE VENTA
  "productos_venta": 53,                // ... sobre cuantos productos
  "productos_venta_costeados": 4,       // ... de cuantos se sabe el costo
  "unidades_venta_sin_costo": 924,

  "unidades_ropero": 5710,              // prendas de alquiler en almacen
  "productos_alquiler": 14,
  "productos_alquiler_costeados": 0,

  "productos_sin_costo": 62,            // mientras > 0, la ganancia esta incompleta
  "en_alquiler": 8, "bajas_mes": 60, "stock_bajo": 8, "agotados": 1,

  // Solo para Administrador: el backend omite estas cinco claves para el resto.
  "valor_total": 75.50,                 // lo que COSTO el stock costeado (venta + ropero)
  "ganancia_potencial": 16.00,          // = valor_venta_costeado - valor_stock_venta
  "valor_stock_venta": 75.50,
  "valor_venta_costeado": 91.50,
  "valor_ropero": 0.00 }                // lo que costaria reponer el ropero
```

Tres reglas que sostienen estas cifras:

1. **La ganancia solo cuenta productos costeados.** `costo_unitario ?? 0` convertia cada
   producto sin costear en margen del 100 %: con 71 de 75 sin costo, el KPI reportaba
   S/ 14 013.50 sobre un almacen con S/ 75.50 de costo conocido. Por eso viajan al lado
   `productos_venta` y `productos_venta_costeados`: una ganancia sin su cobertura no se
   puede interpretar, y la interfaz escribe «sobre 4 de 53 productos» bajo el numero.
2. **El ropero no se valoriza como venta.** Un alquiler se presta y vuelve, y el stock no
   se repone al devolver, asi que `precio - costo` describiria una venta que nunca ocurre
   (ver [llaves y alquileres](flujos/05-llaves-y-alquileres.md)). Sale del calculo y se informa
   por lo unico que si significa algo: `valor_ropero`, lo que costaria reponerlo.
3. **Los insumos de preparacion quedan fuera** de todas las cifras, no solo de los
   contadores: no llevan existencias que valorizar.

`valor_total` conserva el nombre por compatibilidad, pero vale lo que **costo** el stock,
no lo que se cobraria por el. `bajas_mes` suma los `subtotal` de los consumos con
descripcion `MULTA POR PERDIDA%` del mes en curso.

> ⚠️ La ruta vive fuera del grupo `rol:Administrador`, asi que el filtrado de las cifras de
> costo lo hace el propio `getStats()` mirando `auth()->user()->rol`.

⚠️ `stock_bajo` usa `<=` mientras el dashboard usa `<`
([A-14](errores/registro-de-errores.md#a-14)).

### `DELETE /inventario/{id}`

Borrado forzado en cascada manual: desvincula consumos (pone el id a null), borra
alquileres, detalles de venta, historial de precios y la fila de inventario.

> ⚠️ El `try/catch` está dentro de `DB::transaction` y hace `return` en el `catch`,
> lo que **confirma** un borrado a medias en vez de revertirlo
> ([M-11](errores/registro-de-errores.md#m-11)).

---

## Compras y proveedores 🔑

Todo este bloque exige rol Administrador (middleware `rol:Administrador`, **verificado**).

| | Método | Ruta |
|---|---|---|
| 🔑 | `GET` | `/compras` — `?desde=&hasta=&proveedor_id=`, límite 200 |
| 🔑 | `POST` | `/compras` |
| 🔑💀 | `GET` | `/compras/{id}` |
| 🔑 | `DELETE` | `/compras/{id}` — anula, no borra |
| 🔑 | `GET` | `/proveedores` — solo `activo = true` |
| 🔑 | `POST` | `/proveedores` |

### `POST /compras`

```json
{
  "proveedor_id": 1, "fecha": "2026-08-16", "documento": "F001-1234",
  "items": [ { "producto_id": 20, "presentacion": "caja",
               "unidades_por_paquete": 24, "cantidad_paquetes": 2,
               "precio_paquete": 60 } ],
  "pagado_de_caja": true, "medio_pago": "efectivo"
}
```

Es **el único punto que puede mover el costo promedio ponderado**, porque es el único que
conoce el precio pagado.

Derivación por línea:

```
cantidad_unidades = cantidad_paquetes × unidades_por_paquete    → 2 × 24 = 48
costo_unitario    = precio_paquete ÷ unidades_por_paquete       → 60 ÷ 24 = 2.50
subtotal          = cantidad_paquetes × precio_paquete          → 2 × 60 = 120
```

Con `pagado_de_caja: true` exige caja abierta (422) y crea el `MovimientoCaja` de egreso
**con `compra_id`** — la marca que impide contar el costo dos veces en el reporte.

También recuerda `unidades_por_paquete` en el producto para prellenar la próxima compra.

### `DELETE /compras/{id}` — anulación

Marca `anulada_en`, quita el aporte de la compra al costo promedio
(`descontarDelPromedio`) y registra la salida de stock.

**Exige que el producto tenga hoy al menos tantas unidades como trajo la compra**, o
devuelve 422 con el mensaje explicando cuántas quedan.

Lo que **no** deshace, a propósito: el costo ya congelado en las ventas anteriores. Esas
ventas ocurrieron con la información que había, y reescribirlas cambiaría la utilidad de
un período ya reportado.

> ❌ **Si no hay caja abierta, anula la compra sin devolver el dinero** y responde 200
> como si todo hubiera ido bien ([C-12](errores/registro-de-errores.md#c-12)).

### `POST /inventario/costos-pendientes`

```json
{ "costos": [ { "producto_id": 20, "costo_unitario": 0.9 } ] }
```

Carga inicial de costos. Registra un movimiento de kardex tipo `inicial` con
`cantidad: 0` por cada producto, para que el costo no aparezca de la nada.

**Es la herramienta que hay que usar para resolver
[A-15](errores/registro-de-errores.md#a-15).**

---

## Servicios

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/servicios` | Todos |
| 👤 | `POST` | `/servicios` | ⚠️ usa `$request->all()` |
| 👤 | `PUT` | `/servicios/{id}` | ⚠️ **no registra historial de precios** |
| 👤 | `DELETE` | `/servicios/{id}` | 422 si tiene consumos |

`PUT /servicios/{id}` edita lo mismo que `PUT /inventario/{id}` con `tipo=servicio`,
pero el segundo sí escribe en `historial_precios` y el primero no
([M-07](errores/registro-de-errores.md#m-07)).

---

## Llaves

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/llaves` | Con el historial de visitas de cada llave |
| 👤 | `GET` | `/llaves/disponibles` | Solo `estado = disponible` |
| 👤 | `GET` | `/llaves/buscar-historial/{numero}` | Último dueño + anteriores |
| 👤 | `POST` | `/llaves` | Alta por **rango** |
| 👤 | `PUT` | `/llaves/{id}` | `numero` y/o `estado` |
| 👤 | `DELETE` | `/llaves/{id}` | 422 si está `en uso` |

### `POST /llaves`

```json
{ "inicio": 1, "fin": 48 }
```

Crea el rango completo omitiendo los números que ya existan. Responde
`"Se crearon 12 llaves (36 omitidas por ya existir)."`

`buscar-historial` formatea las fechas en `America/Lima`; es el único sitio del backend
que fija zona horaria explícitamente.

---

## Reportes

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/reporte/session` | Turno actual (o el último si no hay abierto) |
| 👤💀 | `GET` | `/reportes/sesion` | **Duplicado exacto** del anterior |
| 👤 | `GET` | `/reporte/caja/{id}` | Un turno concreto |
| 👤💀 | `GET` | `/reporte/rango` | `?desde=&hasta=`, ambos requeridos |
| 👤 | `GET` | `/reporte/inventario` | `?desde=&hasta=`, por defecto la semana |
| 👤 | `GET` | `/dashboard/stats` | Todo el panel principal en una respuesta |
| 🔑 | `GET` | `/reportes/ganancias` | `?desde=&hasta=`, por defecto el mes |

### `GET /reporte/session` y `/reporte/caja/{id}`

Devuelven el acta de turno completa: `caja_info`, `pagos_metodo`, `flujo_caja`,
`visitas_resumen`, `egresos_detalle`, `consumos_resumen`, `alquileres_resumen`,
`pagos_dia`, `anulaciones_dia`, `ventas_cliente`, `ventas_total`, `egresos_total`,
`balance_actual` y `desglose_auditoria`.

`sessionReport` cae al último cierre si no hay caja abierta; 404 si no hay ninguna caja.

### `GET /reporte/rango`

Para un solo día devuelve `desglose_auditoria.tipo = "turnos"`; para un rango,
`"dias"`.

> ⚠️ Con un rango de un día llama a `obtenerResumen()` **por cada caja** de ese día:
> es el método que ya provocó un problema de rendimiento en `/caja/historial`
> (se reescribió con agregados para evitar ~2700 consultas). Aquí sigue en el bucle.
> `ventas_total` cuenta como venta la devolución por compra anulada
> ([M-12](errores/registro-de-errores.md#m-12)).

### `GET /reportes/ganancias` 🔑

```json
{
  "rango": { "desde": "…", "hasta": "…" },
  "resumen": {
    "ingresos_productos": 0, "costo_productos": 0, "utilidad_bruta": 0, "margen_pct": 0,
    "ingresos_servicios": 0, "otros_ingresos": 0,
    "mermas_valorizadas": 0, "gastos_operativos": 0, "utilidad_neta": 0,
    "productos_sin_costo": 75, "unidades_sin_costo": 0
  },
  "por_producto": [], "por_categoria": [], "serie_diaria": [], "mermas": []
}
```

```
utilidad_bruta = ingresos_productos − costo_productos
utilidad_neta  = utilidad_bruta + ingresos_servicios + otros_ingresos
                 − mermas_valorizadas − gastos_operativos
```

Suma los dos caminos de venta de producto: la barra (`venta_detalles`) y la cuenta de la
visita (`consumos_visitas`), ambos con el **costo congelado**.

> ❌ **La multa de llave perdida se suma dos veces**
> ([C-11](errores/registro-de-errores.md#c-11)).
> ❌ **`serie_diaria` no excluye las multas** y no cuadra con el resumen
> ([M-10](errores/registro-de-errores.md#m-10)).
> ⚠️ Con `productos_sin_costo = 75`, todo el bloque de costo y margen es ficticio
> ([A-15](errores/registro-de-errores.md#a-15)).

### `GET /dashboard/stats`

La respuesta más pesada del sistema — alimenta el panel entero:
`balance`, `ingresos_caja_actual`, `egresos_caja_actual`, `servicios_hoy`,
`alertas_stock` (+ detalle), `clientes_activos`, `actividad_reciente`,
`grafico_ingresos` (7 días), `grafico_categorias`, `servicios_breakdown`,
`alquileres_resumen`, `ventas_productos_top`/`_all`/`_total`, `llaves_pendientes`,
`pedidos_pendientes` y `duchas_activas`.

> ⚠️ `grafico_ingresos` **suma pagos anulados y pendientes**
> ([A-13](errores/registro-de-errores.md#a-13)).
> `alertas_stock` usa `<` donde Inventario usa `<=`
> ([A-14](errores/registro-de-errores.md#a-14)).

`duchas_activas` devuelve `startTime` en milisegundos (timestamp × 1000) y `duration`
en segundos, listo para el temporizador del frontend.

---

## Usuarios

| | Método | Ruta | Notas |
|---|---|---|---|
| 👤 | `GET` | `/users` | ❌ **debería ser 🔒** |
| 🔒 | `POST` | `/users` | |
| 🔒 | `PUT` | `/users/{id}` | |
| 🔒 | `DELETE` | `/users/{id}` | Baja lógica |
| 🔒 | `POST` | `/users/{id}/restaurar` | |

> ❌ `index()` **no llama a `soloAdministrador()`**: cualquier recepcionista obtiene la
> nómina completa con roles ([A-01](errores/registro-de-errores.md#a-01)).
> Verificado: `recep → GET /users` devuelve **200**.

### `POST /users`

```json
{ "name": "María López", "username": "maria",
  "password": "…", "password_confirmation": "…", "rol": "Recepcionista" }
```

`rol` debe ser `Administrador` o `Recepcionista`. La contraseña usa
`Rules\Password::defaults()` (mínimo 8) y **se hashea sola** por el cast
`'password' => 'hashed'` del modelo.

Los mensajes de validación están traducidos a mano en `UserController::MENSAJES`, porque
el proyecto no tiene traducciones de Laravel al español.

### `DELETE /users/{id}` — baja lógica

No borra la fila: `cajas`, `ventas` e `historial_precios` apuntan a ella con claves
foráneas RESTRICT. Marca `deleted_at` y **borra todos sus tokens**, cortando la sesión.

Tres protecciones: no puedes darte de baja a ti mismo (422), no puedes dar de baja al
último Administrador (422), y no puedes quitarte el rol de Administrador si eres el
último (422 en `update`).

⚠️ `contarAdministradores()` compara `rol = 'Administrador'` de forma estricta, así que
un usuario con rol `Admin` (alias que `VerificarRol` sí acepta) **no cuenta** como
administrador para estas protecciones.

---

## Ruta sin autenticación

| | Método | Ruta |
|---|---|---|
| 🔓❌ | `GET` | `/fix-caja` |

> ❌ **Fuera del grupo `auth:sanctum`.** Cualquiera con la URL ejecuta un `DELETE` sobre
> `movimientos_caja` y recibe el detalle de los ingresos en efectivo de la caja abierta.
> En producción: `https://app.saunavidasalud.com/api/fix-caja`.
> Ver [A-02](errores/registro-de-errores.md#a-02).

---

## Endpoints que el frontend llama y no existen

| Ruta | Estado |
|---|---|
| `GET /reservas` | **404** — no hay ruta registrada |
| `POST /reservas` | **404** |
| `POST /reservas/{id}/cancelar` | **404** — el método del controlador se llama `cancel` |

Las tres viven en `ReservasModulo.tsx`, que **no está montado** en ningún componente.
Ver [M-15](errores/registro-de-errores.md#m-15).

---

## Códigos de estado que devuelve el sistema

| Código | Cuándo |
|---|---|
| 200 | Correcto |
| 201 | Creado (`/ingresos`, `/consumos`, `/users`, `/inventario`, `/compras`, `/llaves`) |
| 400 | Sin caja abierta (`/pagos`, `/movimientos`), visita no activa en `finalizar` |
| 401 | Sin token o token inválido — **solo con `Accept: application/json`** |
| 403 | Rol insuficiente (`VerificarRol` o `soloAdministrador`) |
| 404 | Recurso no encontrado, cliente no hallado en `buscar/{dni}` |
| 422 | Validación fallida, regla de negocio incumplida, sin caja en `/ingresos` y `/ventas/directa` |
| 500 | Error no controlado — **y los ocho endpoints rotos de esta página** |

La incoherencia entre 400 y 422 para «no hay caja abierta» es real:
`/pagos` y `/movimientos` devuelven **400**, `/ingresos`, `/ventas/directa` y `/compras`
devuelven **422**. Conviene unificar en 422.
