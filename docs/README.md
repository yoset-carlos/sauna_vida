# Documentación de Sauna Vida Salud

Documentación funcional, técnica y de pruebas del sistema de punto de venta y caja
de Sauna Vida Salud (Cusco, Perú).

Generada el **16 de agosto de 2026** contra la base de datos local `saunavida`
(1607 clientes, 1392 visitas, 70 cajas, 75 productos) y el código de la rama
`ui/compactar-clientes-y-code-splitting`.

---

> ## ⚠️ Léelo antes que nada
>
> **[URGENTE-seguridad-produccion.md](URGENTE-seguridad-produccion.md)** — hay que rotar
> tres credenciales del servidor y corregir `APP_DEBUG=true` en producción.

## Cómo leer esta carpeta

| Si quieres… | Lee |
|---|---|
| **Resolver lo urgente de seguridad** | [URGENTE-seguridad-produccion.md](URGENTE-seguridad-produccion.md) |
| **Cargar los costos de los productos** (guía para tu personal) | [guia-cargar-costos.md](guia-cargar-costos.md) |
| Entender qué hace el sistema y cómo está armado | [01-vision-general.md](01-vision-general.md) |
| Saber qué columnas existen **de verdad** en MySQL | [02-esquema-base-datos.md](02-esquema-base-datos.md) |
| Conocer las reglas que nunca deben romperse | [03-reglas-negocio.md](03-reglas-negocio.md) |
| Consultar un endpoint concreto | [04-referencia-api.md](04-referencia-api.md) |
| Seguir un flujo de principio a fin | [flujos/](flujos/) |
| Ver qué está roto y con qué prioridad | [errores/registro-de-errores.md](errores/registro-de-errores.md) |
| Ejecutar o repetir las pruebas | [pruebas/](pruebas/) |

---

## Flujos documentados

| # | Flujo | Documento |
|---|---|---|
| 01 | Autenticación, roles y sesión | [flujos/01-autenticacion-y-roles.md](flujos/01-autenticacion-y-roles.md) |
| 02 | Caja: apertura, arqueo y cierre | [flujos/02-caja.md](flujos/02-caja.md) |
| 03 | Ingreso de un cliente a la sauna | [flujos/03-ingreso-de-visita.md](flujos/03-ingreso-de-visita.md) |
| 04 | Consumos, comandas y temporizadores | [flujos/04-consumos-y-comandas.md](flujos/04-consumos-y-comandas.md) |
| 05 | Llaves y alquileres | [flujos/05-llaves-y-alquileres.md](flujos/05-llaves-y-alquileres.md) |
| 06 | Cobro y cierre de cuenta | [flujos/06-cobro-y-pagos.md](flujos/06-cobro-y-pagos.md) |
| 07 | Venta directa de barra (POS) | [flujos/07-venta-directa.md](flujos/07-venta-directa.md) |
| 08 | Inventario, kardex y costo promedio | [flujos/08-inventario-y-kardex.md](flujos/08-inventario-y-kardex.md) |
| 09 | Compras y proveedores | [flujos/09-compras-y-proveedores.md](flujos/09-compras-y-proveedores.md) |
| 10 | Reportes y ganancias | [flujos/10-reportes-y-ganancias.md](flujos/10-reportes-y-ganancias.md) |
| 11 | Gestión de usuarios | [flujos/11-usuarios.md](flujos/11-usuarios.md) |
| 12 | Modo sin conexión y contingencia | [flujos/12-modo-sin-conexion.md](flujos/12-modo-sin-conexion.md) |
| 13 | Reservas (módulo huérfano) | [flujos/13-reservas-modulo-muerto.md](flujos/13-reservas-modulo-muerto.md) |

---

## Estado del sistema — resumen ejecutivo

Se auditaron **19 controladores, 20 modelos, 2 servicios y 85 rutas** de backend, más
los ~40 archivos de módulos y modales del frontend. **47 hallazgos.**

| | |
|---|---|
| **Corregidos en el código** | **43** — de ellos 27 con prueba automática que se cae si vuelven |
| Falta una acción tuya en el servidor | 2 — `APP_DEBUG` y rotar credenciales |
| Falta trabajo operativo | 1 — cargar los costos de los productos |
| Decidiste convivir con él | 1 — la ficha de cliente no identifica a nadie |
| Descartado, era falso | 1 |

**Los cinco más graves**, todos reproducidos contra la API real y todos corregidos:

1. **La API de clientes estaba caída.** `GET /clientes` y `GET /clientes/{id}` devolvían
   HTTP 500 — el modelo `Cliente` nunca tuvo la relación `visitas()`.
2. **El modal de Nuevo Ingreso no descontaba stock.** Un producto cargado ahí se cobraba
   pero no salía del inventario, no dejaba rastro en el kardex y no congelaba su costo,
   así que el reporte de ganancias le asignaba costo cero.
3. **El pago inicial se listaba dos veces** en el resumen de caja, y una de las dos copias
   era editable y borrable por recepción.
4. **`PUT /movimientos/cambio-metodo-pago` borraba movimientos de otros clientes**: los
   localizaba por descripción y una ventana de ±120 segundos, y eliminaba todo lo demás
   que cayera dentro.
5. **`GET /fix-caja` estaba abierto sin autenticación** y ejecutaba un `DELETE` sobre
   `movimientos_caja`.

### Verificación

| | |
|---|---|
| PHPUnit | **129 pruebas, 0 fallos** (8 omitidas: necesitan la caja cerrada) |
| Playwright E2E | **20 pruebas, 0 fallos** |
| TypeScript | **compila sin errores** |
| Base de datos | **idéntica al respaldo** en las 12 tablas, 0 filas perdidas |

Antes de corregir, las mismas pruebas fallaban en **32** puntos.

### Los 4 que no quedan cerrados — **ninguno es programación**

| # | Qué | Quién | Dónde está el paso a paso |
|---|---|---|---|
| 1 | **Rotar 3 credenciales** de producción (contraseña de BD, `APP_KEY`, token de Factiliza) | Tú, en cPanel | [URGENTE-seguridad-produccion.md](URGENTE-seguridad-produccion.md) § 1 |
| 2 | **Poner `APP_DEBUG=false`** en el `.env` del servidor — confirmado que está en `true` | Tú, en cPanel | [URGENTE-seguridad-produccion.md](URGENTE-seguridad-produccion.md) § 2 |
| 3 | **Cargar el costo de los productos** — sin eso, Ganancias da margen del 100 % | Tu personal | [guia-cargar-costos.md](guia-cargar-costos.md) |
| 4 | **La ficha de cliente no identifica a nadie** — decidido: se queda así | Ya decidido | [A-19](errores/registro-de-errores.md#a-19) |

Los dos primeros no los puedo hacer yo: ese archivo no está en el repositorio y no tengo
acceso al hosting. El tercero no es programación. El cuarto lo decidiste tú.

### Decisiones tomadas el 16/08/2026

| Tema | Decisión |
|---|---|
| Turnos de caja | **Uno solo a la vez.** El sistema ya rechaza abrir una segunda caja |
| Módulo Reservas | **Retirado.** Los tres archivos huérfanos se borraron |
| Costos de productos | Los carga el personal desde Inventario → Costos pendientes |
| Identificar clientes | **El ingreso se queda rápido, sin pedir DNI.** Se asume no tener historial de cliente — ver [A-19](errores/registro-de-errores.md#a-19) |
| Lista de clientes | Paginada de 50 en 50, lista por si algún día se retoma esa pantalla |
| Finalizar con deuda | Bloqueado, con salida forzada para cortesías |
| Llaves perdidas | Ya no vuelven solas a disponibles; se reponen a mano |

Detalle completo, evidencia y reproducción en
[errores/registro-de-errores.md](errores/registro-de-errores.md).

---

## Carpetas

```
docs/
├─ README.md                      este archivo
├─ 01-vision-general.md
├─ 02-esquema-base-datos.md
├─ 03-reglas-negocio.md
├─ 04-referencia-api.md
├─ flujos/                        13 documentos, uno por flujo funcional
├─ pruebas/
│  ├─ plan-de-pruebas.md          estrategia y cobertura
│  ├─ checklist-manual.md         para ejecutar en mostrador
│  └─ matriz-cobertura.md         endpoint por endpoint
├─ errores/
│  └─ registro-de-errores.md      los 43 defectos, priorizados
└─ _backup/
   ├─ saunavida_20260816.sql      respaldo completo previo a las pruebas
   └─ esquema_real.sql            esquema MySQL sin datos
```

## Respaldo

Antes de ejecutar cualquier prueba se hizo un volcado completo de la base:

```bash
"C:/xampp/mysql/bin/mysqldump.exe" -u root --single-transaction --routines --triggers \
  saunavida > docs/_backup/saunavida_20260816.sql
```

Para restaurar:

```bash
"C:/xampp/mysql/bin/mysql.exe" -u root saunavida < docs/_backup/saunavida_20260816.sql
```

Los datos de prueba se crearon con el prefijo `QA-TEST` y se eliminaron al terminar;
la base quedó con el mismo número de movimientos de caja que al empezar (1776).
