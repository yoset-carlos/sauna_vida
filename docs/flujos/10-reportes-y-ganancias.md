# Flujo 10 — Reportes y ganancias

Cinco reportes distintos, generados en el servidor y renderizados a PDF en el cliente con
`jspdf` + `jspdf-autotable`. Los gráficos usan `recharts`.

| Reporte | Endpoint | Quién |
|---|---|---|
| Acta de turno | `GET /reporte/session`, `/reporte/caja/{id}` | 👤 |
| Reporte por rango | `GET /reporte/rango` | 👤 (el frontend no lo usa) |
| Reporte de inventario | `GET /reporte/inventario` | 👤 |
| Panel principal | `GET /dashboard/stats` | 👤 |
| **Ganancias** | `GET /reportes/ganancias` | 🔑 Administrador |

---

## Acta de turno

`ReporteTurno.tsx` y `ActaCierreModal.tsx`. Es el documento que firma el cajero al cerrar.

`sessionReport()` usa la caja activa, o **la última cerrada** si no hay ninguna abierta.
404 si no existe ninguna caja.

Contenido:

| Bloque | Qué trae |
|---|---|
| `caja_info` | Apertura, cierre, cajero, monto inicial/final, saldo físico, diferencia |
| `pagos_metodo` | Ingresos agrupados por `medio_pago` |
| `flujo_caja` | Totales de ingreso vs egreso |
| `visitas_resumen` | Adultos, niños y número de visitas del turno |
| `consumos_resumen` | Consumos + detalles de venta, agrupados por ítem y categoría |
| `alquileres_resumen` | Alquileres del turno por estado, valorizados |
| `egresos_detalle` | Cada gasto con descripción, monto y hora |
| `pagos_dia` | Listado cronológico: cobros de cuenta + ventas directas |
| `anulaciones_dia` | Pagos anulados — **siempre vacío**, ver abajo |
| `ventas_cliente` | Total gastado por cliente, agrupado por visita |
| `desglose_auditoria` | El turno como una fila |

### `anulaciones_dia` siempre está vacío

Lee `pagos` con `estado = 'anulado'`, `motivo_anulacion` y `usuario_anulador_id` —
columnas que existen en la base. **Pero no hay ningún endpoint que anule un pago.**
Ninguna ruta escribe `anulado`. El bloque es una funcionalidad diseñada a la que le falta
el controlador.

---

## Reporte por rango — `GET /reporte/rango`

`?desde=&hasta=`, ambos requeridos. Se adapta según el tamaño del rango:

| Rango | `desglose_auditoria.tipo` |
|---|---|
| Un solo día | `"turnos"` — una fila por caja de ese día |
| Varios días | `"dias"` — una fila por día, con efectivo, yape, gastos y neto |

> ⚠️ **El frontend no llama a este endpoint.** Usa `/reporte/session`,
> `/reporte/caja/{id}` y `/reporte/inventario`.
>
> ⚠️ Con un rango de un solo día llama a `obtenerResumen()` **por cada caja** dentro de
> un bucle. Es el mismo patrón que hubo que quitar de `/caja/historial`, donde disparaba
> ~2700 consultas y agotaba el timeout. Con pocas cajas por día no duele, pero está ahí.
>
> ❌ `ventas_total` suma todos los ingresos que no sean apertura, **incluida la
> `DEVOLUCION POR ANULACION DE COMPRA`**, que no es una venta
> ([M-12](../errores/registro-de-errores.md#m-12)).

---

## Reporte de inventario — `GET /reporte/inventario`

`?desde=&hasta=`, por defecto la semana en curso. `InventoryDetailedReport.tsx`.

| Bloque | Qué trae |
|---|---|
| `top_sellers` | Los 10 más vendidos, uniendo barra + cuenta de visita |
| `bajas` | Mermas y ajustes negativos del kardex, valorizados al costo de salida |
| `stock_status` | Actual vs mínimo, con estado `OK` / `REPONER` / `AGOTADO` |
| `total_perdida` | Suma de las bajas |

### El margen sale del costo real

```php
'margen' => ($sinCosto && $costo <= 0) ? 'Sin costo'
                                       : 'S/ ' . number_format($ingresos - $costo, 2),
```

Antes se calculaba como el **40 % fijo** de los ingresos: un número inventado que no
dependía de ningún dato. Ahora sale del `costo_unitario` congelado en cada línea, y
cuando no hay costo lo dice en vez de fingirlo.

`stock_status` usa `<=` para `REPONER`, coincidiendo con `InventarioController` y
discrepando de `DashboardController` ([A-14](../errores/registro-de-errores.md#a-14)).

---

## Panel principal — `GET /dashboard/stats`

La respuesta más pesada del sistema. Alimenta el panel entero en una sola petición
(refrescada con `setInterval` de 30 s).

Las cuatro tarjetas superiores llevan cada una el color de lo que miden: aforo azul,
ingresos verde, caja violeta, llaves ámbar.

| Campo | Qué es |
|---|---|
| `balance` | Efectivo en caja ahora |
| `ingresos_caja_actual` / `egresos_caja_actual` | Del turno |
| `servicios_hoy` | Consumos con `servicio_id` de hoy |
| `alertas_stock` (+ `_detalle`) | Productos bajo mínimo |
| `clientes_activos` | Visitas en estado `activo` |
| `actividad_reciente` | Visitas, pagos, egresos y ventas mezclados, 8 más recientes |
| `grafico_ingresos` | Últimos 7 días: ingresos vs gastos |
| `grafico_categorias` | Servicios vs productos, hoy |
| `servicios_breakdown` | Top 3 servicios de hoy |
| `alquileres_resumen` | Cuántas unidades de cada producto de alquiler están fuera |
| `ventas_productos_top` / `_all` / `_total` | Productos vendidos hoy, con clientes |
| `llaves_pendientes` | Llaves en manos de visitas activas |
| `pedidos_pendientes` | Comandas de barra/cocina |
| `duchas_activas` | Temporizadores en curso |

> ❌ `grafico_ingresos` suma `Pago::whereDate(...)->sum('monto_total')` **sin filtrar por
> `estado = 'completado'`**: cuenta pagos anulados y pendientes. Es la primera cifra que
> ve el dueño y no coincide con el arqueo ni con el acta de turno.
> Ver [A-13](../errores/registro-de-errores.md#a-13).
>
> ⚠️ `alertas_stock` usa `<` estricto mientras Inventario usa `<=`
> ([A-14](../errores/registro-de-errores.md#a-14)).

`alquileres_resumen` calcula `stock_total = stock_actual + en_uso` y fuerza un mínimo de 1
para que la barra de progreso no divida por cero.

---

## Reporte de ganancias — `GET /reportes/ganancias` 🔑

`GananciasPanel.tsx`. **Solo Administrador**, con middleware real.

### La fórmula

```
utilidad_bruta = ingresos_productos − costo_productos

utilidad_neta  = utilidad_bruta
               + ingresos_servicios
               + otros_ingresos
               − mermas_valorizadas
               − gastos_operativos
```

### Las tres categorías de ingreso

Los productos se venden por **dos caminos** que hay que sumar juntos: la barra
(`venta_detalles`) y la cuenta de la visita (`consumos_visitas`). Ambos guardan el costo
congelado.

| Categoría | Criterio | Costo |
|---|---|---|
| **Venta de producto** | `producto_id` no nulo y descripción **sin** `MULTA`/`PERDIDA` | El congelado en la línea |
| **Ingreso de servicio** | `servicio_id` no nulo | Ninguno |
| **Otros ingresos** | Descripción con `MULTA` o `PERDIDA` | Ninguno |

**Por qué se excluyen las multas de las ventas de producto:** llevan `producto_id` (la
toalla perdida) pero su `precio_unitario` es el importe de la penalidad, no el precio del
producto. Contarlas como venta inventaría un margen enorme sobre una unidad que nunca se
vendió.

**Por qué los servicios no tienen costo:** entradas, duchas y masajes no consumen
mercadería. No significa que sean gratis de producir — el agua, la leña y el sueldo salen
de los gastos operativos, que se restan una sola vez más abajo.

> ❌ **Las tres categorías deberían ser excluyentes y no lo son.** La multa por llave
> perdida lleva `servicio_id` **y** descripción `MULTA: LLAVE N° … PERDIDA`, así que
> entra en «ingresos de servicio» **y** en «otros ingresos». Cada llave perdida infla la
> utilidad neta por el doble de la multa.
> Ver [C-11](../errores/registro-de-errores.md#c-11).

### Gastos operativos

```php
DB::table('movimientos_caja')->where('tipo','egreso')->whereNull('compra_id')->sum('monto')
```

**La exclusión de `compra_id` es la clave.** Ese dinero no se gastó, se convirtió en
inventario, y ya se reconoce como costo cuando el producto se vende. Sin la exclusión, el
costo de la mercadería se restaría dos veces.

### Mermas valorizadas

Movimientos de kardex de tipo `merma` o `ajuste` con `cantidad < 0`, valorizados al costo
con el que salieron.

⚠️ Incluye los ajustes negativos por «Corrección desde la ficha del producto», que son
correcciones de conteo, no necesariamente pérdidas. Se restan de la utilidad igual.

### El aviso de costos incompletos

```json
"productos_sin_costo": 75,
"unidades_sin_costo": 0
```

Mientras queden productos sin costear, el costo reportado está **por debajo** del real y
la interfaz debe advertirlo en vez de presentar el número como cerrado. El sistema lo
hace bien: informa el conteo global y marca `sin_costo: true` en cada línea afectada.

> ❌ **Con 75 productos sin costo, todo el bloque de costo y margen es ficticio.**
> `COALESCE(costo_unitario, 0)` da costo ≈ 0, utilidad bruta ≈ ingresos completos y
> margen ≈ 100 %. Ver [A-15](../errores/registro-de-errores.md#a-15).

### La serie diaria no cuadra con el resumen

```php
// lineasDeProducto()  → excluye las multas
// serieDiaria()       → NO las excluye
```

La suma del gráfico es mayor que `ingresos_productos` de la tabla, en el mismo panel.
Ver [M-10](../errores/registro-de-errores.md#m-10).

---

## Criterio devengado vs percibido

Hay una mezcla que conviene saber al leer los números:

| | Criterio |
|---|---|
| Ingresos de producto y servicio | **Devengado** — se cuenta el consumo, se haya cobrado o no |
| Gastos operativos | **Percibido** — salen de `movimientos_caja` |

Una visita con S/80 de consumos impagos ya suma a la utilidad. Combinado con
[A-08](../errores/registro-de-errores.md#a-08) (se puede finalizar una visita sin cobrar),
la utilidad puede incluir dinero que nunca entró.

No es un defecto, es una decisión contable — pero **está sin declarar** y conviene
confirmarla con el negocio.

---

## Resumen de fiabilidad de cada reporte

| Reporte | Fiabilidad hoy |
|---|---|
| Acta de turno | 🟡 correcta salvo el bloque de anulaciones (vacío) y las ventas duplicadas del feed |
| Reporte por rango | 🟡 cuenta devoluciones de compra como venta; no lo usa la interfaz |
| Reporte de inventario | 🟡 bien construido, pero sin costos cargados el margen es ficticio |
| Panel principal | 🟠 el gráfico de ingresos incluye pagos anulados |
| **Ganancias** | 🔴 doble conteo de multas + costos sin cargar |

## Consultas de verificación

```sql
-- Consumos que caen en DOS categorías (deberían ser cero)
SELECT id, servicio_id, producto_id, descripcion, subtotal
FROM consumos_visitas
WHERE servicio_id IS NOT NULL
  AND (descripcion LIKE 'MULTA%' OR descripcion LIKE '%PERDIDA%');

-- Reconstruir ingresos_productos a mano para un mes
SELECT ROUND(SUM(t.ingresos), 2) AS ingresos_productos,
       ROUND(SUM(t.costo), 2)    AS costo_productos
FROM (
  SELECT SUM(subtotal) ingresos, SUM(cantidad * COALESCE(costo_unitario,0)) costo
  FROM venta_detalles WHERE created_at BETWEEN '2026-08-01' AND '2026-08-31 23:59:59'
  UNION ALL
  SELECT SUM(subtotal), SUM(cantidad * COALESCE(costo_unitario,0))
  FROM consumos_visitas
  WHERE created_at BETWEEN '2026-08-01' AND '2026-08-31 23:59:59'
    AND producto_id IS NOT NULL
    AND (descripcion IS NULL
         OR (descripcion NOT LIKE 'MULTA%' AND descripcion NOT LIKE '%PERDIDA%'))
) t;

-- Egresos que se cuentan como gasto operativo
SELECT DATE(created_at) dia, SUM(monto) gastos FROM movimientos_caja
WHERE tipo='egreso' AND compra_id IS NULL
  AND created_at BETWEEN '2026-08-01' AND '2026-08-31 23:59:59'
GROUP BY dia ORDER BY dia;
```
