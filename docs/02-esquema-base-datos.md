# Esquema de base de datos real

Extraído de la base MySQL `saunavida` el 16 de agosto de 2026 con `mysqldump --no-data`.
El volcado íntegro está en [`_backup/esquema_real.sql`](_backup/esquema_real.sql).

> **Advertencia central del proyecto.** `backend/database/migrations/` **no coincide**
> con este esquema. La base de producción se armó a mano y se importó como SQL. Antes de
> confiar en una migración o en el `$fillable` de un modelo, verifica la columna contra
> esta página. Nunca ejecutes `migrate:fresh` sobre una base con datos.

---

## Mapa de tablas

24 tablas: 18 de negocio, 6 de infraestructura de Laravel.

```
                    users ─────────┐
                      │            │
                    cajas          │ (user_id / usuario_id)
                      │            │
   clientes ──── visitas ──────────┤
      │             │  │           │
      │             │  └── llave_visita ── llaves
      │             │
      │             ├── consumos_visitas ──┬── productos ── inventario
      │             │                      └── servicios
      │             ├── alquileres ────────── productos
      │             └── pagos ──┐
      │                         │
      └─────────────────────────┤
                                │
                      movimientos_caja ── cajas
                        │  │  │
                 pago_id│  │  │compra_id
                        │  │venta_id
                        │  │       │
                     pagos │    compras ── proveedores
                           │       └── compra_detalles ── productos
                        ventas
                           └── venta_detalles ── productos

   productos ── movimientos_inventario (kardex)
   productos/servicios ── historial_precios (polimórfico por target_type)
```

**Dos tablas son la fuente única de verdad:**

- **`movimientos_caja`** para el dinero. Ningún saldo se calcula sumando `pagos` o
  `ventas`.
- **`movimientos_inventario`** para las existencias. Es el kardex; ningún controlador
  debería tocar `inventario.stock_actual` por su cuenta.

---

## Tablas de negocio

### `clientes` — 1607 filas

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint UNSIGNED PK | |
| `nombre` | varchar(255) NOT NULL | |
| `dni` | varchar(15) NULL | **UNIQUE**. Nulo cuando el cliente entra sin documento |
| `telefono` | varchar(20) NULL | |
| `estado` | enum('activo','inactivo') | default `activo`. Nada en el código lo usa para filtrar |
| `created_at` / `updated_at` | timestamp NULL | |

- El índice único sobre `dni` permite múltiples NULL (comportamiento estándar de MySQL),
  por eso los clientes anónimos no chocan entre sí.
- **No tiene `deleted_at`**: borrar un cliente es un borrado físico
  (`ClienteController::destroy`, ver [C-07](errores/registro-de-errores.md#c-07)).

### `visitas` — 1392 filas

La cuenta abierta de un cliente. Es la tabla con **mayor desfase** entre código y esquema.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint UNSIGNED PK | |
| `cliente_id` | bigint UNSIGNED NOT NULL | FK → `clientes` |
| `caja_id` | bigint UNSIGNED NOT NULL | FK → `cajas`. El turno en que entró |
| `fecha_entrada` | timestamp NOT NULL | **DEFAULT `current_timestamp()`** |
| `fecha_salida` | timestamp NULL | Se escribe al finalizar |
| `estado` | enum('activo','completado','cancelado') | default `activo` |
| `cantidad_adultos` | int NOT NULL default 1 | |
| `cantidad_ninos` | int NOT NULL default 0 | |
| `is_invitado` | tinyint(1) NOT NULL default 0 | Cortesía: las entradas se cobran a 0 |
| `created_at` / `updated_at` | timestamp NULL | |

> ### ⚠️ Columnas que el código escribe y **no existen**
>
> `ClienteIngresoController::store()` pasa cuatro campos inexistentes a `Visita::create()`.
> Como tampoco están en `Visita::$fillable`, Eloquent **los descarta en silencio**: no hay
> error, simplemente no se guardan.
>
> | Campo que escribe el código | Realidad |
> |---|---|
> | `usuario_id` | **no existe** → no se sabe qué recepcionista registró la visita |
> | `fecha_ingreso` | **no existe** → la columna real es `fecha_entrada` |
> | `monto_total` | **no existe** → el total se recalcula con `withSum('consumos','subtotal')` |
> | `monto_pagado` | **no existe** → se recalcula con `withSum('pagos','monto_total')` |
>
> Ver [A-05](errores/registro-de-errores.md#a-05) y [A-06](errores/registro-de-errores.md#a-06).
> El `enum` incluye `cancelado`, pero ningún código lo escribe: cancelar una visita la
> **borra** físicamente (`ServicioClienteController::destroy`).

### `llaves` — hasta id 48

| Columna | Tipo | Notas |
|---|---|---|
| `numero` | int NOT NULL | **UNIQUE** |
| `estado` | enum('disponible','en uso','mantenimiento','perdido') | default `disponible` |

`mantenimiento` solo se puede poner a mano desde Configuración. `perdido` lo pone
`reportarLlavePerdida()`, pero `finalizarVisita()` lo revierte a `disponible`
(ver [A-09](errores/registro-de-errores.md#a-09)).

### `llave_visita` — 2645 filas

Pivote muchos a muchos. Una visita puede llevar varias llaves (grupo familiar) y una
llave pasa por muchas visitas a lo largo del tiempo. `ON DELETE CASCADE` en ambos lados.

### `consumos_visitas` — 4986 filas

Todo lo que se carga a la cuenta: entradas, productos, servicios, multas.

| Columna | Tipo | Notas |
|---|---|---|
| `visita_id` | bigint NOT NULL | FK → `visitas` **ON DELETE CASCADE** |
| `producto_id` | bigint NULL | FK → `productos`. Excluyente con `servicio_id`… en teoría |
| `servicio_id` | bigint NULL | FK → `servicios` |
| `cantidad` | int NOT NULL default 1 | |
| `precio_unitario` | decimal(10,2) | **Precio congelado** al momento del cargo |
| `costo_unitario` | decimal(10,4) NULL | **Costo congelado**. NULL = sin costear |
| `subtotal` | decimal(10,2) | `precio_unitario * cantidad` |
| `estado` | varchar(255) default 'entregado' | `pendiente` mientras la comanda no sale |
| `inicio_tiempo` | timestamp NULL | Arranque del temporizador de ducha/masaje |
| `descripcion` | varchar(255) NULL | Etiqueta libre. **Se usa como clasificador** |

**`descripcion` no es decorativa: `GananciaController` clasifica por ella.**
Las filas cuya descripción empieza por `MULTA` o contiene `PERDIDA` se excluyen de las
ventas de producto y se cuentan como «otros ingresos». Cambiar esos textos rompe el
reporte de utilidad en silencio. Los prefijos vivos son:

| Prefijo | Lo escribe |
|---|---|
| `MULTA: LLAVE N° … PERDIDA` | `ServicioClienteController::reportarLlavePerdida` |
| `MULTA POR PERDIDA: …` | `AlquilerController::reportarPerdida` |
| `MULTA/ROTURA: …` | `ConsumoController::registrarMulta` |
| `ADICIONAL: ENTRADA ADULTO` | `ServicioClienteController::agregarPersona` |
| `Entrada Adulto (Invitado/Cortesía)` | `ClienteIngresoController::store` |

Las tres filas de multa tienen `producto_id` o `servicio_id` según de dónde vengan.
La de llave perdida trae **ambos** clasificadores y por eso se cuenta dos veces
(ver [C-11](errores/registro-de-errores.md#c-11)).

Ninguna columna tiene restricción que impida `producto_id` y `servicio_id` simultáneos.
`ConsumoController::store` tampoco lo valida.

### `pagos` — 1518 filas

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | bigint NOT NULL | FK → `clientes` |
| `caja_id` | bigint NOT NULL | FK → `cajas`. El turno que lo cobró |
| `visita_id` | bigint NULL | FK → `visitas`. Nulo en pagos sueltos |
| `monto_total` | decimal(10,2) | **La columna es `monto_total`, no `monto`** |
| `monto_efectivo` / `monto_yape` | decimal(10,2) NULL | Reparto cuando es mixto |
| `medio_pago` | enum('efectivo','yape','mixto') | default `efectivo` |
| `estado` | enum('pendiente','completado','anulado') | default `completado` |
| `motivo_anulacion` | varchar(255) NULL | |
| `usuario_anulador_id` | bigint NULL | FK → `users` |

Nada en el código escribe `anulado` ni `motivo_anulacion`: `ReporteController` los lee
para el listado de anulaciones del turno, pero **no existe ningún endpoint que anule un
pago**. La funcionalidad de anulación está a medio construir.

`ClienteController::show:73` suma `pagos.monto` — columna que no existe
(ver [A-07](errores/registro-de-errores.md#a-07)).

### `cajas` — 70 filas

| Columna | Tipo | Notas |
|---|---|---|
| `monto_inicial` | decimal(10,2) NOT NULL | Fondo fijo de apertura |
| `monto_final` | decimal(10,2) NULL | **Teórico**: lo que debería haber |
| `saldo_fisico` | decimal(10,2) NULL | **Contado**: lo que hay en el cajón |
| `diferencia` | decimal(10,2) default 0.00 | `saldo_fisico − monto_final` |
| `estado` | enum('abierta','cerrada') | default `abierta` |
| `fecha_apertura` | timestamp NOT NULL default now() | |
| `fecha_cierre` | timestamp NULL | |
| `user_id` | bigint NOT NULL | FK → `users`. Quien abrió |

`diferencia` positiva = sobrante; negativa = faltante.

**Nada impide dos cajas abiertas a la vez.** `CajaController::abrir` no comprueba si ya
hay una, y `getCajaActiva()` resuelve la ambigüedad con `->latest()->first()`, es decir,
la más reciente por `created_at`. Si dos turnos se solapan, los cobros del anterior
caen en el nuevo.

### `movimientos_caja` — 1776 filas · **fuente única del dinero**

| Columna | Tipo | Notas |
|---|---|---|
| `caja_id` | bigint NOT NULL | FK → `cajas` |
| `pago_id` | bigint NULL | **Sin FK.** Enlace al pago que lo originó |
| `venta_id` | bigint NULL | **Sin FK.** Enlace a la venta directa |
| `compra_id` | bigint NULL | FK → `compras` ON DELETE SET NULL |
| `monto` | decimal(10,2) NOT NULL | Importe total del movimiento |
| `tipo` | enum('ingreso','egreso') | |
| `descripcion` | varchar(255) NULL | **Se usa como clasificador**, ver abajo |
| `medio_pago` | enum('efectivo','yape','mixto') | default `efectivo` |
| `monto_efectivo` / `monto_yape` | decimal(10,2) NULL | Reparto del mixto |

**Los tres enlaces determinan la semántica de la fila:**

| `pago_id` | `venta_id` | `compra_id` | Significado | ¿Editable en la UI? |
|---|---|---|---|---|
| NULL | NULL | NULL | Movimiento manual (gasto, ingreso extra, apertura) | **Sí** |
| ≠NULL | NULL | NULL | Cobro de una cuenta de visita | No |
| NULL | ≠NULL | NULL | Venta directa de barra | No |
| NULL | NULL | ≠NULL | Compra a proveedor / su devolución | No |

`pago_id` y `venta_id` **no tienen clave foránea**, así que la base no impide un enlace
roto. Solo `compra_id` la tiene.

**`descripcion` es clasificador, no texto libre.** Estas cadenas se comparan literalmente
en varios sitios y cambiarlas rompe cálculos:

| Cadena | Quién depende de ella |
|---|---|
| `Apertura de caja` | `CajaService::obtenerResumen`, `CajaController::historial`, `ReporteController` — la excluyen de «ventas» |
| `Pago de %` | `MovimientoCajaController::cambioMetodoPago`, `/fix-caja` |
| `PAGO INICIAL:%` | idem |
| `VENTA DIRECTA POS - ID: {n}` | `cambioMetodoPago` la busca por igualdad exacta |
| `COMPRA DE MERCADERIA #{n}` | informativa |
| `DEVOLUCION POR ANULACION DE COMPRA #{n}` | informativa; se cuela como venta, ver [M-12](errores/registro-de-errores.md#m-12) |

**`compra_id` evita el doble conteo del costo.** Una compra pagada de caja sale del
efectivo pero **no es gasto del período**: ese dinero se convirtió en inventario y se
reconocerá como costo cuando el producto se venda. `GananciaController::gastosOperativos`
excluye los egresos con `compra_id`; sin esa exclusión, el costo de la mercadería se
restaría dos veces.

### `ventas` y `venta_detalles` — 141 y 156 filas

Venta directa de barra, sin visita de por medio.

`ventas`: `caja_id`, `cliente_id` (NULL = anónimo), `usuario_id`, `monto_total`,
`monto_efectivo`, `monto_yape`, `medio_pago` **varchar(255)** — aquí no es enum,
a diferencia de `pagos` y `movimientos_caja`.

`venta_detalles`: `venta_id` (CASCADE), `producto_id`, `cantidad`, `precio_unitario`,
`costo_unitario` (**congelado**, NULL si no había costo), `subtotal`.

**No hay `servicio_id`** en `venta_detalles`, ni relación `servicio()` en el modelo.
`MovimientoCajaController` intenta cargarla y falla
(ver [C-04](errores/registro-de-errores.md#c-04)).

### `productos` — 75 filas · `inventario` — 101 filas

| `productos` | Tipo | Notas |
|---|---|---|
| `precio` | decimal(10,2) | Precio de venta |
| `costo_unitario` | decimal(10,4) **NULL** | **Costo promedio ponderado.** NULL ≠ 0 |
| `unidades_por_paquete` | int UNSIGNED default 1 | Presentación de compra recordada |
| `categoria` | varchar(255) NULL | Texto libre. `'Alquiler'` se compara con `strcasecmp` |
| `es_alquiler` | tinyint(1) default 0 | |
| `requiere_preparacion` | tinyint(1) default 0 | Si es 1, **no lleva existencias** |

> **`costo_unitario` NULL es distinto de cero.** NULL significa «este producto todavía
> no se ha costeado». La interfaz escribe «sin costo» en vez de inventar un margen igual
> al precio, y `GET /inventario/costos-pendientes` los lista. Hoy **ningún producto tiene
> costo cargado**, ver [A-15](errores/registro-de-errores.md#a-15).

**`productos` NO tiene columna `stock`.** El stock vive únicamente en
`inventario.stock_actual`. `MovimientoCajaController` intenta hacer
`increment('stock')` sobre `productos` y revienta
(ver [C-03](errores/registro-de-errores.md#c-03)).

`inventario` tiene 101 filas contra 75 productos: hay 26 filas huérfanas de productos
ya eliminados. No hay `ON DELETE CASCADE` en `inventario_producto_id_foreign`.

`categoria` y `es_alquiler` codifican lo mismo por dos vías distintas y el código usa
unas veces una y otras la otra. `es_alquiler` es la columna correcta.

### `movimientos_inventario` — 12 filas · **el kardex**

| Columna | Tipo | Notas |
|---|---|---|
| `producto_id` | bigint NOT NULL | FK **ON DELETE CASCADE** |
| `tipo` | varchar(255) | `compra`, `venta`, `consumo`, `ajuste`, `merma`, `devolucion`, `inicial` |
| `cantidad` | int NOT NULL | **Con signo**: + entrada, − salida |
| `costo_unitario` | decimal(10,4) NULL | Costo vigente en ese momento |
| `stock_resultante` | int NOT NULL | Saldo después del movimiento |
| `referencia_tipo` / `referencia_id` | varchar / bigint NULL | `venta_detalle`, `consumo_visita`, `compra_detalle`, `movimiento_inventario` |
| `usuario_id` | bigint NULL | FK ON DELETE SET NULL |
| `motivo` | varchar(255) NULL | Obligatorio en los ajustes manuales |

> **12 filas frente a 4986 consumos y 156 detalles de venta.** El kardex se puso en
> marcha hace poco y hoy no explica prácticamente nada del stock actual. Los defectos
> [C-02](errores/registro-de-errores.md#c-02), [C-03](errores/registro-de-errores.md#c-03),
> [C-08](errores/registro-de-errores.md#c-08) y [C-10](errores/registro-de-errores.md#c-10)
> son todos vías que mueven existencias sin escribir aquí.

### `servicios` — hasta id 100

`nombre`, `descripcion`, `precio`, `control_tiempo` (tinyint), `duracion_minutos` (int NULL).

`control_tiempo = 1` activa el temporizador: el consumo nace `pendiente` y arranca con
`POST /consumos/{id}/iniciar`, que escribe `consumos_visitas.inicio_tiempo`.

Tres servicios se crean solos con `firstOrCreate` y precio codificado en el controlador:

| Nombre | Precio en el `firstOrCreate` | Precio que se cobra realmente |
|---|---|---|
| `Entrada Adulto` | 10.00 | 10.00 codificado (0 si `is_invitado`) |
| `Entrada Niño` | 5.00 | 5.00 codificado (0 si `is_invitado`) |
| `Multa Llave Perdida` | 20.00 | El `precio_multa` que envíe la petición, con 20 por defecto |

**El precio del catálogo se ignora** en las entradas: editar «Entrada Adulto» a S/12 en
Inventario no cambia lo que se cobra. Ver [M-04](errores/registro-de-errores.md#m-04).

### `compras`, `compra_detalles`, `proveedores` — 3, 3 y 0 filas

`compras`: `proveedor_id` (NULL, SET NULL), `usuario_id`, `fecha` (date), `documento`,
`total`, `pagado_de_caja` (tinyint), `observacion`, **`anulada_en`** (timestamp NULL —
anular es marcar, no borrar).

`compra_detalles` guarda **las dos formas** del mismo hecho: la presentación con la que
facturó el proveedor (`presentacion`, `unidades_por_paquete`, `cantidad_paquetes`,
`precio_paquete`) para poder cuadrar contra la factura, y las unidades
(`cantidad_unidades`, `costo_unitario` a 4 decimales) porque es lo único que el
inventario sabe contar.

`proveedores` está **vacía**: las 3 compras se registraron sin proveedor.

### `historial_precios` — 50 filas

Polimórfico a mano, sin las convenciones de Laravel:
`target_type` es la cadena `'producto'` o `'servicio'` (no el nombre de clase),
`target_id` es el id, y no hay relación Eloquent — `InventarioController::getHistorial`
resuelve el nombre con un `find()` manual por cada fila.

Solo `InventarioController` escribe aquí. `ServicioController::update` no
(ver [M-07](errores/registro-de-errores.md#m-07)).

### `alquileres` — 32 filas

`cliente_id`, `visita_id` (CASCADE), `producto_id`, `cantidad`, `precio_unitario`,
`estado` enum('en uso','devuelto','perdido','dañado').

`dañado` está en el enum pero ningún código lo escribe.
`reportarPerdida()` sobrescribe `precio_unitario` con el importe de la multa, perdiendo
el precio del alquiler (ver [M-03](errores/registro-de-errores.md#m-03)).

### `users` — 5 filas + 2 de QA

| Columna | Tipo | Notas |
|---|---|---|
| `username` | varchar(255) NOT NULL | **UNIQUE**. El login es por aquí, no por email |
| `name` | varchar(255) NOT NULL | |
| `password` | varchar(255) NOT NULL | Casteado a `'hashed'` en el modelo |
| `rol` | varchar(255) default 'Recepcionista' | Cadena libre, no enum |
| `deleted_at` | timestamp NULL | **SoftDeletes** |

**No hay columna `email`.** Se eliminó al cambiar el login a `username`, pero
`password_reset_tokens` sigue teniendo `email` como clave primaria (tabla muerta) y
`AdminUserSeeder` sigue insertándola, por lo que está roto
(ver [A-16](errores/registro-de-errores.md#a-16)).

`rol` es varchar sin restricción. `UserController` valida `Administrador|Recepcionista`
al escribir, pero las bases armadas a mano usan `Admin`, y `VerificarRol` lo acepta como
alias mientras que `UserController::soloAdministrador` no
(ver [A-01](errores/registro-de-errores.md#a-01)).

SoftDeletes es deliberado: `cajas.user_id`, `ventas.usuario_id` e
`historial_precios.user_id` apuntan aquí con claves foráneas RESTRICT.

---

## Tablas de infraestructura

| Tabla | Estado |
|---|---|
| `migrations` | 45 filas. **No refleja el esquema real** |
| `personal_access_tokens` | 128 filas. Tokens de Sanctum, `expires_at` siempre NULL |
| `failed_jobs` | Vacía. No hay colas en uso |
| `password_reset_tokens` | **Muerta.** Clave primaria `email`, columna que `users` ya no tiene |

---

## Tablas que el código espera y no existen

| Tabla | La usa | Consecuencia |
|---|---|---|
| `reservas` | `ReservaController`, `Reserva` | Todo el módulo Reservas es código muerto |
| `reserva_servicio` | `Reserva::servicios()` | idem |

No hay rutas `/reservas` registradas ni `ReservasModulo` montado en el frontend, así que
nada de esto se ejecuta hoy. Ver [M-15](errores/registro-de-errores.md#m-15).

---

## Cómo verificar una columna antes de confiar en ella

```bash
# Una tabla concreta
"C:/xampp/mysql/bin/mysql.exe" -u root -e "use saunavida; DESCRIBE visitas;"

# ¿Existe esta columna?
"C:/xampp/mysql/bin/mysql.exe" -u root -N -e "
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA='saunavida' AND TABLE_NAME='visitas' AND COLUMN_NAME='usuario_id';"

# Regenerar este esquema
"C:/xampp/mysql/bin/mysqldump.exe" -u root --no-data --skip-comments saunavida \
  > docs/_backup/esquema_real.sql
```

## Cómo escribir una migración nueva

Siempre idempotente. La migración `add_pago_id_to_movimientos_caja` estuvo bloqueada
meses porque las columnas ya existían y su `Duplicate column` frenaba todo lo posterior.

```php
public function up(): void
{
    if (! Schema::hasColumn('visitas', 'usuario_id')) {
        Schema::table('visitas', function (Blueprint $table) {
            $table->foreignId('usuario_id')->nullable()->after('caja_id')->constrained('users');
        });
    }
}
```
