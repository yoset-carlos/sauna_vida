# El flujo del dinero

El recorrido central del sistema. Todo lo demás orbita alrededor de esto.

```
1. ENTRADA      cliente llega          → se abre un INGRESO
2. DENTRO       toma cosas             → se registran CONSUMOS
3. SALIDA       paga                   → CHECKOUT emite BOLETA
4. CAJA         el dinero cae          → en una SESIÓN DE CAJA abierta
5. CIERRE       fin del turno          → ARQUEO
```

---

## 1. Entrada — se abre un ingreso

**Pantalla:** `/ingresos/nuevo` · **Endpoint:** `POST /ingresos`

Se registra cuántas personas entran de cada categoría, y opcionalmente el cliente
(por DNI) y cuántas llaves de casillero se entregan. El precio de acceso sale de
`tarifas` y se guarda en `ingresos.subtotal_acceso`.

Se puede cobrar por adelantado (`pagado_inicio` / `monto_pagado_inicio`); en ese
caso al salir solo se cobra la diferencia.

Estados del ingreso: `ACTIVO` → `FINALIZADO`.

En el módulo 03-A se permite cobrar con llaves pendientes: la cuenta queda
`PENDIENTE_DEVOLUCION`. Resolver la última llave finaliza únicamente si no quedan
saldo, alquileres o servicios pendientes, sin otro cobro ni comprobante. Las
reglas de alquileres se conservan. Véase [control configurable de llaves](16-modulo-03A-control-llaves-candados.md).


**Búsqueda de cliente por DNI:** `GET /clientes/consultar-dni` consulta una API
externa (Factiliza) para traer el nombre. Si falla, se puede meter a mano.

---

## 2. Dentro — consumos

**Pantalla:** `/ingresos` (cuentas activas) · **Endpoint:** `POST /consumos`

Tres tipos, en la columna `consumos.tipo`:

| Tipo | Qué es | Descuenta stock |
|---|---|---|
| `VENTA` | Bebida, comida | sí |
| `ALQUILER` | Toalla, sandalias | sí, y se espera devolución |
| `SERVICIO` | Ducha, masaje, sillón | no |

Los **servicios** tienen duración y crean una fila en `servicios_activos` con un
temporizador. El frontend consulta `/timers/activos` en bucle, cada pocos
segundos: son los endpoints más llamados del sistema, y por eso
`bootstrap/app.php` **no** registra `throttleApi()`.

Los **alquileres** llevan `estado_alquiler` (`EN_USO` / `DEVUELTO`) y bloquean el
cobro si no se devuelven, salvo que se marque `permitir_pendientes` o
`devolver_todo`.

> ⚠️ **[D-4] Cuatro reglas de stock incompatibles conviven.** Crear un consumo,
> borrarlo, ajustar stock a mano y editar los items de una boleta descuentan y
> reponen de formas distintas. Solo `productos/ajuste-stock` bloquea la fila.
> Borrar un consumo **repone stock que quizá nunca se descontó**.

> ⚠️ El cálculo de temporizadores mezcla el reloj de PHP con el de MySQL. Es el
> único sitio del sistema que lo hace.

---

## 3. Salida — checkout y boleta

**Endpoint:** `POST /checkout` (`BoletasController::processCheckout`)

Es la pieza con más dinero en juego. Lo que hace, en orden:

1. Comprueba que el ingreso existe y no está ya finalizado.
2. Si `devolver_todo`, marca llaves y alquileres como devueltos **antes** de
   validar pendientes.
3. Bloquea el cobro si quedan llaves o prendas, salvo permiso explícito.
4. Calcula el total: `acceso + consumos + servicios + penalidad + cargo_perdida − descuento`.
5. Resta lo ya pagado (`monto_pagado_inicio`), que incluye tanto el adelanto de
   la entrada como cualquier cobro anterior sobre esa misma cuenta.
6. Busca una **sesión de caja abierta**. Si no hay, rechaza el cobro con 422.
7. Toma el correlativo de boleta con `MAX(numero) + 1`.
8. Reparte el importe entre los métodos de pago y calcula el vuelto.
9. Emite la boleta, salvo que ya se hubiera pagado todo al entrar.
10. Marca el ingreso como `FINALIZADO`, finaliza los servicios activos y completa
    la reserva si la hubiera.

**Y, ya fuera de la transacción, emite la boleta electrónica.** Con
`FACTURACION_HABILITADO=true`, tras confirmar el cobro se intenta crear el
comprobante SUNAT contra una API externa; si falla, la boleta queda en cola y un
cron la recoge. El cobro no depende de que eso salga bien: ver
[08-facturacion-electronica.md](08-facturacion-electronica.md). Con el
interruptor apagado —que es como viene— este paso no existe.

### Métodos de pago

`boletas.metodo_pago` es `enum('EFECTIVO','YAPE','MIXTO')`. Las columnas de
importe son cinco: `monto_efectivo`, `monto_yape`, `monto_plin`,
`monto_transferencia`, `monto_tarjeta`.

En los datos reales (1.654 boletas): EFECTIVO 1.290, MIXTO 346, YAPE 18. **Cero**
boletas con Plin, transferencia o tarjeta.

> ⚠️ **[D-12] El enum no admite los métodos que el código calcula.** El checkout
> puede producir `'PLIN'`, `'TRANSFERENCIA'` o `'TARJETA'`, que no están en el
> enum. Sin modo estricto, MySQL los guarda como **cadena vacía**. Y luego
> `cambiarMonto()` decide la columna con `match($metodo)`: con `''` cae al default
> y **mueve el dinero a efectivo**. Un cobro con tarjeta acaba contabilizado como
> billetes. Hoy está dormido porque nadie cobra así; estalla el día que se active.

> ⚠️ **[D-13] El correlativo se toma sin bloqueo.** `MAX(numero)` dentro de la
> transacción pero sin `FOR UPDATE`: dos cobros simultáneos pueden emitir dos
> boletas con el mismo número.

> ⚠️ **[D-11] La respuesta nunca devuelve el número de boleta.** Se calcula y se
> pisa con `null` antes de usarlo. La boleta sí queda bien numerada en la base;
> lo que se pierde es el dato en la respuesta.

**[D-18] El detalle de boleta EXIGE SESIÓN.** El legacy respondía 200 a
cualquiera y el `id` es un correlativo, así que iterándolo se extraían **1.185
boletas con 965 DNIs**, nombres e importes. Ahora `GET /boletas/detalle` pide
token y la ruta `/boleta/:id` del frontend redirige a login sin sesión. **No
rompe la impresión**: esa pantalla siempre se abre con `window.open` desde
dentro del sistema, y la pestaña hereda el `localStorage`.

**[D-19] Anular un ingreso EXIGE ADMINISTRADOR.** `POST /ingresos/anular` estaba
abierto a cualquiera —sin rol y sin sesión siquiera—, y es la operación con más
consecuencias sobre el dinero que se lanza con una sola petición: marca la boleta
como anulada, repone el stock de los consumos, finaliza los temporizadores,
cancela la reserva y **descuadra el arqueo del turno**, porque el efectivo
esperado se calcula sobre las boletas no anuladas.

En el frontend estaba tapado a medias: Caja e Historial ya comprobaban el rol,
pero en **Cuentas Activas** el botón solo se ocultaba a COCINA, así que un
RECEPCIONISTA lo veía y le funcionaba. Ahora la ruta va en un grupo
`RequiereRol:ADMINISTRADOR`, y quien decide es el rol **asignado en la base**
(`Rol::tiene()`), no el elegido al iniciar sesión.

### Corregir una boleta ya emitida

Cuatro endpoints: `boletas/anular`, `boletas/cambiar-metodo`,
`boletas/cambiar-monto`, `boletas/items/update`. Todos reciben el **`ingreso_id`**,
no el id de la boleta.

> ⚠️ Un mismo ingreso puede acumular **varias boletas no anuladas** (6 casos en los
> datos). Cuando eso pasa, `cambiar-metodo` actualiza **todas**, anuladas incluidas,
> y `cambiar-monto` solo la primera. Los dos endpoints hermanos discrepan.

**[D-17] ARREGLADO** — el recuento de personas volvía a desincronizarse del cobro.
`getAjusteItems` devuelve las claves que produce `TarifaColumnas` —con las tarifas
reales, `cantidad_adolecentes` y `cantidad_se_ores`—, pero `updateAjusteItems`
tenía cinco nombres canónicos escritos a mano que no las incluían. **Medido antes
del arreglo:** corrigiendo de 2 adolescentes y 1 señor a 5 y 3, `subtotal_acceso`
pasaba de 12 a 80 y `total_personas` se quedaba en 3 — se cobraba por ocho
personas y el registro decía tres. Ahora se recorren todas las columnas
`cantidad_*` reales de la tabla.

**[D-14] ARREGLADO** — el código escribía en `solicitudes_ajuste` (singular), una
tabla vestigial **siempre vacía**; la real lleva `s`. Ojo con el detalle: arreglar
solo el nombre habría sido **peor que el fallo**, porque la transición era
PENDIENTE → APROBADA, o sea que el cajero se habría aprobado a sí mismo con solo
editar. Ahora es **APROBADA → COMPLETADA**: si nadie la aprobó, editar no la toca.

---

## 4 y 5. La caja

**Pantalla:** `/caja` · **Tabla:** `sesiones_caja`

Un turno se abre con un fondo inicial, acumula boletas y movimientos manuales
(`caja_movimientos`, tipo `INGRESO` o `EGRESO`), y se cierra con un arqueo.

### El arqueo, tal como está ahora

Fórmula única, en `SesionCajaController::calcularEfectivoEsperado()`:

```
esperado = monto_inicial + Σ boletas.monto_efectivo + ingresos manuales − egresos
```

**El Yape no cuenta**: es dinero que llega a un teléfono, no al cajón.

El cierre es **en dos pasos y a ciegas**:

1. `POST /caja/contar` — el cajero teclea lo que ha contado, sin ver ninguna
   cifra. Se **graba** en `sesiones_caja.monto_final` junto con una foto de los
   ingresos y egresos que existían en ese momento. No se puede cambiar mientras
   el libro de caja siga igual.
2. Se le revela el esperado y la diferencia.
3. Si entra una venta o movimiento antes de confirmar, el conteo queda obsoleto
   y se exige uno nuevo; nunca se calcula un faltante con una cifra anterior.
4. `POST /caja/cerrar` — usa el recuento grabado e **ignora** lo que le manden en
   el cuerpo. Solo cierra si la foto sigue vigente y congela el desglose en
   `total_ingresos_efectivo`, `total_ingresos_yape` y `total_egresos`.

`POST /caja/reabrir-conteo` libera el recuento si hubo un dedazo. **Solo
ADMINISTRADOR.**

### Por qué es así

Esto se cambió a propósito, y el motivo importa. Análisis de las 50 sesiones
cerradas entre febrero y agosto de 2026:

| El importe «contado» coincidía con… | Sesiones |
|---|---|
| La fórmula del sistema, **Yape incluido** | 28 |
| Ninguna (boletas anuladas después del cierre) | 22 |
| **El efectivo físico del cajón** | **0** |

Ninguna de las cincuenta. La prueba está en el Yape: la fórmula antigua lo sumaba
como efectivo, y el importe tecleado lo incluía al céntimo. **No se contaba: se
copiaba** de la cifra que el modal mostraba justo encima de la casilla.

> ⚠️ **Las 50 sesiones históricas ahora muestran su descuadre real** —el Yape de
> cada turno— en vez de 0,00. No es una regresión: es el número que siempre debió
> verse. Se distinguen con el campo `arqueo_congelado: false`, porque no se pueden
> reconstruir: nadie guardó qué boletas tenía cada sesión al cerrarse.

> ⚠️ **El usuario de caja está cableado a 1.** `abrir()`, `cerrar()` y
> `getSesionActual()` no miran el token: siempre operan sobre el usuario 1. Si tu
> usuario no tiene caja abierta, tu movimiento se imputa a la sesión de otro.

> ⚠️ **`POST /caja/egreso` no existe.** El frontend lo llama y recibe 404. Los
> egresos se registran por `/caja/movimiento` con `tipo: 'EGRESO'`. Es [D-1].

> ⚠️ **`/caja/reabrir-conteo` no tiene pantalla.** Un administrador no puede usarlo
> sin llamar a la API a mano. Hueco conocido, pendiente.
