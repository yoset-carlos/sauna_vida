# Módulo 3 — Cambios, mejoras y pruebas

Fecha: 9 de diciembre de 2026 (America/Lima). Implementación verificada en la rama aislada `codex/modulo-03` y aplicada al sistema local de Laragon. El dominio local configurado respondió 200 y todos los valores originales de los 1.750 ingresos coincidieron con el respaldo después de aplicar la migración.

## Qué cambió para ti

| Tema | Antes | Ahora |
|---|---|---|
| Tarifas | El nombre decidía qué columna escribir; crear categorías podía ejecutar ALTER TABLE. | Identidad estable y detalle de tarifa, cantidad y precio por ingreso nuevo. Crear una tarifa escribe datos sin modificar ingresos. |
| Precios | Ticket y comprobante electrónico podían reconstruir precios desde fuentes distintas. | Ambos leen el precio guardado en el ingreso nuevo. Cambiar nombre, precio o estado de la tarifa no cambia ese detalle. |
| Historial | Parte de las cuentas carece de precios individuales demostrables. | Se conservan los 1.750 ingresos anteriores, por decisión expresa de Carlos. Cuando no hay precio individual, se imprime el subtotal de acceso conocido sin inventar un desglose. |
| Productos | Diez productos requerían veinte lecturas individuales. | Se agrupan repetidos, se consulta el lote una vez y se usan precios del servidor. |
| Última unidad | Cocina leía sin bloquear mientras recepción podía consumir el mismo stock. | Registro inicial y consumos posteriores comprueban existencias bajo bloqueo. |
| Cuenta duplicada | La comprobación estaba fuera de la transacción. | Se protege la identidad del cliente, se comprueba bajo bloqueo y una restricción impide dos cuentas ACTIVO para el mismo cliente. |
| Código de ingreso | Se buscaba el máximo de todos los años en cada registro. | Contador transaccional por año; cada año nuevo empieza en 00001 según America/Lima. Los códigos anteriores se conservan. |
| Llaves | Devoluciones simultáneas podían sobrescribirse. | Bloqueo, límite de llaves e identificación de operación para evitar repetir una devolución tras un fallo de red. |
| DNI | Búsqueda del cliente y consulta posterior de su cuenta activa. | Una petición local devuelve cliente y cuenta activa con datos mínimos. El proveedor externo se consulta solo si faltan datos locales. |
| Catálogo | El formulario descargaba todos los campos de productos. | Descarga un catálogo reducido; los demás consumidores conservan su endpoint. |

## Cómo comprobar los cambios

1. En Configuración, crea una categoría y registra una entrada con ella.
2. Registra dos adultos y un niño. Cambia después el precio vigente y revisa el detalle del ingreso y su ticket: conservarán los precios aplicados.
3. Devuelve las llaves y cierra la cuenta. Si el total es S/30 y recibes S/50, el vuelto será S/20 y se registrarán S/30 cobrados.
4. Busca un DNI conocido: el formulario identifica al cliente y avisa si tiene una cuenta activa.
5. Las carreras de stock, cuentas, códigos y llaves se comprueban con los scripts de concurrencia de QA; no realizar esas pruebas insertando clientes ficticios en la base local.

## Mediciones antes y después

Veinte muestras por caso y versión, mismos productos y cantidades en la copia QA, revirtiendo cada registro medido. Son tiempos del controlador y SQL; excluyen arranque de PHP, viaje HTTP y renderizado. p50 es la mediana; p95 es el percentil 95 observado.

| Operación | Lecturas de productos | Sentencias SQL | Escrituras | p50 antes → después | p95 antes → después |
|---|---|---|---|---|---|
| 1 producto | 2 → 1 | 9 → 10 | 4 → 7 | 30,32 → 26,67 ms | 39,22 → 41,98 ms |
| 10 productos | 20 → 1 | 44 → 27 | 21 → 24 | 38,22 → 31,70 ms | 47,80 → 39,20 ms |

El registro escribe más datos porque conserva precios y el contador anual. Con un producto el p95 aumentó ligeramente; las latencias locales tienen variación y no constituyen una garantía de velocidad. La reducción de lecturas de productos está comprobada contando consultas.

- JSON del catálogo completo: **125.900 bytes**; catálogo del formulario: **36.616 bytes**, aproximadamente 71 % menos.
- EXPLAIN del contador anterior: recorrido del índice de códigos, estimación de 1.834 filas en esa copia. Contador nuevo: clave primaria, una fila estimada. EXPLAIN describe el plan y sus estimaciones; no mide filas realmente examinadas.
- El DNI usa su índice y la clave única de cliente activo. El formulario descarta respuestas antiguas y bloquea el registro mientras busca.
- La sincronización operativa se mantiene en cinco segundos. No se añadió sondeo al catálogo reducido.

Las muestras están en `api/tools/contract/modulo03_mediciones.json`; los resultados concurrentes, en `modulo03_resultados.json`.

## Pruebas realizadas

| Caso | Prueba y resultado |
|---|---|
| M03-T01 | PASÓ: 1 y 10 productos, repetidos agrupados, cantidades inválidas, producto sin control de stock, stock insuficiente y carrera entre ingreso y consumo por última unidad. Una operación 201, otra 422, stock final cero. Fallo tras descontar stock revierte ingreso, consumos y stock. |
| M03-T02 | PASÓ: mismo cliente y DNI nuevo simultáneos, resultados 201/409; un solo cliente y una sola cuenta ACTIVO. Reingreso después de cierre real. |
| M03-T03 | PASÓ: veinte procesos, veinte códigos únicos. Periodos 2098 y 2099 empiezan en 00001, probados y revertidos. |
| M03-T04 | PASÓ: dos devoluciones simultáneas registradas, intento extra rechazado y repetición de identificador sin nuevo incremento. |
| M03-T05 | PASÓ: categoría nueva sin DDL, cambio de nombre/precio y desactivación, ajuste de personas, ticket y payload electrónico con precios guardados. El alcance cambió por decisión de Carlos: conservar los antiguos sin reconstruir precios desconocidos. |
| M03-T06 | PASÓ: interrupción tras DDL parcial, reanudación, repetición y restauración del respaldo en una segunda base temporal. Los 1.750 ingresos originales conservaron sus datos. |
| M03-T07 | PASÓ: DNI existente con y sin cuenta, desconocido e inválido; sin token 401, rol Cocina 403; proveedor externo no disponible con 404 controlado. |
| Regresión | PASÓ: 90 pruebas Feature, 295 comprobaciones; temporizadores; adelanto con vuelto y cierre a saldo cero; reserva con servicio; alquiler devuelto. |
| Navegación | PASÓ: login QA, entrada de dos adultos y un niño, tarjeta con tres personas y S/30, devolución de llave y cierre con S/50 recibidos. Vuelto S/20; ticket registra S/30 y saldo cero. Formato inspeccionado visualmente. |
| Compilación | PASÓ: npm run build y linter de transacciones. Persiste el aviso de Vite de chunks grandes, fuera de este módulo. |

SHA-256 de las filas originales verificadas al restaurar: `82c82b192171c0bca6233567379850998be50512d28db666b755af81b1cb35b3`.

Los tres fallos 404 informados en una ejecución anterior omitían `phpunit.xml`. Con la configuración correcta, la suite completa pasó.

## Archivos principales

- `api/app/Http/Controllers/IngresosController.php`: registro, tarifas, DNI y llaves.
- `api/app/Support/TarifasIngreso.php` y `CorrelativoIngreso.php`: detalle de precios y contador anual.
- `api/database/migrations/2026_12_09_010000_modulo03_ingresos.php`: esquema aditivo, unicidad de cuenta activa y mapa de columnas antiguas.
- `ConsumosController.php`: validación y bloqueo compartido de stock.
- `BoletasController.php` y `Support/Sunat/ArmadorBoleta.php`: precios aplicados del ticket y del comprobante.
- `ProductoController.php` y rutas API: catálogo reducido y consultas autorizadas.
- Formulario de entrada, ajuste de personas, checkout, detalle del ingreso y editor de comprobantes: claves estables y compatibilidad.
- `api/tests/Feature/IdentificacionIngresoTest.php` y herramientas `modulo03_*`: pruebas reproducibles.

## Repetir las pruebas

Las herramientas de MariaDB trabajan únicamente en bases temporales `sauna_m03_qa` y `sauna_m03_restore`. Primero restaura un respaldo en una base QA nueva y aplica la migración allí. El supervisor inserta datos sintéticos en QA; la regresión secuencial revierte sus escrituras. La prueba de recuperación requiere que su base temporal no exista al comenzar.

Desde `api/`:

```powershell
php tools/contract/modulo03_regresion.php
python tools/contract/modulo03_concurrencia.py
python tools/contract/modulo03_recuperacion.py --backup RUTA_DEL_RESPALDO.sql
php vendor/phpunit/phpunit/phpunit tests/Feature
php tools/contract/timers_regresion.php
php tools/contract/lint_tx.php
```

Desde `frontend/`: `npm run build`.

## Respaldo y recuperación

Respaldo inicial: `D:/sauna_tropical_antes_modulo03_20261208.sql`. Respaldo inmediatamente anterior a la activación: `D:/sauna_tropical_antes_activar_m03_20261209.sql`. Archivos anteriores: `D:/sauna_tropical_codigo_antes_m03_20261209.zip`. La migración conserva columnas y datos anteriores. Se retiraron los servidores y las dos bases QA temporales al terminar.

La restauración completa se ensayó en una base temporal. Permite volver al punto de respaldo antes de admitir operaciones nuevas. Después de registrar nuevas cuentas, restaurar el respaldo perdería esas operaciones: se debe detener el acceso, exportar y conciliar los ingresos, consumos, pagos y correlativos posteriores y corregir hacia adelante. Por eso `down()` impide borrar automáticamente el esquema financiero.

## Límites que permanecen

- Los precios individuales antiguos no guardados siguen siendo desconocidos. Se conserva el importe original y no se inventan precios.
- Las correcciones/anulaciones con devolución de pagos y la corrección de comprobantes con tarifas nuevas requieren conciliación y continúan pendientes; esos casos devuelven un mensaje controlado.
- El módulo 4 conserva el trabajo específico de movimientos de inventario y disponibilidad de alquileres. Aquí se protegieron las escrituras necesarias para ingreso y consumos concurrentes.
- Se comprobó el armado del comprobante electrónico sin enviarlo a SUNAT ni a servicios externos.
- Las mediciones locales no establecen la capacidad de un servidor de producción.
