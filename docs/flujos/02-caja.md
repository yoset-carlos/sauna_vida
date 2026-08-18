# Flujo 02 — Caja: apertura, arqueo y cierre

El flujo más delicado del sistema. Todo lo demás depende de que haya una caja abierta.

## Qué ve el usuario

1. Entra al dashboard. Si no hay caja abierta, el panel se **difumina** detrás de
   `AperturaCajaModal` y no se puede hacer nada.
2. Escribe el **monto inicial** (el fondo fijo del cajón) y abre.
3. Durante el turno, el módulo **Caja** muestra saldo esperado, desglose
   efectivo/digital, y el listado de todos los movimientos.
4. Puede registrar gastos (`RegistrarGastoModal`) e ingresos extra
   (`RegistrarIngresoModal`).
5. Al terminar, `CierreCajaModal` le pide **contar el dinero físico**. El sistema calcula
   la diferencia contra lo teórico.
6. Se genera el **acta de cierre** en PDF (`ActaCierreModal`).

---

## Apertura

```
AperturaCajaModal
   └── POST /caja/abrir  { monto_inicial: 200 }
          CajaController::abrir → CajaService::abrirCaja()   [transacción]
             ├── Caja::create(user_id, monto_inicial, estado:'abierta', fecha_apertura)
             └── movimiento: tipo 'ingreso', monto = monto_inicial,
                              descripcion = 'Apertura de caja', medio_pago = 'efectivo'
```

| Tabla | Operación |
|---|---|
| `cajas` | 1 inserción |
| `movimientos_caja` | 1 inserción (la apertura) |

> ⚠️ **No comprueba si ya hay una caja abierta.** Se pueden tener dos a la vez.
> `getCajaActiva()` devuelve `Caja::where('estado','abierta')->latest()->first()`, es
> decir la más reciente por `created_at` — los cobros del turno anterior caerían en el
> nuevo.

---

## Durante el turno: cómo se calcula el saldo

**Regla central:** el saldo sale **únicamente** de `movimientos_caja`. Nunca se suma
desde `pagos` ni `ventas`, porque cada pago y cada venta ya escribieron su movimiento.
Sumar dos veces es un bug que ya ocurrió en este proyecto.

```
saldo_efectivo =
    ingresos con medio_pago='efectivo'  (monto)
  + ingresos con medio_pago='mixto'     (monto_efectivo)
  − egresos  con medio_pago='efectivo'  (monto)
  − egresos  con medio_pago='mixto'     (monto_efectivo)
```

La **apertura sí entra** en este cálculo: es dinero físico en el cajón.

Yape nunca toca el efectivo. Si lo hiciera, todo cierre marcaría un faltante igual a lo
cobrado por Yape.

### El desglose que muestra la interfaz

`GET /caja/resumen` devuelve:

| Campo | Qué es |
|---|---|
| `monto_inicial` | El fondo fijo |
| `ingresos_ventas` | Efectivo cobrado **sin** la apertura + parte efectivo de los mixtos |
| `egresos` | Egresos en efectivo + parte efectivo de los mixtos |
| `saldo_esperado` | El cálculo de arriba, **con** la apertura |
| `desglose.digital` | Yape + parte yape de los mixtos |
| `yape_detalle` | Cliente, monto y hora de cada cobro por Yape, para cotejar con la app |

### El feed de movimientos

`movimientos_recientes` se arma combinando **tres fuentes**, con identificadores
prefijados:

| Prefijo | Fuente | `editable` |
|---|---|---|
| `m_` | Movimientos manuales (`pago_id`, `venta_id` en NULL) | **true** |
| `p_` | Pagos de cuenta (`caja->pagos()`, estado `completado`) | false |
| `v_` | Ventas directas (`Venta::where('caja_id')`) | false |

> ❌ **El pago inicial de una visita aparece dos veces**: su movimiento no lleva
> `pago_id`, así que entra en el tramo de manuales **y** su `Pago` entra en el tramo de
> pagos. Además la copia manual llega con `editable: true`, así que recepción puede
> borrarla — y eso sí descuadra el saldo de verdad.
> Ver [C-05](../errores/registro-de-errores.md#c-05).

---

## Movimientos manuales

### Registrar un gasto

```
RegistrarGastoModal
   └── POST /movimientos { monto, tipo:'egreso', descripcion, medio_pago }
```

Ejemplos reales: compra de hielo, propina, adelanto a un trabajador.

### Registrar un ingreso extra

Mismo endpoint con `tipo: 'ingreso'`. Ejemplo: aporte de la dueña al fondo.

> ⚠️ La validación es `'monto' => 'required|numeric'` **sin mínimo** y
> `'medio_pago' => 'nullable|string'` **sin lista cerrada**. Un monto negativo invierte
> el efecto sobre el saldo, y un `medio_pago` fuera del enum puede guardarse como cadena
> vacía, que **no la cuenta ninguna** de las sumas de `CajaService`: dinero invisible.
> Ver [A-04](../errores/registro-de-errores.md#a-04).

### Editar o borrar un movimiento

Solo con la caja abierta. `EditarMovimientoModal` llama a `PUT /movimientos/{id}` o
`DELETE /movimientos/{id}`.

> ❌ El `PUT` acepta `medio_pago: 'transferencia'`, que **no existe en el enum** de la
> base → 500 `Data truncated` ([C-09](../errores/registro-de-errores.md#c-09)).
> ❌ El `DELETE` permite borrar **la apertura de caja** (restaría el fondo fijo del
> saldo) y movimientos enlazados a un pago o venta
> ([A-03](../errores/registro-de-errores.md#a-03)).

### Cambiar el medio de pago de un cobro ya hecho

`PUT /movimientos/cambio-metodo-pago` con `origen_tipo` (`pago`/`venta`/`manual`) y
`origen_id`.

> ❌ **Este endpoint borra movimientos.** Busca el movimiento del pago por descripción
> (`LIKE 'Pago de %'`) y una ventana de **±120 segundos**, y después **borra** todo lo
> demás que caiga dentro de esa ventana. Con dos cobros separados por menos de dos
> minutos —lo normal en una recepción con movimiento— actualiza el equivocado y **borra
> el otro sin dejar rastro**. Es la causa más probable de los descuadres que motivaron
> `/fix-caja`. Ver [C-06](../errores/registro-de-errores.md#c-06).

---

## Cierre y arqueo

```
CierreCajaModal
   └── POST /caja/cerrar { saldo_fisico: 1250.50, observaciones: "…" }
          CajaService::cerrarCaja()   [transacción]
             ├── monto_final  = calcularBalance(caja)        ← teórico
             ├── saldo_fisico = lo que el cajero contó       ← real
             ├── diferencia   = saldo_fisico − monto_final
             └── estado='cerrada', fecha_cierre = now()
```

| `diferencia` | Significado |
|---|---|
| Positiva | **Sobrante** — hay más dinero del que debería |
| Negativa | **Faltante** |
| Cero | Cuadra |

La diferencia **nunca se corrige sola**: se guarda para que quede constancia, junto con
las observaciones del cajero.

### Lo que el cierre no valida

- **No comprueba que no queden visitas activas.** Se puede cerrar el turno con gente
  dentro de la sauna y cuentas abiertas.
- **No comprueba cuentas impagas.**
- **No impide abrir otra caja inmediatamente.**

---

## Historial de cajas

`GET /caja/historial` devuelve todas las cajas con sus totales.

Este endpoint tiene una historia: antes llamaba a `CajaService::obtenerResumen()`
**dentro de un bucle**, un método pensado para una sola caja que arma listados
detallados (`movimientos_recientes`, `yape_detalle`) que aquí se descartaban. Con 70
cajas disparaba **~2700 consultas por petición** y agotaba el timeout del frontend.

Ahora usa **tres consultas agregadas** con `SUM(CASE …)`. Las condiciones replican una a
una las de `CajaService`; **si cambian allí, hay que cambiarlas aquí**.

Detalle deliberado: los `SUM(CASE … THEN monto END)` van **sin `ELSE 0`**, para que
devuelvan NULL cuando ninguna fila cumple, igual que `->sum()` de Eloquent, y así se
conserva el tipo de la respuesta.

> `GET /reporte/rango` con un rango de **un solo día** sigue llamando a `obtenerResumen()`
> dentro de un bucle sobre las cajas del día. Con pocas cajas por día no duele, pero es
> el mismo patrón que hubo que quitar de `historial`.

---

## Qué puede fallar — resumen

| Síntoma | Defecto |
|---|---|
| El listado muestra ingresos duplicados | [C-05](../errores/registro-de-errores.md#c-05) |
| Un cobro desaparece del arqueo sin explicación | [C-06](../errores/registro-de-errores.md#c-06) |
| El arqueo marca sobrante igual al fondo fijo | [A-03](../errores/registro-de-errores.md#a-03) (se borró la apertura) |
| Guardar un movimiento devuelve 500 | [C-09](../errores/registro-de-errores.md#c-09) |
| El reajuste con ítems no funciona | [C-03](../errores/registro-de-errores.md#c-03) |
| Ver el detalle de una venta devuelve 500 | [C-04](../errores/registro-de-errores.md#c-04) |
| Ningún pago dice «Pago Inicial» | [A-06](../errores/registro-de-errores.md#a-06) |
| Dinero que sale de caja por una compra anulada y no vuelve | [C-12](../errores/registro-de-errores.md#c-12) |

## Consultas de diagnóstico

```sql
-- Saldo en efectivo de una caja, calculado a mano
SELECT
  SUM(CASE WHEN tipo='ingreso' AND medio_pago='efectivo' THEN monto
           WHEN tipo='ingreso' AND medio_pago='mixto'    THEN monto_efectivo ELSE 0 END)
- SUM(CASE WHEN tipo='egreso'  AND medio_pago='efectivo' THEN monto
           WHEN tipo='egreso'  AND medio_pago='mixto'    THEN monto_efectivo ELSE 0 END)
  AS saldo_efectivo
FROM movimientos_caja WHERE caja_id = ?;

-- Movimientos de pago sin enlace (los que se duplican en el feed)
SELECT id, caja_id, monto, descripcion FROM movimientos_caja
WHERE pago_id IS NULL AND venta_id IS NULL AND compra_id IS NULL
  AND (descripcion LIKE 'PAGO INICIAL:%' OR descripcion LIKE 'Pago de %');

-- Cierres con diferencia
SELECT id, fecha_cierre, monto_final, saldo_fisico, diferencia
FROM cajas WHERE estado='cerrada' AND ABS(diferencia) > 0.01
ORDER BY ABS(diferencia) DESC LIMIT 20;

-- ¿Hay más de una caja abierta?
SELECT id, fecha_apertura, user_id FROM cajas WHERE estado='abierta';
```
