# Flujo 06 — Cobro y cierre de cuenta

## Qué ve el usuario

1. En la lista de visitas activas, cada cuenta muestra **consumido**, **pagado** y
   **saldo pendiente**.
2. Pulsa **Cobrar** (`CobroModal`). Ve el desglose de la cuenta.
3. Elige medio de pago: **efectivo**, **yape** o **mixto** (reparte entre ambos).
4. Confirma. Se imprime el ticket (`TicketPago.tsx`, blanco y negro para térmica).
5. Pulsa **Finalizar visita**: se liberan las llaves y la cuenta pasa a `completado`.

---

## Cómo se calcula el saldo de una cuenta

**No hay ninguna columna que lo guarde.** Se recalcula en cada consulta:

```php
Visita::withSum('consumos', 'subtotal')      // → consumos_sum_subtotal
      ->withSum('pagos', 'monto_total')      // → pagos_sum_monto_total
```

```
saldo_pendiente = consumos_sum_subtotal − pagos_sum_monto_total
```

`ClienteIngresoController` intenta escribir `monto_total` y `monto_pagado` en la visita,
pero **esas columnas no existen** y Eloquent las descarta
([A-05](../errores/registro-de-errores.md#a-05)). Recalcular es lo correcto; el `create()`
solo confunde a quien lee el código.

> ⚠️ `withSum('pagos', 'monto_total')` **no filtra por `estado = 'completado'`**, así que
> un pago anulado contaría como cobrado. Hoy no hay ningún endpoint que anule pagos, con
> lo que el defecto está latente.

---

## Registrar el cobro — `POST /pagos`

```json
{ "cliente_id": 42, "visita_id": 1662, "monto_total": 80,
  "medio_pago": "mixto", "monto_efectivo": 50, "monto_yape": 30 }
```

```
PagoController::store
   1. validar (medio_pago in efectivo|yape|mixto)
   2. si mixto: |monto_efectivo + monto_yape − monto_total| ≤ 0.01  ? seguir : 422
   3. getCajaActiva()                                               ? seguir : 400
   4. [transacción]
        Pago::create(cliente_id, caja_id, visita_id, montos, estado:'completado')
        descripción = "Pago de {cliente}" + " - Llave(s): 12, 13" si las tiene
        crear MovimientoCaja(s) CON pago_id
```

### El caso mixto crea **dos** movimientos

```php
if ($medio_pago === 'mixto') {
    if ($monto_efectivo > 0) registrarMovimiento(..., 'efectivo', "$desc (Efectivo)", $pago->id, ...);
    if ($monto_yape > 0)     registrarMovimiento(..., 'yape',     "$desc (Yape)",     $pago->id, ...);
} else {
    registrarMovimiento(..., $medio_pago, $desc, $pago->id, ...);
}
```

No crea **una** fila con `medio_pago = 'mixto'`, sino **dos filas puras**. El cálculo del
saldo sale igual, pero significa que las filas `medio_pago='mixto'` son raras en
`movimientos_caja`, y es la razón de que `cambioMetodoPago` intente borrar «la segunda
fila» y acabe borrando movimientos ajenos
([C-06](../errores/registro-de-errores.md#c-06)).

Nótese el contraste: `VentaController` sí crea **una sola** fila `mixto` con el reparto
en `monto_efectivo`/`monto_yape`.

### La descripción incluye la llave

```
"Pago de Juan Pérez - Llave(s): 12, 13"
```

Es lo que permite al cajero cotejar el listado contra los tickets físicos.

### Lo que no valida

- **No comprueba que `monto_total` no supere la deuda.** Se puede cobrar S/500 por una
  cuenta de S/80; el excedente queda como saldo a favor invisible.
- **No comprueba que la visita pertenezca al `cliente_id` indicado.**
- `monto_total` admite **0**.
- **No cambia el estado de la visita.** Cobrar y finalizar son dos actos separados.

---

## Los dos caminos de cobro

| | Pago inicial | Pago de cuenta |
|---|---|---|
| Cuándo | Al entrar, dentro de `POST /ingresos` | Al salir, con `POST /pagos` |
| Quién lo escribe | `ClienteIngresoController` paso 7 | `PagoController::store` |
| `MovimientoCaja.pago_id` | ❌ **NULL** | ✅ el id del pago |
| `monto_efectivo` / `monto_yape` | ❌ NULL | ✅ rellenos |
| Admite mixto | ❌ solo Efectivo o Yape | ✅ |
| Descripción | `PAGO INICIAL: {cliente} (Visita #N)` | `Pago de {cliente} - Llave(s): …` |
| Aparece en el feed | **dos veces** | una vez |

Que existan dos implementaciones del mismo hecho de negocio es la raíz de
[C-05](../errores/registro-de-errores.md#c-05). La corrección correcta no es parchear la
segunda, sino hacer que `ClienteIngresoController` delegue en `PagoController`.

---

## Finalizar la visita — `POST /visitas/{id}/finalizar`

```
1. visita->estado === 'activo'                    ? seguir : 400
2. alquileres 'en uso' == 0                       ? seguir : 422
3. [transacción]
     visita: estado='completado', fecha_salida=now()
     llaves: todas a 'disponible'                 ⚠️ incluidas las 'perdido'
```

> ❌ **No valida la deuda.** Una cuenta con S/80 consumidos y S/0 cobrados se cierra
> igual: la visita desaparece de las activas, las llaves se liberan y el faltante no
> aparece en ningún control. El arqueo cuadra porque ese dinero nunca entró.
> Ver [A-08](../errores/registro-de-errores.md#a-08).
>
> ⚠️ Devuelve a `disponible` **también las llaves marcadas `perdido`**
> ([A-09](../errores/registro-de-errores.md#a-09)).

---

## Cancelar una visita — `DELETE /visitas/{id}`

Borrado **físico** completo. No es lo mismo que finalizar: se usa cuando el ingreso se
registró por error.

```
1. devolver stock de todos los consumos con producto     ❌ ver abajo
2. liberar las llaves
3. borrar los MovimientoCaja de cada pago:
     a) por pago_id
     b) fallback: por caja_id + monto + descripcion LIKE '%nombre del cliente%'
4. detach de llaves, borrar alquileres, consumos, pagos y la visita
```

> ❌ **El paso 1 usa `increment('stock_actual')` directo**, sin kardex, y devuelve stock
> de productos que nunca se descontaron (los del modal de ingreso) y de productos de
> preparación que no llevan existencias. Cada cancelación infla el inventario.
> Ver [C-08](../errores/registro-de-errores.md#c-08).
>
> ⚠️ **El fallback del paso 3 busca por nombre del cliente.** Un cliente con dos visitas
> del mismo monto pierde los movimientos de las dos. Y es el camino que se toma siempre
> para el pago inicial, porque no tiene `pago_id`.

El enum de `visitas.estado` incluye `cancelado`, pero **ningún código lo escribe**:
cancelar es borrar.

---

## Ticket de pago

`TicketPago.tsx` genera el comprobante en el cliente.

**Excepción deliberada al sistema de color:** se imprime en térmica, así que se queda en
blanco y negro de alto contraste. Igual que `ComandaTicket.tsx`. No aplicarles los tonos
de `src/ui/tokens.ts`.

---

## Anulación de pagos — funcionalidad a medias

La base tiene todo lo necesario:

```sql
pagos.estado enum('pendiente','completado','anulado')
pagos.motivo_anulacion varchar(255)
pagos.usuario_anulador_id bigint  -- FK a users
```

`ReporteController::generateFullReport` lee esas columnas para el bloque
`anulaciones_dia` del acta de turno, con hora, llave, cliente, monto, motivo y usuario.

**Pero no existe ningún endpoint que anule un pago.** Ninguna ruta escribe `anulado` ni
`motivo_anulacion`. El bloque de anulaciones del acta siempre sale vacío.

Es una funcionalidad diseñada, con esquema y reporte listos, a la que le falta el
controlador. **Pendiente de decisión**: ¿se completa o se retira del acta?

---

## Tablas que se tocan

| Tabla | Al cobrar | Al finalizar | Al cancelar |
|---|---|---|---|
| `pagos` | 1 inserción | — | borrado |
| `movimientos_caja` | 1 o 2 inserciones | — | borrado |
| `visitas` | — | `estado`, `fecha_salida` | borrado |
| `llaves` | — | a `disponible` | a `disponible` |
| `llave_visita` | — | — | detach |
| `consumos_visitas` | — | — | borrado |
| `alquileres` | — | — | borrado |
| `inventario` | — | — | ❌ `increment` directo |

## Consultas de diagnóstico

```sql
-- Visitas cerradas con saldo pendiente (efecto de A-08)
SELECT v.id, c.nombre, v.fecha_salida,
       COALESCE(cs.total, 0) AS consumido, COALESCE(pg.total, 0) AS pagado,
       COALESCE(cs.total, 0) - COALESCE(pg.total, 0) AS debe
FROM visitas v JOIN clientes c ON c.id = v.cliente_id
LEFT JOIN (SELECT visita_id, SUM(subtotal) total FROM consumos_visitas GROUP BY visita_id) cs
       ON cs.visita_id = v.id
LEFT JOIN (SELECT visita_id, SUM(monto_total) total FROM pagos
           WHERE estado='completado' GROUP BY visita_id) pg ON pg.visita_id = v.id
WHERE v.estado = 'completado'
HAVING debe > 0.01 ORDER BY debe DESC LIMIT 30;

-- Pagos sin su movimiento de caja
SELECT p.id, p.created_at, p.monto_total, p.medio_pago
FROM pagos p LEFT JOIN movimientos_caja m ON m.pago_id = p.id
WHERE m.id IS NULL AND p.estado = 'completado' ORDER BY p.created_at DESC LIMIT 20;

-- Visitas activas con saldo negativo (se cobró de más)
SELECT v.id, c.nombre, cs.total AS consumido, pg.total AS pagado
FROM visitas v JOIN clientes c ON c.id = v.cliente_id
LEFT JOIN (SELECT visita_id, SUM(subtotal) total FROM consumos_visitas GROUP BY visita_id) cs
       ON cs.visita_id = v.id
LEFT JOIN (SELECT visita_id, SUM(monto_total) total FROM pagos
           WHERE estado='completado' GROUP BY visita_id) pg ON pg.visita_id = v.id
WHERE v.estado='activo' AND COALESCE(pg.total,0) > COALESCE(cs.total,0) + 0.01;
```
