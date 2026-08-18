# Flujo 08 — Inventario, kardex y costo promedio

`InventarioCostoService` es al stock lo que `CajaService` es al dinero: **la única vía
para mover existencias**.

## Las tres reglas que sostienen el cálculo

Están escritas en el propio servicio porque romper cualquiera de las tres produce un
margen equivocado que no salta a la vista.

1. **El costo promedio SOLO lo mueven las entradas.** Una venta consume stock al costo
   vigente pero no lo recalcula.
2. **Toda salida devuelve el costo vigente** para que el llamador lo congele en su línea.
   El reporte lee ese valor congelado, nunca el actual.
3. **Una devolución repone al costo con el que salió**, no al vigente. Reponer al vigente
   ensuciaría el promedio con un precio que nadie pagó.

---

## El catálogo

`GET /inventario` devuelve **productos y servicios juntos**, unificados en la interfaz:

| `tipo` sintético | De dónde sale |
|---|---|
| `venta` | `productos` con `es_alquiler = 0` |
| `alquiler` | `productos` con `es_alquiler = 1` |
| `servicio` | `servicios` |

Los servicios llegan con `inventario: {stock_actual: "N/A", stock_minimo: 0}` simulado
para que el frontend pinte la misma tabla.

`tonoDeTipo()` mapea el color en las **tres** pantallas que listan ítems: catálogo,
modal de consumos y venta de barra.

---

## El costo promedio ponderado

```
nuevoCosto = (stock × costoActual + unidades × costoEntrada) / (stock + unidades)
```

Ejemplo: quedan 10 latas a S/2.00 y entran 24 a S/2.50.

```
(10 × 2.00 + 24 × 2.50) / (10 + 24) = (20 + 60) / 34 = 2.3529
```

Se guarda con **4 decimales** (`decimal(10,4)`).

Si no había stock, o no había costo cargado, el promedio no tiene con qué mezclarse y el
costo de esa entrada pasa a ser el vigente.

### `costo_unitario` NULL ≠ cero

**NULL significa «este producto todavía no se ha costeado».** Es una distinción
deliberada:

- La interfaz escribe **«sin costo»** en vez de inventar un margen igual al precio.
- `GET /inventario/costos-pendientes` los lista.
- El reporte informa `productos_sin_costo` y `unidades_sin_costo`.

> ❌ **Hoy ningún producto tiene costo cargado.** Con 75 productos sin costear, el
> reporte de ganancias muestra costo ≈ 0 y margen ≈ 100 %. No es un defecto de código
> sino de puesta en marcha, pero es lo que más distorsiona los números.
> Ver [A-15](../errores/registro-de-errores.md#a-15).

---

## Quién puede mover el costo

**Solo `CompraController`**, porque es el único punto que conoce el precio pagado.

| Operación | ¿Mueve el costo? |
|---|---|
| `POST /compras` | ✅ recalcula el promedio ponderado |
| `POST /inventario` con `costo_unitario` | ✅ primera carga, no es mezcla |
| `POST /inventario/costos-pendientes` | ✅ carga inicial |
| `DELETE /compras/{id}` (anular) | ✅ quita el aporte de esa compra |
| `POST /inventario/{id}/stock` (ajuste/merma) | ❌ nunca |
| `PUT /inventario/{id}` | ❌ nunca — el comentario del código lo explica |
| Ventas y consumos | ❌ nunca |

`PUT /inventario/{id}` **no permite editar el costo a mano** a propósito: sobrescribirlo
desde la ficha del producto rompería la correspondencia entre el valor del inventario y
lo que se pagó por él.

---

## El kardex

Cada movimiento escribe una fila en `movimientos_inventario`:

| Columna | Contenido |
|---|---|
| `tipo` | `compra`, `venta`, `consumo`, `ajuste`, `merma`, `devolucion`, `inicial` |
| `cantidad` | **Con signo**: + entrada, − salida |
| `costo_unitario` | El costo vigente en ese momento |
| `stock_resultante` | El saldo después del movimiento |
| `referencia_tipo` / `referencia_id` | `venta_detalle`, `consumo_visita`, `compra_detalle`, `movimiento_inventario` |
| `usuario_id` | Quién lo hizo (`auth()->id()`) |
| `motivo` | Obligatorio en los ajustes manuales |

`GET /inventario/kardex/{id?}` devuelve las **últimas 300 filas**, con filtro opcional
`?tipo=`. Se limita porque la pantalla es una consulta rápida de mostrador, no un export
contable.

Cada fila incluye `valorizado` (`cantidad × costo_unitario`) calculado por el modelo.

> ### El kardex arranca desde cero, no reconstruye el pasado
>
> El kardex se puso en marcha después de que el sistema llevara meses funcionando. Cuando
> se hizo la auditoría del 16/08/2026 tenía **1 fila** frente a 4198 consumos y 140
> detalles de venta: el stock que hay hoy en el almacén entró sin dejar rastro aquí.
>
> Por eso esta consulta devuelve **62 productos descuadrados**, y seguirá haciéndolo:
>
> ```sql
> SELECT p.nombre, i.stock_actual, COALESCE(SUM(mi.cantidad), 0) AS suma_kardex
> FROM productos p JOIN inventario i ON i.producto_id = p.id
> LEFT JOIN movimientos_inventario mi ON mi.producto_id = p.id
> WHERE p.requiere_preparacion = 0
> GROUP BY p.id, p.nombre, i.stock_actual
> HAVING i.stock_actual <> COALESCE(SUM(mi.cantidad), 0);
> ```
>
> **Eso es histórico y no se arregla solo.** Lo que sí cambió con las correcciones de esa
> auditoría es que **de aquí en adelante todo movimiento queda registrado**: se cerraron
> los cuatro caminos que movían existencias sin escribir en el kardex
> ([C-02](../errores/registro-de-errores.md#c-02),
> [C-03](../errores/registro-de-errores.md#c-03),
> [C-08](../errores/registro-de-errores.md#c-08),
> [C-10](../errores/registro-de-errores.md#c-10)).
>
> **Cómo dejarlo a cero si algún día interesa:** hacer un conteo físico y registrarlo con
> `POST /inventario/{id}/stock` en modo `set`, con un motivo del tipo
> «conteo inicial de kardex». A partir de ese punto, la consulta de arriba cuadra y
> cualquier descuadre posterior sí señala un problema real.

---

## Entradas de mercadería

### Alta de producto con stock inicial — `POST /inventario`

```php
Inventario::create(['producto_id' => …, 'stock_actual' => 0, …]);   // arranca en CERO

if ($stockInicial > 0) {
    $this->costoService->registrarEntrada($producto, $stockInicial, $costo, 'inicial',
                                          null, null, 'Stock inicial al crear el producto');
}
```

El inventario **arranca en cero** y el stock inicial entra por el kardex, para que el
saldo del producto sea siempre la suma de sus movimientos desde el primer día.

### Compra a proveedor

Ver [flujo 09](09-compras-y-proveedores.md). Es la única entrada que mueve el costo.

---

## Ajustes y mermas — `POST /inventario/{id}/stock`

```json
{ "cantidad": 3, "tipo": "decrement", "motivo": "rotura en almacén", "es_merma": true }
```

| `tipo` | Efecto |
|---|---|
| `increment` | +cantidad |
| `decrement` | −cantidad |
| `set` | fija el resultado de un conteo físico; se traduce a la diferencia contra el saldo actual |

`set` se traduce a la diferencia **a propósito**, para que el kardex registre el
movimiento real y no un salto inexplicable. Si `delta === 0`, responde sin registrar nada.

### `motivo` es obligatorio

Sin él, un descuadre de stock vuelve a ser inexplicable — que es justo el problema que el
kardex viene a resolver. La validación es `required|string|max:255`.

### Las salidas de ajuste no validan stock

```php
$this->costoService->registrarSalida($producto, abs($delta), 'merma'|'ajuste',
                                     null, null, $motivo, validarStock: false);
```

Una merma o un conteo a la baja registran un **hecho consumado**. El stock puede quedar
en negativo porque la realidad ya lo dejó así, y forzarlo a cero escondería el descuadre.

### Nunca recalcula el promedio

Un ajuste manual no sabe cuánto costó lo que entra o sale, así que suma o resta unidades
al costo vigente. `registrarEntrada(..., costoUnitario: null, ...)` no toca
`costo_unitario`.

---

## Devoluciones

```php
public function revertirSalida(MovimientoInventario $salida, ?string $motivo = null)
{
    // repone al costo del movimiento ORIGINAL, no al vigente
    'costo_unitario' => $salida->costo_unitario,
    'tipo' => 'devolucion',
    'referencia_tipo' => 'movimiento_inventario',
    'referencia_id' => $salida->id,
}
```

Quien la usa correctamente: `ConsumoController::destroy`.

`buscarSalida($referenciaTipo, $referenciaId)` devuelve **null** si el movimiento es
anterior a la puesta en marcha del kardex; en ese caso el llamador se conforma con
reponer el stock sin costo.

---

## Conversión producto ↔ servicio

`Producto` y `Servicio` viven en tablas distintas con identificadores independientes, así
que convertir no es cambiar un campo: hay que crear la fila destino y reapuntar las
referencias.

```
GET  /inventario/{id}/impacto?desde=venta    ← vista previa, solo lectura
POST /inventario/{id}/convertir              ← ejecuta
```

`impacto` devuelve cuántos consumos, filas de historial, alquileres y detalles de venta
hay, y el stock actual, para que el formulario avise antes.

| | Se conserva | Se pierde |
|---|---|---|
| Producto → Servicio | consumos (pasan a `servicio_id`), historial de precios | alquileres, detalles de venta, inventario |
| Servicio → Producto | consumos (pasan a `producto_id`), historial de precios | — |

Los consumos y el historial se conservan porque **es plata ya cobrada**. Los alquileres y
detalles de venta se eliminan porque un servicio no puede tenerlos.

Cambiar entre `venta` y `alquiler` **no pasa por aquí**: es solo el flag `es_alquiler` y
lo resuelve `update()`. Si `desde` y `a` son ambos productos o ambos servicios,
devuelve 422.

> ⚠️ `convertirServicioAProducto` fija `stock_actual` directamente al crear la fila de
> inventario, sin pasar por el kardex — al revés que `store()`.
> Ver [M-14](../errores/registro-de-errores.md#m-14).

---

## KPIs — `GET /inventario/stats`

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
   (ver [llaves y alquileres](05-llaves-y-alquileres.md)). Sale del calculo y se informa
   por lo unico que si significa algo: `valor_ropero`, lo que costaria reponerlo.
3. **Los insumos de preparacion quedan fuera** de todas las cifras, no solo de los
   contadores: no llevan existencias que valorizar.

`valor_total` conserva el nombre por compatibilidad, pero vale lo que **costo** el stock,
no lo que se cobraria por el. `bajas_mes` suma los `subtotal` de los consumos con
descripcion `MULTA POR PERDIDA%` del mes en curso.

> ⚠️ La ruta vive fuera del grupo `rol:Administrador`, asi que el filtrado de las cifras de
> costo lo hace el propio `getStats()` mirando `auth()->user()->rol`.

> ⚠️ `stock_bajo` usa `<=` aquí y `<` en `DashboardController`: las dos pantallas dan
> números distintos ([A-14](../errores/registro-de-errores.md#a-14)).

---

## Historial de precios

`historial_precios` es polimórfico **a mano**: `target_type` es la cadena `'producto'` o
`'servicio'` (no el nombre de clase) y `target_id` el id. No hay relación Eloquent —
`getHistorial` resuelve el nombre con un `find()` por fila.

Se escribe una fila al crear el ítem (con `precio_anterior = precio_nuevo`) y cada vez
que el precio cambia en `PUT /inventario/{id}`.

> ⚠️ `PUT /servicios/{id}` edita lo mismo y **no** escribe historial: la mitad de los
> cambios de precio de servicios no queda registrada
> ([M-07](../errores/registro-de-errores.md#m-07)).

---

## Eliminar un producto — `DELETE /inventario/{id}`

Borrado forzado con cascada manual en seis pasos: desvincula consumos (pone el id a
null), borra alquileres, detalles de venta, historial de precios, la fila de inventario
y el producto.

> ⚠️ El `try/catch` está **dentro** de `DB::transaction` y hace `return` en el `catch`.
> Un `return` desde el closure de una transacción **confirma**, no revierte: si falla el
> último paso, quedan confirmados los cinco anteriores y el producto sobrevive sin nada.
> Ver [M-11](../errores/registro-de-errores.md#m-11).

`movimientos_inventario` sí tiene `ON DELETE CASCADE`, así que el kardex del producto se
va con él. `inventario` **no** lo tiene — de ahí las 101 filas de inventario para 75
productos: 26 quedaron huérfanas.

---

## Consultas de diagnóstico

```sql
-- LA CONSULTA CLAVE: ¿el kardex reconstruye el stock?
SELECT p.id, p.nombre, i.stock_actual,
       COALESCE(SUM(mi.cantidad), 0) AS suma_kardex,
       i.stock_actual - COALESCE(SUM(mi.cantidad), 0) AS descuadre
FROM productos p JOIN inventario i ON i.producto_id = p.id
LEFT JOIN movimientos_inventario mi ON mi.producto_id = p.id
WHERE p.requiere_preparacion = 0
GROUP BY p.id, p.nombre, i.stock_actual
HAVING descuadre <> 0 ORDER BY ABS(descuadre) DESC;

-- Productos sin costo (el trabajo pendiente de A-15)
SELECT p.id, p.nombre, p.precio, i.stock_actual
FROM productos p LEFT JOIN inventario i ON i.producto_id = p.id
WHERE p.costo_unitario IS NULL AND p.requiere_preparacion = 0
ORDER BY i.stock_actual DESC;

-- Stock negativo
SELECT p.nombre, i.stock_actual FROM inventario i
JOIN productos p ON p.id = i.producto_id WHERE i.stock_actual < 0;

-- Filas de inventario huérfanas (producto ya borrado)
SELECT i.id, i.producto_id, i.stock_actual FROM inventario i
LEFT JOIN productos p ON p.id = i.producto_id WHERE p.id IS NULL;

-- Movimientos de kardex por tipo
SELECT tipo, COUNT(*) AS filas, SUM(cantidad) AS unidades_netas
FROM movimientos_inventario GROUP BY tipo ORDER BY filas DESC;
```
