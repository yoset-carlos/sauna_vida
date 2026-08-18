# Flujo 04 — Consumos, comandas y temporizadores

## Qué ve el usuario

1. En la lista de visitas activas, abre una cuenta y pulsa **Agregar consumo**
   (`AgregarConsumoModal`).
2. Elige un producto o servicio del catálogo. El color indica el tipo:
   producto → ámbar, alquiler → azul, servicio → violeta (`tonoDeTipo()`).
3. Si el producto **requiere preparación** (una comanda de cocina), el consumo nace
   `pendiente` y aparece en el panel de pedidos pendientes hasta que barra lo entrega.
4. Si el servicio **controla tiempo** (ducha, masaje), aparece en
   `DuchasActivasPanel` con un temporizador que arranca a mano.
5. Puede borrar un consumo cargado por error: se devuelve el stock **al costo con el que
   salió**.

---

## Agregar un consumo — `POST /consumos`

Es **el único camino que respeta todas las reglas del sistema**.

```
AgregarConsumoModal
   └── POST /consumos { visita_id, producto_id | servicio_id, cantidad }
          ConsumoController::store   [transacción]
             1. visita->estado === 'activo'  ? seguir : 422
             2. precio ← del catálogo (producto->precio o servicio->precio)
             3. costo  ← producto->costo_unitario           ← CONGELADO
             4. ConsumoVisita::create(..., estado: pendiente|entregado)
             5. si llevaStock(producto) → registrarSalida()  ← KARDEX
             6. si categoria === 'Alquiler' → Alquiler::create()
```

### Por qué el costo se congela

`consumos_visitas.costo_unitario` guarda el costo **del momento de la venta**. El reporte
de ganancias lee ese valor y **nunca** el actual del producto.

Si leyera el vigente, la utilidad de un período ya cerrado cambiaría cada vez que el
proveedor sube de precio: un informe de enero se movería en marzo.

### Por qué el kardex va después de crear el consumo

`registrarSalida()` se llama **después** de `ConsumoVisita::create()` para poder
referenciar el consumo desde la fila de kardex
(`referencia_tipo: 'consumo_visita'`, `referencia_id: {id}`). Si no alcanza el stock,
la excepción revierte toda la transacción, incluido el consumo.

### Estado inicial del consumo

| Condición | Estado |
|---|---|
| `producto.requiere_preparacion = 1` | `pendiente` (comanda) |
| Todo lo demás | `entregado` |

`ClienteIngresoController` añade una regla más que este endpoint no tiene: allí un
**servicio con `control_tiempo`** también nace `pendiente`.

## Validaciones que faltan

⚠️ **No comprueba que `producto_id` y `servicio_id` sean excluyentes.** Si llegan los
dos, gana el producto (el `if` va primero) pero el consumo se guarda con **ambos
identificadores**, lo que lo haría contar como venta de producto **y** como ingreso de
servicio en el reporte de ganancias.

---

## Comandas de barra y cocina

```
requiere_preparacion = 1
   → ConsumoVisita nace 'pendiente'
   → aparece en GET /consumos/pendientes y en dashboard/stats.pedidos_pendientes
   → ComandaTicket.tsx imprime el ticket para cocina
   → PATCH /consumos/{id}/entregar  →  estado = 'entregado'
```

`GET /consumos/pendientes` filtra:
- `estado = 'pendiente'`
- la visita sigue `activo`
- y **o bien** tiene `producto_id`, **o bien** es un servicio **sin** `control_tiempo`

La última condición separa las comandas de las duchas: una ducha pendiente no es un
pedido de cocina, es un servicio que aún no arrancó.

> ⚠️ `PATCH /consumos/{id}/entregar` **no comprueba** que el consumo estuviera
> `pendiente` ni que la visita siga activa. Se puede «entregar» dos veces o entregar algo
> de una visita ya cerrada.

Los productos de preparación **no llevan existencias** (stock infinito): un café se arma
al momento. `llevaStock()` devuelve falso y no generan kardex ni consumen costo.

---

## Temporizadores de ducha y masaje

```
servicio.control_tiempo = 1, duracion_minutos = 15
   → el consumo aparece en dashboard/stats.duchas_activas
   → NuevaDuchaModal / DuchasActivasPanel
   → POST /consumos/{id}/iniciar   →  inicio_tiempo = now()
   → DuchaAlertModal avisa al terminar
```

`duchas_activas` devuelve para cada uno:

```json
{ "id": 4321, "visitaId": 1662, "clienteNombre": "Juan Pérez", "llave": 12,
  "startTime": 1755380000000,   // timestamp × 1000, milisegundos
  "duration": 900 }             // segundos (duracion_minutos × 60, por defecto 15 min)
```

`POST /consumos/{id}/iniciar` devuelve **422** si `inicio_tiempo` ya está puesto: el
temporizador solo arranca una vez.

> ⚠️ Tampoco comprueba que la visita siga activa.

---

## Multas y roturas — `POST /consumos/multa`

```json
{ "visita_id": 1662, "monto": 35, "descripcion": "vaso roto" }
```

Crea un `ConsumoVisita` **sin producto ni servicio**, con descripción
`MULTA/ROTURA: VASO ROTO` (se pasa a mayúsculas).

Requiere visita activa. **No exige caja abierta** (a diferencia de los pagos).

Este es el tipo de multa que está **bien clasificado** en el reporte de ganancias: al no
tener `servicio_id` ni `producto_id`, solo entra en «otros ingresos».
Compárese con la multa de llave perdida, que sí tiene `servicio_id` y por eso se cuenta
dos veces ([C-11](../errores/registro-de-errores.md#c-11)).

---

## Borrar un consumo — `DELETE /consumos/{id}`

```
1. visita->estado === 'activo'  ? seguir : 422
2. si es producto y NO requiere_preparacion:
      salida = buscarSalida('consumo_visita', consumo->id)
      si existe → revertirSalida(salida)        ← repone AL COSTO ORIGINAL
      si no     → Inventario::increment(...)    ← consumo anterior al kardex
3. si el producto es de categoría 'Alquiler' → borra el Alquiler 'en uso'
4. si el servicio es 'Multa Llave Perdida' → devuelve la llave a 'en uso'
5. borra el consumo
6. devuelve la visita recargada con las sumas actualizadas
```

### Por qué se repone al costo original

`revertirSalida()` toma `costo_unitario` del **movimiento de salida**, no del producto.
Reponer al costo vigente mezclaría en el promedio un precio que nadie pagó por esas
unidades concretas.

### El paso 4, con detalle

```php
if (preg_match('/N°\s+(\d+)/', $consumo->descripcion, $matches)) {
    $llave = Llave::where('numero', (int) $matches[1])->first();
    if ($llave && $llave->estado === 'perdido') { $llave->update(['estado' => 'en uso']); }
}
```

Extrae el número de llave del texto `MULTA: LLAVE N° 12 PERDIDA`. Es frágil —depende del
formato exacto de la cadena— pero funciona porque solo un sitio la escribe.

⚠️ `$consumo->descripcion` es nullable: pasar null a `preg_match` está deprecado en
PHP 8.1 ([M-05](../errores/registro-de-errores.md#m-05)).

### Los defectos del borrado

> ❌ **El paso 3 borra el alquiler entero sin mirar la cantidad.** Si el cliente alquiló
> 3 toallas en dos consumos separados, borrar uno elimina el registro de las tres.
> Ver [M-01](../errores/registro-de-errores.md#m-01).
>
> ⚠️ **El paso 2 usa `! $consumo->producto->requiere_preparacion` como condición**,
> mientras que la salida se registró con `llevaStock($producto)`. Hoy las dos expresan
> lo mismo, pero si `llevaStock()` gana una condición más, dejan de coincidir y el
> borrado repondrá stock que nunca salió.

---

## Tablas que se tocan

| Tabla | Cuándo |
|---|---|
| `consumos_visitas` | Siempre |
| `inventario` | Si el producto lleva stock (vía servicio) |
| `movimientos_inventario` | Si el producto lleva stock |
| `alquileres` | Si la categoría es «Alquiler» |
| `llaves` | Solo al borrar una multa de llave |

## Vías alternativas que **no** hacen esto bien

| Endpoint | Qué le falta |
|---|---|
| `POST /ingresos` (paso 6) | ❌ no descuenta stock ni congela costo — [C-02](../errores/registro-de-errores.md#c-02) |
| `POST /alquileres` | ❌ ídem — [C-10](../errores/registro-de-errores.md#c-10) |
| `POST /visitas/{id}/personas` | Solo servicios de entrada, sin stock (correcto) |
| `POST /consumos/multa` | Sin producto, sin stock (correcto) |

## Consultas de diagnóstico

```sql
-- Consumos de producto sin costo congelado, con el producto ya costeado
SELECT cv.id, cv.created_at, p.nombre, p.costo_unitario AS costo_hoy
FROM consumos_visitas cv JOIN productos p ON p.id = cv.producto_id
WHERE cv.costo_unitario IS NULL AND p.costo_unitario IS NOT NULL
ORDER BY cv.created_at DESC LIMIT 20;

-- Consumos de producto sin su salida de kardex
SELECT cv.id, cv.created_at, cv.cantidad, p.nombre
FROM consumos_visitas cv
JOIN productos p ON p.id = cv.producto_id AND p.requiere_preparacion = 0
LEFT JOIN movimientos_inventario mi
       ON mi.referencia_tipo = 'consumo_visita' AND mi.referencia_id = cv.id
WHERE mi.id IS NULL
ORDER BY cv.created_at DESC LIMIT 20;

-- Consumos con producto Y servicio a la vez (no deberían existir)
SELECT id, producto_id, servicio_id, descripcion FROM consumos_visitas
WHERE producto_id IS NOT NULL AND servicio_id IS NOT NULL;

-- Comandas pendientes de visitas ya cerradas (olvidos)
SELECT cv.id, cv.created_at, v.estado FROM consumos_visitas cv
JOIN visitas v ON v.id = cv.visita_id
WHERE cv.estado = 'pendiente' AND v.estado <> 'activo';
```
