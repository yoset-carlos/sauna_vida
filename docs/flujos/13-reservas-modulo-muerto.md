# Flujo 13 — Reservas (retirado)

**Este flujo no existe y sus archivos ya no están en el repositorio.**

Se documenta para que quien encuentre una referencia suelta en un commit antiguo sepa qué
pasó, y para que nadie lo reconstruya sin saber lo que faltaba.

## Qué había

Tres archivos huérfanos que parecían funcionalidad viva:

```
backend/app/Http/Controllers/Api/ReservaController.php    index, store, cancel, complete
backend/app/Models/Reserva.php                            con relación servicios()
frontend/src/modules/dashboard/ReservasModulo.tsx         calendario mensual completo
```

## Por qué no funcionaba nada

| Comprobación | Resultado |
|---|---|
| Tabla `reservas` en MySQL | **no existía** |
| Tabla pivote `reserva_servicio` | **no existía** |
| Rutas `/reservas` en `routes/api.php` | **ninguna registrada** |
| `ReservasModulo` importado en algún componente | **no** — el `grep` solo hallaba el propio archivo |

El frontend llamaba a `GET /reservas`, `POST /reservas` y `POST /reservas/{id}/cancelar`,
que habrían devuelto **404**. Y el método del controlador se llamaba `cancel`, no
`cancelar`, así que ni siquiera con las rutas registradas habría coincidido.

Impacto real: **ninguno**. Sin ruta y sin montaje, el código nunca se ejecutaba. El coste
era de mantenimiento: aparecía en las búsquedas y confundía a quien leía el proyecto
—incluida la auditoría del 16/08/2026, que empezó investigándolo como si fuera real—.

## Qué se hizo

Se retiró, por decisión del 16 de agosto de 2026:

```bash
git rm backend/app/Http/Controllers/Api/ReservaController.php
git rm backend/app/Models/Reserva.php
git rm frontend/src/modules/dashboard/ReservasModulo.tsx
```

Se comprobó antes que nada lo referenciaba: 0 rutas, 0 usos del modelo en el backend,
0 imports en el frontend, 0 tablas en la base.

## Si algún día se quiere construir de verdad

Lo que el controlador antiguo daba a entender sobre la tabla que faltaba:

| Columna | De dónde se deducía |
|---|---|
| `cliente_id` | `Reserva::create(['cliente_id' => …])` |
| `fecha_reserva` | validado `date\|after:now` |
| `numero_personas` | `integer\|min:1` |
| `adelanto` | `numeric\|min:0`, por defecto 0 |
| `observaciones` | texto |
| `estado` | `pendiente`, `confirmada`, `cancelada`, `completada` |

Más la pivote `reserva_servicio`.

**Los cuatro puntos que había que resolver y que el código antiguo no resolvía:**

1. **El adelanto tiene que pasar por caja.** El controlador guardaba `adelanto` en la
   reserva pero **no creaba ningún `Pago` ni `MovimientoCaja`**: ese dinero entraba al
   negocio sin aparecer en ningún arqueo, rompiendo la regla
   [R1.1](../03-reglas-negocio.md#r11--movimientos_caja-es-la-única-fuente-del-saldo).
   Tendría que delegar en `PagoController`.
2. **Qué pasa cuando llega el cliente.** ¿La reserva se convierte en visita?
   ¿El adelanto se descuenta de la cuenta? No estaba decidido.
3. **Migraciones idempotentes.** El esquema de producción se armó a mano, así que
   `Schema::hasTable` antes de crear.
4. **Nombres de ruta coherentes** entre frontend y controlador.
