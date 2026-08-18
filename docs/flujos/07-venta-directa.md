# Flujo 07 — Venta directa de barra (POS)

Vender una cerveza a alguien que no tiene cuenta abierta. No pasa por la visita.

## Qué ve el usuario

1. Botón **Venta rápida** → `VentaDirectaModal`.
2. Elige productos del catálogo y cantidades. El color indica el tipo
   (producto ámbar, alquiler azul, servicio violeta).
3. Elige medio de pago: efectivo, yape o mixto.
4. Confirma. La venta aparece en el feed de caja como `v_{id}`.

## Recorrido técnico

```
VentaDirectaModal
   └── POST /ventas/directa
          VentaController::ventaDirecta   [transacción]
             1. getCajaActiva()  ? seguir : 422
             2. montoTotal = Σ (cantidad × precio_unitario)
             3. si mixto: |efectivo + yape − total| ≤ 0.01 ? seguir : excepción
             4. Venta::create(caja_id, cliente_id?, usuario_id, montos, medio_pago)
             5. por cada ítem:
                  VentaDetalle::create(..., costo_unitario: producto->costo_unitario)  ← CONGELA
                  si llevaStock(producto) → registrarSalida()                          ← KARDEX
             6. UN MovimientoCaja con venta_id y el reparto efectivo/yape
```

## Petición

```json
{
  "items": [
    { "producto_id": 20, "cantidad": 2, "precio_unitario": 1.5 },
    { "producto_id": 34, "cantidad": 1, "precio_unitario": 8.0 }
  ],
  "medio_pago": "mixto",
  "monto_efectivo": 6,
  "monto_yape": 5,
  "cliente_id": null
}
```

| Campo | Regla |
|---|---|
| `items` | requerido, array, mínimo 1 |
| `items.*.producto_id` | requerido, `exists:productos,id` |
| `items.*.cantidad` | requerido, integer, min 1 |
| `items.*.precio_unitario` | requerido, numeric, min 0 |
| `medio_pago` | requerido, `in:efectivo,yape,mixto` |
| `cliente_id` | **opcional** — nulo = venta anónima |

`monto_total` **no se envía**: lo calcula el servidor sumando los ítems. Correcto.

⚠️ `precio_unitario` **sí viene del cliente**, no del catálogo. La petición decide a qué
precio se vende. Es intencional (permite un descuento puntual) pero significa que quien
llame a la API puede vender a cualquier precio.

---

## Por qué esta es una de las dos vías correctas

Junto con `POST /consumos`, es el único camino que cumple **todas** las reglas:

| Regla | ¿Se cumple? |
|---|---|
| R1.1 El saldo sale de `movimientos_caja` | ✅ crea su movimiento |
| R1.2 El movimiento lleva su enlace de origen | ✅ `venta_id` relleno |
| R1.3 El mixto se reparte y se valida | ✅ |
| R2.1 El stock se mueve por el servicio | ✅ `registrarSalida()` |
| R2.4 El costo se congela en la línea | ✅ `costo_unitario` en `VentaDetalle` |
| R2.7 Los productos de preparación no llevan stock | ✅ vía `llevaStock()` |

### El detalle del costo congelado

```php
$detalle = VentaDetalle::create([
    …,
    // Costo congelado: el reporte de ganancias lee este valor y no el
    // vigente, para que la utilidad de un periodo cerrado no se mueva
    // cuando el proveedor suba de precio.
    'costo_unitario' => $producto?->costo_unitario,
]);
```

**Se congela siempre**, incluso para los productos de preparación que no generan kardex.
El comentario del código lo dice explícitamente: salen del kardex pero igual se les
congela el costo.

Si el producto no tiene costo cargado, se guarda **NULL** — que es distinto de cero.
`GananciaController` lo lee con `COALESCE(costo_unitario, 0)` y además lo cuenta en
`unidades_sin_costo` para poder advertirlo.

### El movimiento de caja

```php
MovimientoCaja::create([
    'caja_id' => $caja->id,
    'venta_id' => $venta->id,                    // ← el enlace
    'monto' => $montoTotal,
    'tipo' => 'ingreso',
    'descripcion' => "VENTA DIRECTA POS - ID: {$venta->id}",
    'medio_pago' => $request->medio_pago,
    'monto_efectivo' => …,   // el reparto
    'monto_yape' => …,
]);
```

**Una sola fila**, incluso para mixto, con el reparto en `monto_efectivo`/`monto_yape`.
Contrasta con `PagoController`, que para mixto crea **dos filas puras**.

> ⚠️ La descripción `VENTA DIRECTA POS - ID: {n}` la busca `cambioMetodoPago` por
> **igualdad exacta**. Cambiar el texto rompe el cambio de medio de pago de las ventas.

---

## Cómo aparece en el resumen de caja

`CajaService::obtenerResumen()` recompone la entrada del feed:

```json
{ "id": "v_140", "real_id": 140, "origen_tipo": "venta",
  "cliente_nombre": "Anónimo",
  "descripcion": "Venta Rápida Barra (Cerveza, Gaseosa, Agua...)",
  "monto": "11.00", "editable": false }
```

La descripción se arma con los **tres primeros nombres únicos** de producto, con `...`
si hay más.

> ❌ Al pulsar para ver el detalle, el frontend llama a
> `GET /movimientos/detalle-origen?tipo=venta&id=140` y recibe **500**
> ([C-04](../errores/registro-de-errores.md#c-04)).

---

## Tablas que se tocan

| Tabla | Operación |
|---|---|
| `ventas` | 1 inserción |
| `venta_detalles` | N inserciones, con el costo congelado |
| `inventario` | N actualizaciones vía servicio |
| `movimientos_inventario` | N inserciones de kardex |
| `movimientos_caja` | 1 inserción con `venta_id` |

## Nota sobre `ventas.medio_pago`

Es **varchar(255)**, no enum, a diferencia de `pagos.medio_pago` y
`movimientos_caja.medio_pago`. Aquí no hay restricción a nivel de base; la única defensa
es la validación `in:efectivo,yape,mixto` del controlador.

## Qué puede fallar

| Síntoma | Causa | Defecto |
|---|---|---|
| Ver el detalle de la venta devuelve 500 | Relación `servicio` inexistente en `VentaDetalle` | [C-04](../errores/registro-de-errores.md#c-04) |
| «La suma de efectivo y yape…» sale como error 500 | `throw new \Exception` en vez de responder 422 | — |
| El reporte da margen del 100 % sobre esta venta | El producto no tiene costo cargado | [A-15](../errores/registro-de-errores.md#a-15) |
| Se vendió a un precio equivocado | `precio_unitario` viene del cliente | — (por diseño) |

## Consultas de diagnóstico

```sql
-- Ventas sin su movimiento de caja
SELECT v.id, v.created_at, v.monto_total FROM ventas v
LEFT JOIN movimientos_caja m ON m.venta_id = v.id
WHERE m.id IS NULL ORDER BY v.created_at DESC;

-- Detalles de venta sin su salida de kardex
SELECT vd.id, vd.created_at, p.nombre, vd.cantidad
FROM venta_detalles vd
JOIN productos p ON p.id = vd.producto_id AND p.requiere_preparacion = 0
LEFT JOIN movimientos_inventario mi
       ON mi.referencia_tipo = 'venta_detalle' AND mi.referencia_id = vd.id
WHERE mi.id IS NULL ORDER BY vd.created_at DESC LIMIT 20;

-- Ventas cuyo total no coincide con la suma de sus detalles
SELECT v.id, v.monto_total, SUM(vd.subtotal) AS suma_detalles
FROM ventas v JOIN venta_detalles vd ON vd.venta_id = v.id
GROUP BY v.id, v.monto_total
HAVING ABS(v.monto_total - SUM(vd.subtotal)) > 0.01;

-- Ventas con reparto mixto que no cuadra
SELECT id, monto_total, monto_efectivo, monto_yape FROM ventas
WHERE medio_pago = 'mixto'
  AND ABS(monto_efectivo + monto_yape - monto_total) > 0.01;
```
