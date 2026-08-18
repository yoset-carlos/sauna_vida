# Flujo 09 — Compras y proveedores

**Solo Administrador.** Todo este bloque está detrás del middleware `rol:Administrador`,
verificado en ejecución (recepcionista → 403).

Es la única entrada de mercadería que conoce el precio pagado y, por tanto, **la única
que puede mover el costo promedio de un producto**.

## Qué ve el usuario

1. Pestaña **Compras** (solo visible para Administrador).
2. **Nueva compra** (`NuevaCompraModal`): elige proveedor, fecha, documento y añade
   líneas.
3. Cada línea se registra en **la presentación del proveedor**: «2 cajas de 24 latas a
   S/60 la caja». El sistema deriva unidades y costo unitario.
4. Marca si se **pagó de caja**. Si sí, exige caja abierta y registra el egreso.
5. Puede **anular** una compra: se descuenta el stock y se revierte el costo.

---

## Por qué se guardan las dos formas

`compra_detalles` conserva a la vez la presentación y las unidades:

| Grupo | Columnas | Para qué |
|---|---|---|
| Presentación | `presentacion`, `unidades_por_paquete`, `cantidad_paquetes`, `precio_paquete` | Cuadrar contra la factura del proveedor |
| Unidades | `cantidad_unidades`, `costo_unitario`, `subtotal` | Es lo único que el inventario sabe contar |

### La derivación

```
cantidad_unidades = cantidad_paquetes × unidades_por_paquete    → 2 × 24 = 48
costo_unitario    = precio_paquete ÷ unidades_por_paquete       → 60 ÷ 24 = 2.50
subtotal          = cantidad_paquetes × precio_paquete          → 2 × 60 = 120
```

`costo_unitario` se guarda con **4 decimales** para que la división no pierda precisión
en presentaciones grandes (una caja de 36 a S/100 da 2.7778).

`unidades_por_paquete` está validado `min:1`, así que no hay división por cero.

---

## Registrar la compra — `POST /compras`

```json
{
  "proveedor_id": 1,
  "fecha": "2026-08-16",
  "documento": "F001-1234",
  "observacion": "Pedido semanal",
  "items": [
    { "producto_id": 20, "presentacion": "caja",
      "unidades_por_paquete": 24, "cantidad_paquetes": 2, "precio_paquete": 60 }
  ],
  "pagado_de_caja": true,
  "medio_pago": "efectivo"
}
```

`presentacion` debe ser `unidad`, `paquete` o `caja`. `proveedor_id` es opcional
(las 3 compras existentes se registraron sin proveedor; la tabla `proveedores` está vacía).

```
CompraController::store
   1. si pagado_de_caja → getCajaActiva() ? seguir : 422
   2. [transacción]
        calcular total y derivar cada línea
        si mixto: |efectivo + yape − total| ≤ 0.01 ? seguir : excepción
        Compra::create(...)
        por cada línea:
           CompraDetalle::create(...)
           registrarEntrada(producto, unidades, costoUnitario, 'compra',
                            'compra_detalle', detalle->id, "Compra #N")   ← MUEVE EL COSTO
           si unidades_por_paquete > 1 → recordar la presentación en el producto
        si pagado_de_caja → registrarEgresoDeCaja()
```

### El recálculo del costo

`registrarEntrada()` es donde se aplica el promedio ponderado:

```
nuevoCosto = (stock × costoActual + unidades × costoEntrada) / (stock + unidades)
```

Es el **único** punto del sistema que lo hace, junto con la carga inicial de costos.

### Recordar la presentación

```php
if ($linea['unidadesPorPaquete'] > 1) {
    $producto->update(['unidades_por_paquete' => $linea['unidadesPorPaquete']]);
}
```

Para prellenar la próxima compra del mismo producto.

---

## `compra_id` — la marca que evita contar el costo dos veces

Cuando la compra se paga de caja:

```php
MovimientoCaja::create([
    'caja_id' => $caja->id,
    // Esta marca es la que impide contar el costo dos veces en el reporte de
    // ganancias: el egreso sale de caja, pero no es gasto del período.
    'compra_id' => $compra->id,
    'monto' => $total,
    'tipo' => 'egreso',
    'descripcion' => 'COMPRA DE MERCADERIA #N - Proveedor',
    …
]);
```

**El razonamiento:** ese dinero **no se gastó, se convirtió en inventario**. Se reconocerá
como costo cuando el producto se venda (vía `costo_unitario` congelado en la línea de
venta). Si además se contara como gasto operativo, el costo de la mercadería se restaría
dos veces de la utilidad.

`GananciaController::gastosOperativos` lo excluye:

```php
->where('tipo', 'egreso')->whereNull('compra_id')->sum('monto')
```

Es la única de las tres claves de enlace de `movimientos_caja` que **sí tiene clave
foránea** (`ON DELETE SET NULL`).

---

## Anular una compra — `DELETE /compras/{id}`

**No borra: marca `anulada_en`.** El rastro se conserva; `index()` sigue listándola pero
no la suma en `total_periodo`.

### Precondición: el stock tiene que alcanzar

```php
foreach ($compra->detalles as $detalle) {
    $stock = Inventario::where('producto_id', $detalle->producto_id)->value('stock_actual');
    if ($stock < $detalle->cantidad_unidades) {
        return 422 "No se puede anular: quedan {$stock} unidades de {$nombre} y esta
                    compra trajo {$detalle->cantidad_unidades}. Registra un ajuste de
                    inventario con el motivo correspondiente.";
    }
}
```

No es lo mismo que exigir que sigan **estas** unidades concretas —el stock es un saldo,
no lotes identificables— pero es la condición que impide dejar existencias en negativo y
que hace que la resta del promedio sea aritméticamente consistente.

### Revertir el costo

```
costoRestante = (stock × costoActual − unidades × costoCompra) / (stock − unidades)
```

`descontarDelPromedio()` **quita el aporte de esa compra de la mezcla** en lugar de
recalcular todo el histórico. Es exacto mientras la compra siga íntegra en el stock, que
es justamente la condición que se acaba de exigir.

Si `stockRestante <= 0` no hace nada: sin stock remanente no queda mezcla que describir,
y se deja el costo como estaba para no perder la referencia de cuánto valía la última
unidad. El resultado se acota con `max(..., 0)` para que nunca quede negativo.

### Revertir el dinero

```php
if ($compra->pagado_de_caja) {
    $movimiento  = MovimientoCaja::where('compra_id', $compra->id)->where('tipo','egreso')->first();
    $cajaActiva  = $this->cajaService->getCajaActiva();

    if ($movimiento && $cajaActiva) {
        MovimientoCaja::create([
            'caja_id' => $cajaActiva->id, 'compra_id' => $compra->id,
            'monto' => $movimiento->monto, 'tipo' => 'ingreso',
            'descripcion' => "DEVOLUCION POR ANULACION DE COMPRA #{$compra->id}", …
        ]);
    }
}
```

**Se revierte con un ingreso, no borrando el movimiento**: el saldo de caja se calcula
sumando `movimientos_caja` y borrar filas dejaría el arqueo del turno sin explicación.

> ❌ **Si no hay caja abierta, la condición no se cumple, no se registra la devolución
> y la compra se anula igual**, con respuesta 200. El dinero sale del arqueo y no vuelve
> nunca. Ver [C-12](../errores/registro-de-errores.md#c-12).
>
> ⚠️ Aun con caja abierta, la devolución entra en la **caja actual**, no en la que hizo
> el pago. Si la compra fue de un turno anterior, el ingreso aparece en un turno que no
> lo cobró. Es defendible (así funciona una devolución en efectivo) pero debería decirlo
> la interfaz.

### Lo que la anulación NO deshace

**El costo ya congelado en las ventas anteriores.** Es deliberado: esas ventas ocurrieron
con la información que había entonces, y reescribirlas cambiaría la utilidad de un período
ya reportado.

---

## Costos pendientes

`GET /inventario/costos-pendientes` lista los productos con `costo_unitario` NULL que no
son de preparación, con su stock actual.

`POST /inventario/costos-pendientes`:

```json
{ "costos": [ { "producto_id": 20, "costo_unitario": 0.9 } ] }
```

Registra un movimiento de kardex tipo `inicial` con **`cantidad: 0`** por cada producto,
para que el costo no aparezca de la nada y quede explicado en la bitácora.

> **Esta es la herramienta para resolver [A-15](../errores/registro-de-errores.md#a-15).**
> Con 75 productos sin costo, el reporte de ganancias no sirve para decidir nada hasta que
> se ejecute esta carga.

---

## Proveedores

| Endpoint | Notas |
|---|---|
| `GET /proveedores` | Solo `activo = true`, ordenados por nombre |
| `POST /proveedores` | `nombre` requerido, `ruc` y `telefono` opcionales |

**No hay endpoint para editar ni desactivar un proveedor**, pese a que la columna
`activo` existe y el listado filtra por ella. Hay que hacerlo por SQL.

La tabla está **vacía**.

---

## Tablas que se tocan

| Tabla | Al comprar | Al anular |
|---|---|---|
| `compras` | 1 inserción | `anulada_en` |
| `compra_detalles` | N inserciones | — |
| `productos` | `costo_unitario`, `unidades_por_paquete` | `costo_unitario` |
| `inventario` | +unidades vía servicio | −unidades vía servicio |
| `movimientos_inventario` | N filas tipo `compra` | N filas tipo `ajuste` |
| `movimientos_caja` | 1 egreso con `compra_id` | 1 ingreso con `compra_id` |

## Qué puede fallar

| Síntoma | Causa | Defecto |
|---|---|---|
| Se anuló una compra y el dinero no volvió a caja | Sin caja abierta, la devolución se salta en silencio | [C-12](../errores/registro-de-errores.md#c-12) |
| «No se puede anular: quedan N unidades…» | Ya se vendió parte de la compra. Es correcto: hay que hacer un ajuste primero | — |
| La devolución aparece como venta en el reporte por rango | `ventasTotal` no excluye `compra_id` | [M-12](../errores/registro-de-errores.md#m-12) |
| Recepción no ve la pestaña Compras | Correcto: `rol:Administrador` | — |

## Consultas de diagnóstico

```sql
-- Compras pagadas de caja sin su egreso
SELECT c.id, c.fecha, c.total FROM compras c
LEFT JOIN movimientos_caja m ON m.compra_id = c.id AND m.tipo = 'egreso'
WHERE c.pagado_de_caja = 1 AND m.id IS NULL;

-- Compras anuladas sin su devolución (el efecto de C-12)
SELECT c.id, c.fecha, c.total, c.anulada_en FROM compras c
LEFT JOIN movimientos_caja m ON m.compra_id = c.id AND m.tipo = 'ingreso'
WHERE c.anulada_en IS NOT NULL AND c.pagado_de_caja = 1 AND m.id IS NULL;

-- Egresos de compra que se estarían contando como gasto operativo
SELECT id, monto, descripcion FROM movimientos_caja
WHERE tipo = 'egreso' AND compra_id IS NULL AND descripcion LIKE 'COMPRA DE MERCADERIA%';

-- Coherencia de las líneas de compra
SELECT id, cantidad_paquetes, unidades_por_paquete, cantidad_unidades,
       precio_paquete, costo_unitario, subtotal
FROM compra_detalles
WHERE cantidad_unidades <> cantidad_paquetes * unidades_por_paquete
   OR ABS(subtotal - cantidad_paquetes * precio_paquete) > 0.01;
```
