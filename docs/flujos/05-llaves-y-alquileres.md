# Flujo 05 — Llaves y alquileres

Dos cosas distintas que la interfaz presenta parecido: la **llave** es el casillero
(tabla propia, muchos a muchos con la visita); el **alquiler** es un artículo prestado
(toalla, sandalia) que además es un producto del inventario.

---

## Llaves

### Ciclo de vida

```
disponible ──asignar──> en uso ──finalizar visita──> disponible
     ▲                     │
     │                     └──reportar perdida──> perdido
     │                                                │
     └────────────── finalizar visita ────────────────┘   ⚠️ ver A-09
     │
     └── mantenimiento (solo a mano desde Configuración)
```

`llaves.estado` es `enum('disponible','en uso','mantenimiento','perdido')`.

### Asignar llaves al entrar

Ocurre dentro de `POST /ingresos` (pasos 2 y 4):

```php
$llaves = Llave::whereIn('id', $llavesIds)->lockForUpdate()->get();   // bloqueo
foreach ($llaves as $llave) {
    if ($llave->estado !== 'disponible') { throw new \Exception(…); }
}
$visita->llaves()->sync($llavesIds);
Llave::whereIn('id', $llavesIds)->update(['estado' => 'en uso']);
```

El `lockForUpdate` es lo que impide que dos recepcionistas asignen la misma llave a la
vez. Una visita puede llevar **varias** llaves (grupo familiar), de ahí la tabla pivote
`llave_visita` con 2645 filas.

### Cambiar o añadir llaves a mitad de visita

`POST /visitas/{id}/llaves` con el **conjunto completo** de llaves que debe tener la
visita (no un incremento):

```php
$aQuitar = array_diff($actuales, $nuevas);   → estado 'disponible'
$aPoner  = array_diff($nuevas, $actuales);   → validar disponibles → 'en uso'
$visita->llaves()->sync($nuevas);
```

Si alguna de las nuevas no está disponible, lanza excepción y revierte.

### Buscar por llave

Dos endpoints distintos:

| Endpoint | Para qué |
|---|---|
| `GET /clientes/buscar/{numero}` | Localizar la **cuenta activa** de quien lleva esa llave |
| `GET /llaves/buscar-historial/{numero}` | Ver el **último dueño** y el historial completo |

El segundo (`BuscadorLlaveModal`) sirve para la pregunta real de mostrador: *«apareció la
llave 12 tirada, ¿de quién era?»*. Devuelve `ultimo_dueno` (nombre, DNI, teléfono, fecha,
estado de la visita) y `historial_anterior`.

Es el único sitio del backend que fija zona horaria explícitamente
(`setTimezone('America/Lima')`).

### Alta de llaves por rango

```json
POST /llaves { "inicio": 1, "fin": 48 }
```

Crea el rango completo omitiendo los números existentes:
`"Se crearon 12 llaves (36 omitidas por ya existir)."`

### Reportar una llave perdida

```
POST /visitas/{id}/llaves/{llaveId}/perdida   { "precio_multa": 20 }

1. verifica que la llave pertenece a la visita (422 si no)
2. llave.estado = 'perdido'
3. Servicio::firstOrCreate(['nombre' => 'Multa Llave Perdida'], ['precio' => 20.00])
4. ConsumoVisita::create(
       servicio_id: {el de la multa},
       precio_unitario: $precio_multa,
       descripcion: 'MULTA: LLAVE N° 12 PERDIDA')
```

> ❌ **Ese consumo lleva `servicio_id` Y una descripción con `MULTA`/`PERDIDA` a la vez**,
> así que el reporte de ganancias lo suma como *ingreso de servicio* **y** como
> *otros ingresos*: cada llave perdida infla la utilidad por el doble de la multa.
> Ver [C-11](../errores/registro-de-errores.md#c-11).
>
> ⚠️ `precio_multa` **no está validado**: acepta valores negativos o texto.
> Por defecto es 20.00.

La multa se puede deshacer borrando el consumo: `DELETE /consumos/{id}` detecta que el
servicio es «Multa Llave Perdida», extrae el número con
`preg_match('/N°\s+(\d+)/', descripcion)` y devuelve la llave a `en uso`.

### El problema al finalizar la visita

```php
// ServicioClienteController::finalizarVisita
// «Liberar todas las llaves (incluso si se reportaron como perdidas, ahora las restablecemos)»
Llave::whereIn('id', $llaveIds)->update(['estado' => 'disponible']);
```

Una llave que se marcó `perdido` y por la que se cobró S/20 **vuelve a la bolsa de
disponibles** al cerrar la cuenta. Recepción se la asignará al siguiente cliente y no la
encontrará. El estado `perdido` queda sin efecto práctico.

Ver [A-09](../errores/registro-de-errores.md#a-09) — **necesita decisión del negocio**:
si en la práctica la llave casi siempre aparece, el comportamiento actual puede ser el
querido, pero entonces sobra el estado `perdido`.

### Borrar una llave

`DELETE /llaves/{id}` devuelve 422 si está `en uso`. Sí permite borrar una `perdido`,
y `llave_visita` tiene `ON DELETE CASCADE`, así que se pierde el historial de a quién se
le prestó.

---

## Alquileres

Un alquiler es **un producto del inventario** de categoría «Alquiler» (o con
`es_alquiler = 1`) que se presta y debe volver.

### Las tres vías de crear un alquiler

| Vía | Crea `Alquiler` | Crea `ConsumoVisita` | Descuenta stock | Congela costo |
|---|---|---|---|---|
| `POST /consumos` con producto «Alquiler» | ✅ | ✅ | ✅ | ✅ |
| `POST /ingresos` con `consumos[]` | ✅ | ✅ | ❌ | ❌ |
| `POST /alquileres` | ✅ | ✅ | ❌ | ❌ |

**Solo la primera está bien.** Y es, por suerte, la que usa el frontend: no hay ninguna
llamada a `POST /alquileres` en el código de React.

Ver [C-02](../errores/registro-de-errores.md#c-02) y
[C-10](../errores/registro-de-errores.md#c-10).

### Ciclo de vida

```
en uso ──retornar──> devuelto
   │
   └──perdida──> perdido      (+ multa cobrada al cliente)

dañado : está en el enum, ningún código lo escribe
```

### Devolver — `POST /alquileres/{id}/retornar`

```php
if ($alquiler->estado !== 'en uso') { return 422; }
$alquiler->update(['estado' => 'devuelto']);
```

**No devuelve stock**, y es correcto: la unidad se descontó al cobrarse como consumo, y
esa unidad ya se «vendió» en el sentido contable. El artículo físico vuelve al armario
pero el cargo al cliente sigue en pie.

⚠️ No comprueba que la visita siga activa.

### Reportar pérdida — `POST /alquileres/{id}/perdida`

```json
{ "precio_multa": 25, "motivo": "no la devolvió" }
```

```php
$alquiler->update(['estado' => 'perdido', 'precio_unitario' => $request->precio_multa]);
ConsumoVisita::create([
    'producto_id' => $alquiler->producto_id,
    'precio_unitario' => $request->precio_multa,
    'descripcion' => 'MULTA POR PERDIDA: ' . $request->motivo,
]);
```

**No registra merma a propósito.** El comentario del método lo explica: esas unidades ya
se descontaron del stock al cargarse como consumo; volver a descontarlas contaría el
costo dos veces y hundiría la utilidad del período.

> ⚠️ **La premisa solo se cumple por una de las tres vías.** Para un alquiler creado con
> `POST /alquileres` o desde el modal de ingreso, nadie descontó nada — y al perderse
> tampoco se registra la baja. La unidad desaparece físicamente y el sistema nunca se
> entera.
>
> ❌ **No valida que el alquiler siguiera `en uso`**: llamarlo dos veces genera dos
> multas ([M-02](../errores/registro-de-errores.md#m-02)).
>
> ❌ **Sobrescribe `precio_unitario`** con el importe de la multa, perdiendo el precio
> del alquiler. `ReporteController` valoriza los alquileres con
> `SUM(precio_unitario * cantidad)`, así que los perdidos distorsionan el total
> ([M-03](../errores/registro-de-errores.md#m-03)).

Este cargo **sí está bien clasificado** en ganancias: tiene `producto_id` pero su
descripción empieza por `MULTA`, así que `lineasDeProducto()` lo excluye de las ventas y
`otrosIngresos()` lo cuenta una sola vez.

### No se finaliza una visita con alquileres pendientes

```php
$pendientes = $visita->alquileres()->where('estado', 'en uso')->count();
if ($pendientes > 0) { return 422; }
```

Es la única validación de negocio que sí tiene `finalizarVisita`.
Recepción tiene que devolver o reportar como perdido cada artículo antes de cerrar.

---

## Tablas que se tocan

| Tabla | Cuándo |
|---|---|
| `llaves` | Asignar, cambiar, reportar perdida, finalizar, alta por rango |
| `llave_visita` | Asignar y cambiar (sync) |
| `alquileres` | Crear, retornar, reportar pérdida |
| `consumos_visitas` | El cargo del alquiler y las multas |
| `servicios` | `firstOrCreate` de «Multa Llave Perdida» |
| `inventario` / `movimientos_inventario` | Solo por la vía `POST /consumos` |

## Consultas de diagnóstico

```sql
-- Llaves 'en uso' sin visita activa (quedaron colgadas)
SELECT l.id, l.numero FROM llaves l
WHERE l.estado = 'en uso' AND NOT EXISTS (
  SELECT 1 FROM llave_visita lv JOIN visitas v ON v.id = lv.visita_id
  WHERE lv.llave_id = l.id AND v.estado = 'activo');

-- Llaves marcadas perdidas que siguen disponibles (efecto de A-09)
SELECT l.numero, l.estado, cv.descripcion, cv.created_at
FROM consumos_visitas cv
JOIN llaves l ON cv.descripcion LIKE CONCAT('%N° ', l.numero, ' PERDIDA%')
WHERE cv.descripcion LIKE 'MULTA: LLAVE%' AND l.estado = 'disponible';

-- Alquileres 'en uso' de visitas ya cerradas (no debería haber)
SELECT a.id, a.estado, v.estado AS visita, p.nombre
FROM alquileres a JOIN visitas v ON v.id = a.visita_id
JOIN productos p ON p.id = a.producto_id
WHERE a.estado = 'en uso' AND v.estado <> 'activo';

-- Alquileres cuyo consumo no descontó stock
SELECT a.id, a.created_at, p.nombre, a.cantidad
FROM alquileres a JOIN productos p ON p.id = a.producto_id
LEFT JOIN consumos_visitas cv
       ON cv.visita_id = a.visita_id AND cv.producto_id = a.producto_id
LEFT JOIN movimientos_inventario mi
       ON mi.referencia_tipo = 'consumo_visita' AND mi.referencia_id = cv.id
WHERE mi.id IS NULL ORDER BY a.created_at DESC;
```
