# Flujo 03 — Ingreso de un cliente a la sauna

El endpoint más importante del sistema y el que más defectos concentra.

## Qué ve el usuario

1. Pestaña **Clientes** → botón **Nuevo ingreso** (`NuevoIngresoModal`).
2. Escribe el **DNI** y pulsa buscar. El sistema puede responder tres cosas:
   - el cliente ya existe → rellena nombre y teléfono
   - el número corresponde a una **llave** de una visita activa → muestra a quién
   - no existe localmente → consulta **Factiliza** y trae el nombre del DNI
3. Indica **cuántos adultos y cuántos niños** entran.
4. Selecciona una o varias **llaves** de casillero (`IngresoLlaves`).
5. Opcionalmente añade **consumos** de entrada (`IngresoConsumos`).
6. Opcionalmente cobra un **pago inicial** (`IngresoPago`).
7. Confirma. La visita queda abierta y aparece en la lista de activas.

## Recorrido técnico

```
NuevoIngresoModal
   ├── GET  /clientes/buscar/{dni}       ← búsqueda en cascada
   ├── GET  /llaves/disponibles
   └── POST /ingresos                     ← todo el resto en una transacción
```

### Búsqueda en cascada — `GET /clientes/buscar/{identificador}`

```
1. ¿Existe un cliente con ese DNI?
      SÍ → { cliente, visita_activa: ¿tiene una visita activo?, origen: 'local' }

2. ¿Hay una visita activa con una llave de ese número?
      SÍ → { cliente, visita_activa: true, origen: 'llave',
             message: 'Cliente hallado por Llave #12' }

3. ¿El identificador tiene 8+ caracteres?
      SÍ → consulta a Factiliza (FACTILIZA_TOKEN / FACTILIZA_URL)
           → { cliente: {dni, nombre, telefono:''}, origen: 'api_externa' }

4. Nada → 404 'Cliente no encontrado'
```

Un fallo de Factiliza se captura, se registra en el log y no rompe la búsqueda: se cae
al 404.

El paso 2 es lo que permite a recepción localizar una cuenta abierta cuando el cliente
no recuerda su DNI pero trae la llave puesta.

---

## Los siete pasos de `POST /ingresos`

Todo dentro de una `DB::transaction`.

### 1. Buscar o crear el cliente

```php
if ($request->dni) {
    $cliente = Cliente::updateOrCreate(['dni' => $dni], ['nombre', 'telefono', 'estado']);
} else {
    $cliente = Cliente::create([...]);   // sin DNI, siempre uno nuevo
}
```

Sin DNI se crea **siempre** un cliente nuevo. Es la razón de que haya 1607 clientes para
1392 visitas: cada anónimo genera una fila.

### 2. Bloquear y validar las llaves

```php
$llaves = Llave::whereIn('id', $llavesIds)->lockForUpdate()->get();
foreach ($llaves as $llave) {
    if ($llave->estado !== 'disponible') {
        throw new \Exception("La llave {$llave->numero} ya no está disponible.");
    }
}
```

El `lockForUpdate` evita que dos recepcionistas asignen la misma llave a la vez.

> ⚠️ La `\Exception` genérica dentro de la transacción sale como **500**, no como un
> 422 legible. El usuario ve un error crudo en vez del mensaje.

### 3. Crear la visita

```php
$visita = Visita::create([
    'cliente_id' => …, 'caja_id' => …,
    'usuario_id' => …,      // ❌ columna inexistente, se descarta en silencio
    'fecha_ingreso' => …,   // ❌ la columna real es fecha_entrada
    'cantidad_adultos' => …, 'cantidad_ninos' => …, 'is_invitado' => …,
    'monto_total' => 0,     // ❌ columna inexistente
    'monto_pagado' => 0,    // ❌ columna inexistente
    'estado' => 'activo',
]);
```

Los cuatro campos marcados no existen en la tabla y tampoco están en `Visita::$fillable`,
así que **Eloquent los descarta sin avisar**. Consecuencias:

- **No queda registro de qué recepcionista hizo el ingreso.** Ninguna de las 1392 visitas
  es atribuible.
- `fecha_entrada` se llena con el `DEFAULT current_timestamp()` de MySQL: funciona por
  accidente.
- Como `fecha_ingreso` nunca existe, `CajaService` nunca puede distinguir un pago inicial
  de un pago de cuenta ([A-06](../errores/registro-de-errores.md#a-06)).

Ver [A-05](../errores/registro-de-errores.md#a-05).

### 4. Vincular las llaves

```php
$visita->llaves()->sync($llavesIds);
Llave::whereIn('id', $llavesIds)->update(['estado' => 'en uso']);
```

### 5. Cargos automáticos de entrada

Si **no** es `is_solo_ducha`:

```php
$servicioAdulto = Servicio::firstOrCreate(['nombre' => 'Entrada Adulto'],
                                          ['precio' => 10.00, …]);
$precioAdulto = $esInvitado ? 0 : 10.00;    // ← codificado, ignora el catálogo
```

Igual para «Entrada Niño» a S/5.

> **El precio del catálogo se ignora.** Editar «Entrada Adulto» a S/12 desde Inventario
> no cambia lo que se cobra: el 10.00 está escrito en el controlador. La misma cifra
> aparece codificada en `ServicioClienteController::agregarPersona` y en
> `MovimientoCajaController::detalleOrigen`. Ver [M-04](../errores/registro-de-errores.md#m-04).

Con `is_invitado`, los cargos se crean **a cero** con descripción
`Entrada Adulto (Invitado/Cortesía)`.

### 6. Consumos adicionales — ❌ el defecto grave

```php
foreach ($request->consumos as $item) {
    // … si es producto de categoría 'Alquiler' → crea la fila de Alquiler
    // … si requiere_preparacion → estado 'pendiente'
    ConsumoVisita::create([...]);     // ← y nada más
}
```

**No llama a `InventarioCostoService::registrarSalida()`. No escribe `costo_unitario`.**

Comparado con `ConsumoController::store()`, que sí hace las dos cosas:

| | `/ingresos` (esta vía) | `/consumos` (la correcta) |
|---|---|---|
| Cobra al cliente | ✅ | ✅ |
| Descuenta stock | ❌ | ✅ |
| Escribe kardex | ❌ | ✅ |
| Congela el costo | ❌ | ✅ |

Verificado en ejecución: mismo producto, misma cantidad, stock 24 → **24** por esta vía
y 24 → **22** por la otra. Ver [C-02](../errores/registro-de-errores.md#c-02).

Además `consumos[]` **no está validado**: se lee con `$request->has('consumos')` y se
accede a `$item['precio']`, `$item['id']`, `$item['tipo']` y `$item['cantidad']` sin
comprobar que existan. Una clave ausente lanza un error de índice.

Y **el precio viene del cliente** (`$item['precio']`), no del catálogo.

### 7. Pago inicial — ❌ el otro defecto

```php
Pago::create([...]);

MovimientoCaja::create([
    'caja_id' => …, 'tipo' => 'ingreso', 'monto' => $montoPago,
    'descripcion' => "PAGO INICIAL: {$cliente->nombre} (Visita #{$visita->id})",
    'medio_pago' => $medioPago,
    // ❌ falta pago_id, monto_efectivo y monto_yape
]);
```

Sin `pago_id`, el movimiento entra en el tramo de «manuales» del feed de caja, y el
`Pago` entra en el tramo de «pagos»: **el mismo dinero se lista dos veces**, y la copia
manual llega marcada como editable y borrable.
Ver [C-05](../errores/registro-de-errores.md#c-05).

Además `medio_pago` solo acepta `Efectivo` o `Yape` **capitalizados**, sin `mixto`
([M-13](../errores/registro-de-errores.md#m-13)). Que la capitalización funcione es una
coincidencia: la colación `utf8mb4_unicode_ci` no distingue mayúsculas al resolver el
ENUM, así que se guarda `efectivo`.

---

## Tablas que se tocan

| Tabla | Operación |
|---|---|
| `clientes` | 1 inserción o actualización |
| `visitas` | 1 inserción |
| `llave_visita` | N inserciones |
| `llaves` | N actualizaciones a `en uso` |
| `servicios` | `firstOrCreate` de «Entrada Adulto» / «Entrada Niño» |
| `consumos_visitas` | 1-2 de entrada + N de consumos |
| `alquileres` | N si hay productos de categoría «Alquiler» |
| `pagos` | 1 si hay pago inicial |
| `movimientos_caja` | 1 si hay pago inicial |
| `inventario` | ❌ **ninguna** — debería descontar |
| `movimientos_inventario` | ❌ **ninguna** — debería escribir kardex |

## Precondiciones

- **Debe haber caja abierta** → si no, 422.
- Las llaves elegidas deben seguir `disponible`.

## Respuesta

```json
201 {
  "message": "Ingreso registrado correctamente",
  "cliente": { … },
  "visita": { "id": 1662, "llaves": [ … ], "consumos": [ … ] }
}
```

## Qué puede fallar

| Síntoma | Causa | Defecto |
|---|---|---|
| El stock del sistema no baja aunque se venda | El paso 6 no descuenta | [C-02](../errores/registro-de-errores.md#c-02) |
| El reporte de ganancias muestra margen del 100 % | El paso 6 no congela el costo | [C-02](../errores/registro-de-errores.md#c-02) |
| El pago inicial aparece dos veces en caja | El paso 7 no pone `pago_id` | [C-05](../errores/registro-de-errores.md#c-05) |
| No se sabe quién registró una visita | El paso 3 escribe una columna inexistente | [A-05](../errores/registro-de-errores.md#a-05) |
| «La llave ya no está disponible» sale como error 500 | `\Exception` genérica en transacción | — |
| No se puede cobrar el adelanto en mixto | Validación limitada a Efectivo/Yape | [M-13](../errores/registro-de-errores.md#m-13) |
| Cambiar el precio de entrada en el catálogo no surte efecto | Precio codificado en el controlador | [M-04](../errores/registro-de-errores.md#m-04) |

## Prueba de humo

```bash
# 1. Estado inicial del producto 20
mysql -u root -e "use saunavida; SELECT i.stock_actual,
  (SELECT COUNT(*) FROM movimientos_inventario WHERE producto_id=20) kardex
  FROM inventario i WHERE i.producto_id=20;"

# 2. Ingreso con un consumo de 2 unidades
curl -X POST http://localhost:8000/api/ingresos \
  -H "Accept: application/json" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"nombre":"QA-TEST","cantidad_adultos":1,"cantidad_ninos":0,
       "consumos":[{"id":20,"tipo":"producto","cantidad":2,"precio":1.5}]}'

# 3. Con el defecto vivo, el stock y el kardex NO cambian.
#    Corregido, el stock debe bajar 2 y el kardex ganar 1 fila.
```
