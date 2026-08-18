# Matriz de cobertura

Los 85 endpoints de `routes/api.php`, con qué los cubre y qué queda sin cubrir.

| Marca | Significado |
|---|---|
| **U** | Prueba PHPUnit (`backend/tests/Feature/`) |
| **E** | Prueba E2E con Playwright (`frontend/e2e/`) |
| **M** | Checklist manual |
| **A** | Auditoría de código (lectura, sin ejecutar) |
| — | Sin cubrir |

Estado de la última ejecución: **129 PHPUnit ✅ · 21 E2E ✅ · TypeScript ✅**

---

## Autenticación · 3 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `POST /login` | ✅ | ✅ | ✅ | Credenciales, hash oculto, usuario de baja, bloqueo por intentos fallidos |
| `POST /logout` | — | — | ✅ | Solo manual |
| `GET /user` | ✅ | — | — | Se usa para el 401 sin cabecera `Accept` |

## Caja · 6 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /caja/estado` | ✅ | ✅ | ✅ | |
| `POST /caja/abrir` | ✅ | ✅ | ✅ | ⚠️ **Sin cubrir: dos cajas abiertas a la vez** |
| `POST /caja/cerrar` | ✅ | — | ✅ | La prueba se omite si hay una caja real abierta |
| `GET /caja/balance` | ✅ | — | — | Vía `calcularBalance()` |
| `GET /caja/resumen` | ✅ | ✅ | ✅ | Feed, desglose, mixto, doble listado |
| `GET /caja/historial` | ✅ | ✅ | ✅ | Incluye tope de consultas (<30) |

## Movimientos de caja · 6 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /movimientos` | — | — | — | 💀 El frontend no lo usa |
| `GET /movimientos/detalle-origen` | ✅ | ✅ | ✅ | Los dos tipos; el de venta daba 500 |
| `POST /movimientos` | ✅ | — | ✅ | Monto negativo, medio inválido, reajuste con ítems |
| `PUT /movimientos/{id}` | ✅ | — | ✅ | Enum, guardas de movimiento protegido |
| `PUT /movimientos/cambio-metodo-pago` | A | — | ✅ | ⚠️ **Sin prueba automática**: era el más destructivo |
| `DELETE /movimientos/{id}` | ✅ | — | ✅ | Apertura y movimientos enlazados |

> **Hueco reconocido.** `cambio-metodo-pago` se reescribió por completo ([C-06](../errores/registro-de-errores.md#c-06))
> y solo lo respalda la revisión de código y el checklist. Es el endpoint que más conviene
> cubrir a continuación: la versión anterior borraba movimientos de otros clientes.

## Pagos · 1 endpoint

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `POST /pagos` | ✅ | ✅ | ✅ | Enlace `pago_id`, mixto, descuadre, sin caja, descripción con llave |

## Clientes e ingresos · 7 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /clientes` | ✅ | — | — | Listado, búsqueda y filtros (daban 500) |
| `GET /clientes/{id}` | ✅ | — | — | Ficha y `total_gastado` |
| `PUT /clientes/{id}` | — | — | ✅ | |
| `DELETE /clientes/{id}` | — | — | — | ⚠️ **Sin cubrir**, ver abajo |
| `GET /clientes/buscar/{dni}` | — | — | ✅ | Depende de Factiliza (servicio externo) |
| `GET /llaves/disponibles` | ✅ | — | ✅ | Indirecto, al asignar llaves |
| `POST /ingresos` | ✅ | ✅ | ✅ | Los 7 pasos, incluidos stock y costo congelado |

> **Hueco reconocido.** `DELETE /clientes/{id}` se corrigió ([C-07](../errores/registro-de-errores.md#c-07))
> y **no tiene prueba automática**: ejercitarla exige crear un cliente con historial completo
> y borrarlo, sobre la base real. Está en el checklist manual.

## Visitas · 8 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /visitas/activas` | ✅ | ✅ | ✅ | Sumas de consumos y pagos |
| `GET /visitas/finalizadas` | — | ✅ | ✅ | Indirecto, al limpiar |
| `POST /visitas/{id}/finalizar` | ✅ | ✅ | ✅ | Deuda, alquileres, llaves perdidas, `forzar` |
| `POST /visitas/{id}/llaves` | — | — | ✅ | ⚠️ Sin prueba automática |
| `POST /visitas/{id}/llaves/{llaveId}/perdida` | ✅ | — | ✅ | Multa y clasificación en ganancias |
| `POST /visitas/{id}/personas` | ✅ | — | ✅ | Incluye el caso de cortesía |
| `POST /visitas/{id}/personas/quitar` | ✅ | — | ✅ | Ida y vuelta deja la cuenta igual |
| `DELETE /visitas/{id}` | ✅ | ✅ | ✅ | Kardex, preparados, movimientos de otra visita |

## Consumos · 7 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /visitas/{id}/consumos` | — | — | ✅ | |
| `GET /consumos/pendientes` | — | — | ✅ | 💀 El frontend usa `dashboard/stats` |
| `POST /consumos` | ✅ | ✅ | ✅ | Precio, costo, kardex, stock insuficiente, preparación |
| `POST /consumos/multa` | ✅ | — | ✅ | Sin producto ni servicio |
| `PATCH /consumos/{id}/entregar` | — | — | ✅ | ⚠️ Las guardas nuevas solo en manual |
| `POST /consumos/{id}/iniciar` | — | — | ✅ | El temporizador necesita esperar en tiempo real |
| `DELETE /consumos/{id}` | ✅ | ✅ | ✅ | Devolución al costo original |

## Alquileres · 4 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /visitas/{id}/alquileres/activos` | — | — | ✅ | |
| `POST /alquileres` | — | — | ✅ | ⚠️ **Sin prueba automática**; 💀 el frontend no lo usa |
| `POST /alquileres/{id}/retornar` | — | — | ✅ | |
| `POST /alquileres/{id}/perdida` | — | — | ✅ | ⚠️ Las guardas nuevas solo en manual |

> **Hueco reconocido.** Todo el bloque de alquileres se apoya en el checklist manual.
> `POST /alquileres` se corrigió ([C-10](../errores/registro-de-errores.md#c-10)) y sigue
> sin prueba automática, aunque hoy la interfaz no lo llama.

## Venta directa · 1 endpoint

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `POST /ventas/directa` | ✅ | ✅ | ✅ | Costo congelado, kardex, total del servidor, mixto |

## Inventario · 12 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /inventario` | ✅ | ✅ | ✅ | |
| `GET /inventario/stats` | ✅ | ✅ | ✅ | Estructura y criterio de stock bajo |
| `POST /inventario` | ✅ | ✅ | ✅ | Stock inicial por kardex, costo NULL |
| `PUT /inventario/{id}` | ✅ | — | ✅ | El costo no se edita a mano; historial de precios |
| `DELETE /inventario/{id}` | — | ✅ | ✅ | Indirecto, al limpiar. ⚠️ El error a medias solo por código |
| `POST /inventario/{id}/stock` | ✅ | — | ✅ | Motivo, `set`, merma en negativo, sin tocar el costo |
| `GET /inventario/{id}/impacto` | — | — | ✅ | |
| `POST /inventario/{id}/convertir` | — | — | ✅ | ⚠️ **Sin prueba automática** |
| `GET /inventario/historial/{id?}` | — | — | ✅ | Indirecto vía `assertDatabaseHas` |
| `GET /inventario/kardex/{id?}` | — | ✅ | ✅ | |
| `GET /inventario/costos-pendientes` | ✅ | — | ✅ | |
| `POST /inventario/costos-pendientes` | ✅ | — | ✅ | Deja fila de kardex |

## Compras y proveedores · 6 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /compras` | ✅ | — | ✅ | Control de rol |
| `POST /compras` | ✅ | — | ✅ | Derivación, promedio, `compra_id`, sin caja |
| `GET /compras/{id}` | — | — | — | 💀 El frontend no lo usa |
| `DELETE /compras/{id}` | ✅ | — | ✅ | Stock insuficiente, doble anulación, devolución, sin caja |
| `GET /proveedores` | ✅ | — | ✅ | Control de rol |
| `POST /proveedores` | — | — | ✅ | ⚠️ Sin prueba automática |

## Servicios · 4 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /servicios` | — | ✅ | ✅ | Indirecto |
| `POST /servicios` | — | — | ✅ | ⚠️ El historial de precios nuevo solo en manual |
| `PUT /servicios/{id}` | — | — | ✅ | ⚠️ Ídem |
| `DELETE /servicios/{id}` | — | — | ✅ | |

## Llaves · 6 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /llaves` | — | ✅ | ✅ | Indirecto, en Ajustes |
| `GET /llaves/disponibles` | ✅ | — | ✅ | |
| `GET /llaves/buscar-historial/{numero}` | — | — | ✅ | ⚠️ Sin prueba automática |
| `POST /llaves` | — | — | ✅ | ⚠️ Alta por rango sin cubrir |
| `PUT /llaves/{id}` | — | — | ✅ | |
| `DELETE /llaves/{id}` | — | — | ✅ | |

## Reportes · 7 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /reporte/session` | — | ✅ | ✅ | Indirecto, en la pestaña Reportes |
| `GET /reportes/sesion` | — | — | — | 💀 Duplicado del anterior |
| `GET /reporte/caja/{id}` | — | ✅ | ✅ | |
| `GET /reporte/rango` | — | — | — | ⚠️ **Sin cubrir**; 💀 el frontend no lo usa |
| `GET /reporte/inventario` | — | ✅ | ✅ | |
| `GET /dashboard/stats` | ✅ | ✅ | ✅ | Criterio de stock bajo |
| `GET /reportes/ganancias` | ✅ | — | ✅ | Categorías, serie diaria, gastos, sin costo, rol |

## Usuarios · 5 endpoints

| Endpoint | U | E | M | Notas |
|---|:-:|:-:|:-:|---|
| `GET /users` | ✅ | ✅ | ✅ | Control de rol y alias `Admin` |
| `POST /users` | ✅ | — | ✅ | Rol insuficiente |
| `PUT /users/{id}` | — | — | ✅ | ⚠️ Protección del último admin solo por código |
| `DELETE /users/{id}` | — | ✅ | ✅ | Indirecto (usuario de baja no entra) |
| `POST /users/{id}/restaurar` | — | — | ✅ | |

## Ruta retirada

| Endpoint | U | E | Notas |
|---|:-:|:-:|---|
| `GET /fix-caja` | ✅ | ✅ | Ambas comprueban que **ya no existe** (404) |

---

## Resumen

| | Endpoints |
|---|---|
| Con prueba automática (U y/o E) | **48 de 85** (56 %) |
| Solo checklist manual | 27 |
| Sin cubrir de ninguna forma | 10 — todos son endpoints que el frontend no llama |

Las **reglas de negocio** están mejor cubiertas que los endpoints, que es lo que importa:
de las 25 invariantes de [03-reglas-negocio.md](../03-reglas-negocio.md), 22 tienen al
menos una prueba automática que se cae si se rompen.

---

## Los huecos que más conviene cerrar

Por orden de riesgo:

1. **`PUT /movimientos/cambio-metodo-pago`** — se reescribió entero; era el endpoint más
   destructivo del sistema y hoy solo lo respalda la revisión de código.
2. **Dos cajas abiertas a la vez** — `POST /caja/abrir` no lo impide y nada lo prueba.
   Es el defecto conocido más grave que sigue **sin corregir** (queda pendiente de
   decidir si se bloquea o se permite a propósito).
3. **`DELETE /clientes/{id}`** — corregido, sin prueba.
4. **Bloque de alquileres completo** — 4 endpoints, ninguno con prueba automática.
5. **`POST /inventario/{id}/convertir`** — mueve consumos e historial entre tablas; un
   error ahí es difícil de deshacer.
6. **Modo sin conexión** — la cola de pagos y el reenvío en orden solo están en el
   checklist manual.

---

## Cómo ejecutar

```bash
# PHPUnit
cd backend
php vendor/bin/phpunit --testsuite Feature
php vendor/bin/phpunit --filter CajaTest

# Playwright  (si tu Vite no está en 5173, pásale el puerto)
cd frontend
npm run test:e2e
E2E_BASE_URL=http://localhost:5177 npm run test:e2e
npm run test:e2e:ui

# Limpiar lo que dejen las E2E
npm run e2e:limpiar

# Tipos
./node_modules/.bin/tsc --noEmit
```

Las 8 pruebas PHPUnit que salen **omitidas** son las que necesitan que **no** haya una
caja abierta (cierre de caja, precondiciones de caja cerrada, anulación de compra sin
turno). Se ejecutan solas cuando la caja está cerrada.
