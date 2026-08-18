# Plan de pruebas

## Decisiones acordadas

| Punto | Decisión |
|---|---|
| Base de datos | **Directo sobre `saunavida`** (la base local real), con respaldo previo |
| Tipos de prueba | PHPUnit sobre la API + Playwright E2E + checklist manual + auditoría de código |
| Usuarios | `qa_admin` (Administrador) y `qa_recep` (Recepcionista), creados para esto |
| Servidores | Laravel `:8000` y Vite `:5173`, levantados en segundo plano |
| Errores | Documentar y corregir todo lo encontrado |

## Red de seguridad

Antes de tocar nada:

```bash
"C:/xampp/mysql/bin/mysqldump.exe" -u root --single-transaction --routines --triggers \
  saunavida > docs/_backup/saunavida_20260816.sql       # 1.35 MB
```

Restaurar:

```bash
"C:/xampp/mysql/bin/mysql.exe" -u root saunavida < docs/_backup/saunavida_20260816.sql
```

**Convención de datos de prueba:** todo lo que crea una prueba lleva el prefijo
`QA-TEST` en el nombre o la descripción, para poder localizarlo y borrarlo:

```sql
DELETE FROM movimientos_caja WHERE descripcion LIKE '%QA-TEST%';
DELETE FROM clientes WHERE nombre LIKE 'QA-TEST%';
```

Comprobación de que la limpieza fue completa: el conteo de `movimientos_caja` debe
volver al valor previo (**1776** en esta ronda).

---

## Las cuatro capas de prueba

### Capa 1 — Auditoría de código ✅ ejecutada

Lectura completa de 19 controladores, 20 modelos, 2 servicios, 85 rutas y los archivos
de módulos del frontend. Resultado: **43 defectos**, en
[errores/registro-de-errores.md](../errores/registro-de-errores.md).

Es la capa que más encontró, porque muchos defectos son caminos que la interfaz no
recorre hoy (`POST /alquileres`, `DELETE /clientes/{id}`) o comportamientos correctos en
apariencia (el pago inicial se registra bien, solo se lista dos veces).

### Capa 2 — PHPUnit sobre la API ✅ construida

`backend/tests/Feature/` — pruebas que golpean los endpoints con un token de Sanctum
real y verifican el efecto en la base.

```bash
cd backend
php vendor/bin/phpunit --testsuite Feature
php vendor/bin/phpunit --filter CajaTest
```

**No usan `RefreshDatabase`**, porque corren contra la base real. Cada prueba limpia lo
que crea en `tearDown()`.

Cobertura por prioridad:

| Grupo | Qué verifica |
|---|---|
| `AuthTest` | Login, token, roles, los 403 y el hueco de `GET /users` |
| `CajaTest` | Apertura, saldo, mixto, arqueo, la fórmula del balance |
| `IngresoTest` | Los 7 pasos, incluido que el stock **no** se descuenta (C-02) |
| `ConsumoTest` | Que la vía correcta sí descuenta y congela |
| `PagoTest` | Enlace `pago_id`, reparto del mixto, el doble listado (C-05) |
| `VentaTest` | Costo congelado, kardex, movimiento único |
| `InventarioTest` | Promedio ponderado, kardex, ajustes, NULL ≠ 0 |
| `CompraTest` | Derivación de unidades, `compra_id`, anulación |
| `GananciaTest` | Las tres categorías y el doble conteo de multas (C-11) |
| `EndpointsRotosTest` | Los ocho 500 reproducibles |

### Capa 3 — Playwright E2E ✅ construida

`frontend/e2e/` — recorre la interfaz real en Chromium.

```bash
cd frontend
npm run test:e2e            # todo
npm run test:e2e:ui         # modo interactivo
npm run test:e2e -- --headed
```

Cubre lo que PHPUnit no ve: que el modal abre, que el botón llama al endpoint correcto,
que el 500 de un endpoint roto llega a la pantalla, y que la consola del navegador no
escupe errores.

### Capa 4 — Checklist manual

[checklist-manual.md](checklist-manual.md) — para ejecutar en mostrador con datos reales.
Cubre lo que ninguna prueba automática puede: que el ticket térmico sale legible, que el
temporizador de ducha avisa a tiempo, que recepción entiende los mensajes de error.

---

## Cobertura y huecos

Ver el detalle endpoint por endpoint en
[matriz-cobertura.md](matriz-cobertura.md).

### Lo que **no** se probó en esta ronda

Anotado explícitamente para que no se lea como «cubierto»:

| Zona | Por qué |
|---|---|
| Modo sin conexión completo | Requiere manipular la conectividad del navegador durante una sesión larga; está en el checklist manual |
| Generación de PDF (`jspdf`) | Ocurre en el cliente; se verifica visualmente |
| Impresión térmica | Necesita la impresora física |
| Integración con Factiliza | Depende de un servicio externo y de un token real |
| Concurrencia real de llaves | El `lockForUpdate` se leyó pero no se sometió a carga simultánea |
| Despliegue en cPanel | Entorno de producción, fuera del alcance de esta ronda |
| Rendimiento con volumen | `GET /clientes` sin paginar sobre 1607 filas, `/reporte/rango` con muchas cajas |

### Zonas de riesgo que conviene cubrir después

1. **Concurrencia de caja**: dos recepcionistas cobrando a la vez, y el caso de dos cajas
   abiertas simultáneas.
2. **Reenvío de la cola sin conexión** con un fallo a mitad.
3. **Anulación de compra** en distintos estados de stock.
4. **Conversión producto ↔ servicio** con historial cargado.

---

## Orden recomendado para las correcciones

Los defectos no son independientes: unos habilitan la corrección de otros.

```
Bloque 1 — desbloqueo (nada depende de ellos, todo es ganancia inmediata)
   C-01  relación visitas() en Cliente        → resucita la API de clientes
   C-04  quitar detalles.servicio             → arregla el detalle de venta
   C-09  quitar 'transferencia' de la validación
   A-01  soloAdministrador() en users index
   A-12  redirectTo devuelve null
   A-02  eliminar GET /fix-caja

Bloque 2 — integridad del stock (el mismo patrón cuatro veces)
   C-02  /ingresos usa InventarioCostoService
   C-10  /alquileres idem
   C-03  reajuste usa revertirSalida
   C-08  cancelar visita usa revertirSalida

Bloque 3 — integridad de caja (C-05 primero: C-06 depende de él)
   C-05  pago_id en el pago inicial  + migración de datos históricos
   C-06  cambio-metodo-pago por pago_id, no por ventana de tiempo
   C-07  quitar el fallback por nombre en borrar cliente
   A-03  proteger la apertura y los movimientos enlazados
   A-04  validar monto y medio_pago en POST /movimientos

Bloque 4 — corrección de reportes
   C-11  excluir multas de ingresos_servicios
   M-10  aplicar el mismo filtro en serieDiaria
   A-13  filtrar pagos anulados en el dashboard
   A-14  unificar stock bajo en <=
   M-12  excluir compra_id de ventasTotal

Bloque 5 — reglas de negocio (necesitan tu decisión antes)
   A-08  bloquear finalizar con deuda      → ¿con salida forzada?
   A-09  no liberar llaves perdidas        → ¿o sí, porque aparecen?
   C-12  exigir caja abierta para anular compra
   M-04  respetar is_invitado al agregar persona

Bloque 6 — limpieza
   M-15  decidir sobre Reservas
   A-16  arreglar AdminUserSeeder
   M-01..M-14  el resto
```

**Bloque 0, antes que todo lo demás:** cargar los costos de los 75 productos
([A-15](../errores/registro-de-errores.md#a-15)). No es código, pero sin eso el reporte
de ganancias no sirve, y las correcciones del bloque 4 no se pueden verificar contra
números reales.

---

## Cómo levantar el entorno de pruebas

```bash
# Terminal 1
cd backend && php artisan serve --host=127.0.0.1 --port=8000

# Terminal 2
cd frontend && npm run dev

# Usuarios QA (ya creados; recrear si hiciera falta)
cd backend && php artisan tinker --execute="
App\Models\User::withTrashed()->updateOrCreate(['username'=>'qa_admin'],
  ['name'=>'QA Administrador','password'=>'QaPrueba2026!','rol'=>'Administrador','deleted_at'=>null]);
App\Models\User::withTrashed()->updateOrCreate(['username'=>'qa_recep'],
  ['name'=>'QA Recepcionista','password'=>'QaPrueba2026!','rol'=>'Recepcionista','deleted_at'=>null]);"
```

| Usuario | Contraseña | Rol |
|---|---|---|
| `qa_admin` | `QaPrueba2026!` | Administrador |
| `qa_recep` | `QaPrueba2026!` | Recepcionista |

> Estas credenciales son para el entorno local. **No crear estos usuarios en producción.**

## Obtener un token para probar a mano

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/login \
  -H "Accept: application/json" -H "Content-Type: application/json" \
  -d '{"username":"qa_admin","password":"QaPrueba2026!"}' \
  | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

curl -s -H "Accept: application/json" -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:8000/api/caja/estado
```

Recordar siempre `Accept: application/json`: sin esa cabecera, un error de autenticación
devuelve 500 en vez de 401 ([A-12](../errores/registro-de-errores.md#a-12)).
