# Reglas de negocio e invariantes

Las reglas que sostienen la corrección del sistema. Cada una lleva por qué existe, cómo
comprobar que se cumple, y si hoy se está cumpliendo.

Romper cualquiera de ellas produce un número equivocado que **no salta a la vista**:
la caja cuadra, el reporte se genera, nadie ve un error. Por eso están escritas.

---

## Grupo 1 — Dinero

### R1.1 · `movimientos_caja` es la única fuente del saldo

> Ningún saldo se calcula sumando `pagos` o `ventas`. Se suma **solo** `movimientos_caja`.

**Por qué:** `PagoController` y `VentaController` ya crean cada uno su propio
`MovimientoCaja`. Volver a sumar desde las tablas de origen cuenta el mismo dinero dos
veces. Este bug ya ocurrió en este proyecto; los comentarios de `CajaService` existen
por eso.

**Dónde vive:** `CajaService::calcularBalance()` y `obtenerResumen()`.

**Comprobación:**

```sql
-- El saldo en efectivo de una caja debe salir solo de movimientos_caja
SELECT
  SUM(CASE WHEN tipo='ingreso' AND medio_pago='efectivo' THEN monto
           WHEN tipo='ingreso' AND medio_pago='mixto'    THEN monto_efectivo ELSE 0 END)
- SUM(CASE WHEN tipo='egreso'  AND medio_pago='efectivo' THEN monto
           WHEN tipo='egreso'  AND medio_pago='mixto'    THEN monto_efectivo ELSE 0 END)
  AS saldo_efectivo
FROM movimientos_caja WHERE caja_id = ?;
```

**Estado:** ✅ **se cumple** en la aritmética del saldo.
⚠️ **se incumple en el listado**: `obtenerResumen()` arma el feed combinando movimientos
manuales + pagos + ventas, y el pago inicial entra por las dos vías porque le falta
`pago_id`. Ver [C-05](errores/registro-de-errores.md#c-05).

---

### R1.2 · Todo movimiento automático lleva su enlace de origen

> Un `MovimientoCaja` que nace de un pago lleva `pago_id`. De una venta, `venta_id`.
> De una compra, `compra_id`. Solo los movimientos **manuales** tienen los tres en NULL.

**Por qué:** es lo que permite distinguir en el feed qué es editable y qué no, evitar
que el mismo hecho se liste dos veces, y localizar el movimiento de un pago sin
adivinar por descripción y ventana de tiempo.

**Comprobación — no debe devolver ninguna fila:**

```sql
SELECT id, monto, descripcion FROM movimientos_caja
WHERE pago_id IS NULL AND venta_id IS NULL AND compra_id IS NULL
  AND (descripcion LIKE 'PAGO INICIAL:%'
    OR descripcion LIKE 'Pago de %'
    OR descripcion LIKE 'VENTA DIRECTA POS%');
```

**Estado:** ❌ **se incumple.** `ClienteIngresoController::store()` crea el movimiento del
pago inicial sin `pago_id`. Ver [C-05](errores/registro-de-errores.md#c-05).

---

### R1.3 · El mixto se reparte; el digital nunca toca el efectivo físico

> `medio_pago = 'mixto'` reparte el importe entre `monto_efectivo` + `monto_yape`.
> El saldo en efectivo = movimientos en efectivo + **la parte en efectivo** de los mixtos.
> Yape nunca afecta al dinero del cajón.

**Por qué:** el arqueo cuenta billetes. Si Yape sumara al efectivo, todo cierre marcaría
un faltante igual a lo cobrado por Yape.

**Invariante:** para toda fila con `medio_pago='mixto'`:
`monto_efectivo + monto_yape = monto` exactamente al céntimo. La consulta detecta
también las diferencias históricas de S/0,01.

```sql
SELECT id, monto, monto_efectivo, monto_yape,
       ABS(COALESCE(monto_efectivo,0)+COALESCE(monto_yape,0)-monto) AS desvio
FROM movimientos_caja
WHERE medio_pago='mixto'
  AND COALESCE(monto_efectivo,0)+COALESCE(monto_yape,0) <> monto;
```

La comparación exacta se aplica al registrar o editar movimientos manuales, cambiar
el medio de pago, cobrar, registrar adelantos, vender en barra y pagar compras desde
caja. Las devoluciones de compras históricas conservan el desglose del egreso original
para compensar exactamente lo que registró ese movimiento.

**Matiz:** `PagoController` no crea *una* fila mixta — crea **dos filas**, una `efectivo`
y otra `yape`. El saldo usa ambas filas. Al cambiar el medio, se actualiza el
movimiento principal y las filas auxiliares quedan a cero para conservar el historial.

---

### R1.4 · La apertura entra al saldo pero no es una venta

> El movimiento «Apertura de caja» **sí** cuenta para el saldo esperado (es dinero
> físico en el cajón) y **no** cuenta como ingreso por ventas.

**Por qué:** el fondo fijo tiene que estar al contar el cajón, pero no es facturación
del turno.

**Cómo se implementa:** por comparación literal de la descripción.
`calcularBalance()` la incluye; `obtenerResumen()`, `CajaController::historial` y
`ReporteController` la excluyen con `where('descripcion', '!=', 'Apertura de caja')`.

**Estado:** ✅ se cumple, pero **es frágil**: depende de una cadena escrita a mano en
cinco archivos. Cambiar el texto rompe todos los cálculos en silencio. Y el movimiento
se puede borrar desde `DELETE /movimientos/{id}`, lo que restaría el fondo fijo del
saldo — ver [A-03](errores/registro-de-errores.md#a-03).

---

### R1.5 · El arqueo separa lo teórico de lo contado

> Al cerrar caja se guardan tres números:
> `monto_final` (teórico, calculado), `saldo_fisico` (contado a mano) y
> `diferencia = saldo_fisico − monto_final`.

Positiva = sobrante. Negativa = faltante. La diferencia **nunca se corrige sola**: se
guarda para que quede constancia.

**Estado:** ✅ se cumple (`CajaService::cerrarCaja`).

---

### R1.6 · Casi todo endpoint de escritura exige caja abierta

> Sin caja abierta no se cobra, no se vende, no se registra un ingreso.
> El frontend difumina el dashboard detrás de `AperturaCajaModal` cuando `abierta === false`.

**Estado:** ✅ se cumple en `POST /ingresos` (422), `POST /pagos` (400),
`POST /ventas/directa` (422), `POST /movimientos` (400), `POST /compras` con
`pagado_de_caja` (422).

⚠️ **No se exige** en `POST /consumos`, `POST /consumos/multa`, `POST /alquileres`,
`POST /visitas/{id}/personas`. Se puede cargar consumo a una visita con la caja cerrada.
Es discutible si debería bloquearse: la visita ya existía. Pendiente de decisión.

---

## Grupo 2 — Existencias y costo

### R2.1 · `InventarioCostoService` es la única vía para mover stock

> Ningún controlador llama a `increment`/`decrement` sobre `inventario` por su cuenta.
> Toda entrada y toda salida pasan por `registrarEntrada()` / `registrarSalida()` /
> `revertirSalida()`.

**Por qué:** antes el stock se tocaba con `increment` sueltos desde cuatro controladores.
No quedaba rastro de nada y no había forma de saber cuánto costaba lo que se vendía.

**Comprobación — el kardex debe reconstruir el stock:**

```sql
SELECT p.id, p.nombre, i.stock_actual,
       COALESCE(SUM(mi.cantidad), 0) AS suma_kardex,
       i.stock_actual - COALESCE(SUM(mi.cantidad), 0) AS descuadre
FROM productos p
JOIN inventario i ON i.producto_id = p.id
LEFT JOIN movimientos_inventario mi ON mi.producto_id = p.id
WHERE p.requiere_preparacion = 0
GROUP BY p.id, p.nombre, i.stock_actual
HAVING descuadre <> 0;
```

**Estado:** ❌ **se incumple en cuatro sitios.** Es la regla más rota del sistema:

| Dónde | Qué hace mal | Defecto |
|---|---|---|
| `ClienteIngresoController::store` paso 6 | Crea consumos sin descontar nada | [C-02](errores/registro-de-errores.md#c-02) |
| `MovimientoCajaController::store` | `increment('stock')` sobre una columna inexistente | [C-03](errores/registro-de-errores.md#c-03) |
| `ServicioClienteController::destroy` | `increment('stock_actual')` directo, sin kardex | [C-08](errores/registro-de-errores.md#c-08) |
| `AlquilerController::store` | Crea el consumo sin descontar | [C-10](errores/registro-de-errores.md#c-10) |

Con 12 filas de kardex frente a 4986 consumos, la consulta de arriba devuelve descuadre
en prácticamente todo el catálogo.

---

### R2.2 · El costo promedio SOLO lo mueven las entradas

> ```
> nuevoCosto = (stock × costoActual + unidades × costoEntrada) / (stock + unidades)
> ```
> Una venta consume stock al costo vigente **pero nunca lo recalcula**.

**Por qué:** el costo promedio describe lo que se pagó por lo que hay. Vender no cambia
lo que costó comprarlo.

Si no había stock, o no había costo cargado, el promedio no tiene con qué mezclarse y el
costo de esa entrada pasa a ser el vigente.

**Estado:** ✅ se cumple (`InventarioCostoService::registrarEntrada`).

---

### R2.3 · `CompraController` es el único que puede mover el costo

> Solo la compra conoce el precio pagado, así que es el único punto que recalcula el
> promedio ponderado. `POST /inventario/{id}/stock` quedó solo para ajustes y mermas:
> exige `motivo` y **no toca el promedio**.

**Estado:** ✅ se cumple. `updateStock()` llama a `registrarEntrada(..., costo: null, ...)`,
y con `$costoUnitario === null` el servicio no toca `costo_unitario`.

Excepción legítima: `POST /inventario/costos-pendientes` (carga inicial de costos) y
`POST /inventario` al crear un producto con `costo_unitario`. Ambos son la primera carga,
no una mezcla.

⚠️ `InventarioController::convertirServicioAProducto` fija `stock_actual` directamente al
crear la fila de inventario, sin kardex. Ver [M-14](errores/registro-de-errores.md#m-14).

---

### R2.4 · Toda salida congela el costo en su línea

> `venta_detalles.costo_unitario` y `consumos_visitas.costo_unitario` guardan el costo
> **del momento de la venta**. El reporte lee ese valor congelado, **nunca** el vigente.

**Por qué:** si el reporte leyera el costo actual, la utilidad de un período ya cerrado
cambiaría cada vez que el proveedor sube de precio. Un informe de enero no puede moverse
en marzo.

Es la misma razón por la que ya se congelaba `precio_unitario`.

**Comprobación:**

```sql
-- Líneas de venta con producto costeado pero sin costo congelado
SELECT vd.id, vd.created_at, p.nombre, p.costo_unitario AS costo_hoy
FROM venta_detalles vd JOIN productos p ON p.id = vd.producto_id
WHERE vd.costo_unitario IS NULL AND p.costo_unitario IS NOT NULL;
```

**Estado:** ⚠️ **parcial.** `VentaController` y `ConsumoController` lo congelan
correctamente. `ClienteIngresoController` y `AlquilerController` **no**
([C-02](errores/registro-de-errores.md#c-02), [C-10](errores/registro-de-errores.md#c-10)).

---

### R2.5 · Una devolución repone al costo con el que salió

> `revertirSalida()` toma `costo_unitario` del **movimiento original**, no del producto.

**Por qué:** reponer al costo vigente mezclaría en el promedio un precio que nadie pagó
por esas unidades concretas.

**Estado:** ✅ se cumple. `ConsumoController::destroy` busca la salida con `buscarSalida()`
y la revierte. Si no encuentra salida (consumo anterior al kardex) se limita a devolver
las unidades, que es lo correcto.

---

### R2.6 · `costo_unitario` NULL es distinto de cero

> NULL significa «no se ha costeado todavía». Cero significa «costó cero».
> La interfaz escribe **«sin costo»** en vez de inventar un margen igual al precio.

**Por qué:** presentar un margen del 100 % sobre un producto sin costear es peor que no
presentar nada: parece un dato y no lo es.

`GET /inventario/costos-pendientes` lista los que faltan; el reporte de ganancias informa
`productos_sin_costo` y `unidades_sin_costo`, y el KPI del inventario deja fuera de la
ganancia lo que no está costeado y publica su cobertura (`productos_venta_costeados` de
`productos_venta`).

**Estado:** ✅ el mecanismo funciona, y desde el 17/08/2026 también lo respeta
`InventarioController::getStats()`, que hacía `costo_unitario ?? 0` y reportaba
S/ 14 013.50 de ganancia potencial sobre un almacén con S/ 75.50 de costo conocido.
⚠️ **Solo 4 de 66 productos tienen costo cargado**, así que las cifras siguen siendo
incompletas mientras no se carguen los demás. Ver
[A-15](errores/registro-de-errores.md#a-15).

---

### R2.8 · Un artículo de alquiler no se valoriza a precio de venta

> El ropero (toallas, sandalias, shorts) no entra en `valor_venta` ni en
> `ganancia_potencial`. Se informa aparte por `valor_ropero`: lo que costaría reponerlo.

**Por qué:** un alquiler se presta y vuelve, y devolverlo **no repone el stock**
(ver [R2.9](#r29--los-alquileres-no-registran-merma-al-perderse) y
[flujos/05](flujos/05-llaves-y-alquileres.md)). Multiplicar la tarifa de préstamo por el
stock describe una venta que nunca ocurre: 507 toallas de S/ 3 no son S/ 1 521 por cobrar,
son la misma toalla prestada muchas veces. Y como el costo de compra se amortiza entre
todos esos préstamos, `precio − costo` tampoco es la ganancia de un préstamo: con los
datos que hay hoy, esa cifra no es calculable.

El detector es `Producto::esAlquiler()`, que mira el flag `es_alquiler` y también
`categoria = 'Alquiler'` por los productos antiguos que solo la tienen.

**Estado:** ✅ desde el 17/08/2026. Nueve artículos de ropero estaban cargados como
productos de venta y aportaban S/ 7 546 de valor ficticio; los corrige la migración
`marcar_ropero_como_alquiler`, cuya lista de nombres vive en
`app/Support/RoperoDelCatalogo.php`.

---

### R2.7 · Los productos de preparación no llevan existencias

> `requiere_preparacion = 1` significa stock infinito: no genera kardex y no consume
> costo. Un café que se arma al momento no tiene unidades que contar.

`InventarioCostoService::llevaStock()` es el único punto que decide esto.

**Estado:** ✅ se cumple en `VentaController` y `ConsumoController`.
⚠️ `ServicioClienteController::destroy` **les devuelve stock** aunque nunca se descontó,
inflando el inventario. Ver [C-08](errores/registro-de-errores.md#c-08).

---

### R2.8 · Una salida por hecho consumado puede dejar el stock en negativo

> `registrarSalida(..., $validarStock: false)` se usa cuando la salida registra algo que
> **ya ocurrió** (una toalla que ya se perdió, un conteo físico a la baja). El stock
> puede quedar negativo porque la realidad ya lo dejó así.

**Por qué:** forzarlo a cero escondería el descuadre, que es justo lo que hay que ver.

**Estado:** ✅ se cumple en `InventarioController::updateStock` y en la anulación de
compras. Las ventas y consumos sí validan stock y fallan si no alcanza.

---

### R2.9 · Los alquileres no registran merma al perderse

> `AlquilerController::reportarPerdida()` **no** descuenta stock a propósito: esas
> unidades ya salieron del inventario cuando se cargaron como consumo. Volver a
> descontarlas contaría el costo dos veces.

**Estado:** ⚠️ **la premisa es cierta solo por una vía.** Es correcta para los alquileres
creados con `POST /consumos` (que sí descuenta) y **falsa** para los creados con
`POST /alquileres` o desde el modal de ingreso, que no descuentan nada
([C-10](errores/registro-de-errores.md#c-10), [C-02](errores/registro-de-errores.md#c-02)).

---

## Grupo 3 — Ganancias

### R3.1 · Una compra pagada de caja no es gasto del período

> El egreso sale del efectivo, pero **ese dinero se convirtió en inventario**. Se
> reconocerá como costo cuando el producto se venda.
> `GananciaController::gastosOperativos` excluye los egresos con `compra_id`.

**Por qué:** sin esa exclusión el costo de la mercadería se resta dos veces — una como
gasto, otra como costo de la venta.

**Estado:** ✅ se cumple.

---

### R3.2 · Las tres categorías de ingreso son mutuamente excluyentes

> `utilidad_neta = utilidad_bruta + ingresos_servicios + otros_ingresos − mermas − gastos`
>
> Cada fila de `consumos_visitas` debe caer en **exactamente una** categoría:
>
> | Categoría | Criterio |
> |---|---|
> | Venta de producto | `producto_id` no nulo **y** descripción sin `MULTA`/`PERDIDA` |
> | Ingreso de servicio | `servicio_id` no nulo |
> | Otros ingresos | descripción con `MULTA` o `PERDIDA` |

**Estado:** ❌ **se incumple.** La multa por llave perdida trae `servicio_id`
**y** descripción `MULTA: LLAVE N° … PERDIDA`, así que cae en dos categorías y se suma
dos veces. Ver [C-11](errores/registro-de-errores.md#c-11).

**Comprobación — no debe devolver filas:**

```sql
SELECT id, servicio_id, descripcion, subtotal FROM consumos_visitas
WHERE servicio_id IS NOT NULL
  AND (descripcion LIKE 'MULTA%' OR descripcion LIKE '%PERDIDA%');
```

---

### R3.3 · Las multas no son venta de producto

> Un consumo de multa lleva `producto_id` (la toalla perdida) pero su `precio_unitario`
> es el **importe de la penalidad**, no el precio del producto. Contarlo como venta
> inventaría un margen enorme sobre una unidad que nunca se vendió.

**Estado:** ✅ se cumple en `lineasDeProducto()`.
❌ **no se aplica** en `serieDiaria()`, así que el gráfico y la tabla del mismo panel no
cuadran. Ver [M-10](errores/registro-de-errores.md#m-10).

---

### R3.4 · Los servicios no tienen costo de mercadería

> Entradas, duchas y masajes son utilidad completa en el reporte. No significa que sean
> gratis de producir: el agua, la leña y el sueldo salen de los **gastos operativos**,
> que se restan una sola vez más abajo.

**Estado:** ✅ se cumple, y está bien documentado en el propio controlador.

---

### R3.5 · Criterio devengado vs percibido — mezcla conocida

> Los ingresos del reporte de ganancias son **devengados** (se cuentan los consumos,
> se hayan cobrado o no). Los gastos operativos son **percibidos** (salen de
> `movimientos_caja`).

No es un defecto pero **hay que saberlo al leer el número**: una visita con S/80 de
consumos impagos ya suma a la utilidad. Combinado con
[A-08](errores/registro-de-errores.md#a-08) (se puede finalizar una visita sin cobrar),
la utilidad puede incluir dinero que nunca entró.

**Pendiente de decisión con el negocio.**

---

## Grupo 4 — Visitas, llaves y roles

### R4.1 · Una visita activa bloquea sus llaves

> Al asignar una llave pasa a `en uso`. Al finalizar o cancelar la visita vuelve a
> `disponible`.

**Estado:** ✅ se cumple, con bloqueo pesimista (`lockForUpdate`) en el ingreso para
evitar que dos recepcionistas asignen la misma llave.

⚠️ Las llaves marcadas `perdido` **también** vuelven a `disponible`, lo que contradice
el flujo de multa. Ver [A-09](errores/registro-de-errores.md#a-09).

---

### R4.2 · No se modifica una visita que no está activa

> Consumos, llaves, personas y alquileres solo se tocan mientras `estado = 'activo'`.

**Estado:** ✅ se cumple en `ConsumoController::store` y `destroy`, `registrarMulta`,
`gestionarLlaves`, `agregarPersona`, `quitarPersona`, `AlquilerController::store`.

⚠️ **No se comprueba** en `ConsumoController::entregar` ni `iniciarTimer`, ni en
`AlquilerController::retornar` ni `reportarPerdida`.

---

### R4.3 · No se finaliza una visita con alquileres sin devolver

**Estado:** ✅ se cumple. `finalizarVisita` cuenta los alquileres `en uso` y devuelve 422.

---

### R4.4 · No se finaliza una visita con la cuenta impaga

**Estado:** ❌ **no existe esta validación.** Ver [A-08](errores/registro-de-errores.md#a-08).

**Comprobación de cuántas visitas se cerraron debiendo:**

```sql
SELECT v.id, c.nombre,
       COALESCE(SUM(DISTINCT cv.subtotal), 0) AS consumido,
       COALESCE(p.pagado, 0) AS pagado
FROM visitas v
JOIN clientes c ON c.id = v.cliente_id
LEFT JOIN consumos_visitas cv ON cv.visita_id = v.id
LEFT JOIN (SELECT visita_id, SUM(monto_total) pagado FROM pagos
           WHERE estado='completado' GROUP BY visita_id) p ON p.visita_id = v.id
WHERE v.estado = 'completado'
GROUP BY v.id, c.nombre, p.pagado
HAVING consumido - pagado > 0.01;
```

---

### R4.5 · El control de rol del servidor es la única restricción real

> Ocultar un botón en React no es una restricción. Cualquier usuario autenticado puede
> llamar a cualquier endpoint que no esté detrás de `rol:Administrador`.

**Lo que sí está protegido:** `/compras`, `/proveedores`,
`/inventario/costos-pendientes`, `/reportes/ganancias`.

**Lo que no:** todo lo demás — incluidos borrar clientes, borrar visitas, borrar
movimientos de caja, cerrar caja y editar el inventario.

`VerificarRol` acepta `Admin` como alias de `Administrador` porque las bases armadas a
mano usan ese valor.

**Estado:** ⚠️ es una decisión de diseño consciente, pero deja fuera
`GET /users` ([A-01](errores/registro-de-errores.md#a-01)) y `GET /fix-caja`
([A-02](errores/registro-de-errores.md#a-02)), que sí deberían estar cerrados.

---

## Resumen de cumplimiento

| Regla | Estado |
|---|---|
| R1.1 `movimientos_caja` fuente única | ⚠️ el saldo sí, el listado no |
| R1.2 Enlace de origen en movimientos automáticos | ❌ falta en el pago inicial |
| R1.3 Reparto del mixto | ✅ |
| R1.4 Apertura al saldo, no a ventas | ✅ frágil (depende de una cadena) |
| R1.5 Arqueo teórico vs contado | ✅ |
| R1.6 Caja abierta para escribir | ✅ parcial |
| R2.1 Servicio única vía del stock | ❌ **cuatro incumplimientos** |
| R2.2 El costo lo mueven las entradas | ✅ |
| R2.3 Solo la compra mueve el costo | ✅ |
| R2.4 Congelar el costo en cada salida | ⚠️ dos vías no lo hacen |
| R2.5 Devolver al costo original | ✅ |
| R2.6 NULL ≠ 0 | ✅ mecanismo · ❌ sin datos cargados |
| R2.7 Preparación sin existencias | ⚠️ la cancelación les suma stock |
| R2.8 Salida por hecho consumado | ✅ |
| R2.9 Alquiler perdido sin merma | ⚠️ premisa falsa por dos vías |
| R3.1 Compra ≠ gasto del período | ✅ |
| R3.2 Categorías excluyentes | ❌ multa de llave se cuenta dos veces |
| R3.3 Multas no son venta | ⚠️ la serie diaria no lo aplica |
| R3.4 Servicios sin costo de mercadería | ✅ |
| R3.5 Devengado vs percibido | ⚠️ documentado, pendiente de decisión |
| R4.1 Llaves bloqueadas | ✅ salvo las perdidas |
| R4.2 No tocar visitas no activas | ⚠️ falta en 4 endpoints |
| R4.3 No finalizar con alquileres | ✅ |
| R4.4 No finalizar con deuda | ❌ no existe |
| R4.5 Rol solo en 5 rutas | ⚠️ por diseño, con 2 huecos |
