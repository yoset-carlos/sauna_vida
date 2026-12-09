# Módulo 03-A — Control configurable de llaves y candados

Verificación local: 9 de diciembre de 2026, America/Lima.

Implementación local para revisión. Rama `codex/modulo-03a`, creada desde `91547c8c70dff84b50dc8a17a806461670d9b4bc`, el commit verificado de `negocio-sauna` en `yoset-carlos/sauna_vida`. No se modificó `main`, no se desplegó ni se aplicó esta ampliación a la base local del negocio. El trabajo vive en la copia aislada adjunta al chat.

## 1. Reconciliación y fuentes

Se consultaron la [auditoría de Notion](https://app.notion.com/p/43036035b0e2815ab422d47fee169125), Módulo 03, ampliación aprobada de llaves, reconciliación del 9 de diciembre, Módulos 05 y 11 y plan maestro; además de [validación 01](12-validacion-modulo-01.md), [validación 02](14-validacion-modulo-02.md), [cambios 03](15-modulo-03-cambios-y-pruebas.md), arquitectura, modelo de datos y flujo del dinero del repositorio.

El checkout previo prohibía pendientes en la pantalla, aunque el servidor ya conservaba mecanismos de `PENDIENTE_DEVOLUCION`. La ampliación aprobada permite cobrar con llaves pendientes; las reglas de alquileres se conservan. Esta decisión sustituye la prohibición anterior exclusivamente para llaves.

El código ya tenía tarifas históricas, identificadores estables, correlativos anuales, identificación por DNI, catálogo reducido de productos, bloqueo de stock y devoluciones por cantidad con operación identificada. Se reutilizaron. La migración `2026_12_09_010000_modulo03_ingresos.php` y los documentos 12, 14 y 15 se conservan sin reescritura.

La base real se inspeccionó sin migrarla. La reconciliación encontró 120 cuentas antiguas ANULADO y 86 candados aparentemente pendientes, sin cuentas activas. Por decisión expresa del usuario, se conservan como historia, sin simular devolución ni inventar códigos físicos. La excepción solo corresponde a registros anteriores a 03-A: `control_llaves_version IS NULL`. Una cuenta nueva anulada con candados pendientes sigue impidiendo cambiar de modalidad.

La instalación usa una base independiente por establecimiento, conforme a Notion. No se incorporó un selector de establecimiento suministrado por el navegador. Configuración, usuarios, claves físicas y operaciones quedan en la conexión de cada instalación. Esto no constituye un esquema compartido multiempresa.

Línea base comprobada: 90 pruebas Feature / 295 aserciones, 5 pruebas JS de temporizadores, regresión de temporizadores, linter transaccional y build de Vite. El comando de PHPUnit debe indicar `--testsuite=Feature`: el repositorio no incluye la carpeta `tests/Unit` que referencia su configuración general.

## 2. Antes y ahora

| Área | Antes | Implementación 03-A |
|---|---|---|
| Control | Solo cantidad entregada/devuelta. | Cantidad o códigos individuales, elegidos en Ajustes. |
| Cuenta activa | La cantidad se mostraba como si fuera número de llave. | Cantidad identificada como candados; en modo numerado se muestran códigos completos y se busca por los códigos pendientes. |
| Ingreso sin llaves | Permitido por el contador. | Se conserva en ambas modalidades. |
| Entrega adicional | Mezclada con ajustes de personas/candados. | Operación independiente de tarifas y personas; selección física en modo numerado. |
| Devolución | Restar una cantidad. | Selección de asignaciones concretas; devolución parcial o completa; no se libera otra llave. |
| Pérdida | Botón con S/10 fijo que marcaba la llave como devuelta. | Incidencia persistente, llave no disponible y penalidad opcional configurada, sin precio predeterminado. |
| Cobro | La pantalla bloqueaba cualquier llave pendiente. | Se cobra y queda pendiente la devolución; devolver la última llave puede cerrar la visita sin otro comprobante. |
| Descuentos y recargos | El total cobrado no quedaba completamente reflejado en el ingreso. | Se persisten en la misma transacción para que no reaparezca un saldo al devolver la llave. |
| Cuenta de varios días | Desaparecía de activos después de 24 horas. | Las cuentas con estados pendientes continúan accesibles. |
| Cambio de modalidad | No existía. | Exclusión transaccional frente a ingresos nuevos, validación de pendientes y versión de formulario. |

## 3. Arquitectura y persistencia

Migración nueva: `api/database/migrations/2026_12_09_020000_modulo03a_llaves.php`.

| Entidad/cambio | Finalidad |
|---|---|
| `control_llaves` | Una configuración por instalación: modalidad, versión y penalidad opcional. Predeterminado CANTIDAD, penalidad desactivada e importe NULL. |
| `ingresos.modalidad_llaves` | Modalidad histórica, independiente de posteriores cambios de Ajustes. Históricos: CANTIDAD. |
| `ingresos.control_llaves_version` | Marca la configuración aplicada al ingreso nuevo; NULL identifica historia anterior a 03-A. |
| `ingresos.penalidad_llaves` | Parte persistente de la penalidad de pérdidas de llaves, separada de los recargos manuales. |
| `llaves` | Código único de hasta 32 caracteres y estado operativo ACTIVA, PERDIDA, MANTENIMIENTO o DESACTIVADA. No hay borrado. |
| `llave_asignaciones` | Cuenta, llave, código histórico, trabajador/fecha de entrega y resolución. Cada nueva entrega crea una asignación diferente. |
| `llave_eventos` | Entregas, devoluciones, pérdidas, recuperaciones, estados, configuración y permisos; actor autenticado y cliente/cuenta cuando corresponde. |
| `llave_permisos` | Capacidades especiales PERDIDA, RECUPERACION e HISTORIAL. Administrador conserva acceso completo. |
| `ingreso_operaciones` ampliada | Usuario, hash de solicitud y respuesta JSON; conserva el contrato anterior. |

La disponibilidad no se guarda como un booleano: se calcula con el estado operativo de la llave y su asignación activa. Una columna generada nullable `llave_activa` tiene restricción UNIQUE. Al resolver una asignación queda NULL; nunca se modifica una entrega posterior al reintentar la anterior. No existe una restricción permanente `ingreso_id + llave_id`: la misma llave puede entregarse de nuevo después de devolverla.

Las relaciones nuevas usan claves foráneas con borrado restringido. El historial de operaciones también impide borrar al trabajador desde la administración de usuarios. Se mantienen las columnas GENERATED existentes sin escribirlas.

La migración comprueba tablas y columnas para poder reanudarse después de un DDL parcial. `down()` bloquea una reversión destructiva: no elimina asignaciones, cuentas ni trazabilidad.

## 4. Transacciones, permisos e idempotencia

El orden de bloqueo es configuración, cuenta y llaves ordenadas por ID. Los ingresos y operaciones normales toman un bloqueo compartido de configuración; el cambio de modalidad toma bloqueo exclusivo. Esto permite operación simultánea y evita que la configuración cambie mientras se crea una cuenta incompatible.

El formulario envía la versión de configuración. Un formulario obsoleto obtiene 409. Los clientes anteriores sin versión siguen siendo compatibles únicamente con CANTIDAD. El usuario de la creación del ingreso se obtiene de la sesión, no del cuerpo enviado.

Entregas y devoluciones se ejecutan por lote. Se validan todas las llaves antes de confirmar. El identificador `operacion_id` es obligatorio en las nuevas operaciones sobre una cuenta; se guarda junto al hash del tipo, selección/cantidad y observaciones y al actor. Un reintento idéntico recupera la respuesta; cambiar selección, cantidad o responsable con la misma clave produce 409. La unicidad física de la asignación también se verifica directamente en MariaDB.

Administración de catálogo/configuración y mantenimiento/desactivación: administrador. Entrega y devolución: administrador o recepción. Pérdida, recuperación e historial ampliado: administrador o capacidad concedida en el servidor. Un usuario inactivo es rechazado. La interfaz no sustituye esas comprobaciones.

Las escrituras administrativas son transaccionales y auditadas. Los códigos únicos evitan repetir altas masivas; la versión protege una configuración obsoleta. No se permite eliminar registros con historia.

El endpoint genérico `/admin/config` no puede modificar estos ajustes: se guardan en otra tabla y el cambio pasa por `/llaves/config` y sus validaciones transaccionales.

## 5. Flujos funcionales

### Ajustes y catálogo

En Ajustes aparece **Control de llaves y candados**. El catálogo se habilita con NUMERACION. Se registran llaves individuales o rangos con prefijo y relleno de ceros; hay vista previa, límite de 500 códigos por operación y rechazo completo ante duplicados. Se recortan espacios y se convierten letras a mayúsculas conservando ceros. Se admiten códigos como `01`, `A-01` y `VIP-01`.

Búsqueda por prefijo literal, páginas de 50, estado operativo y disponibilidad. El historial se consulta aparte y se pagina. La recuperación requiere autorización y motivo. Una llave ocupada no se desactiva ni pasa a mantenimiento sin resolver antes su asignación.

### Ingreso y operación diaria

CANTIDAD conserva el contador y permite cero candados; no consulta el catálogo. NUMERACION incorpora búsqueda y selección múltiple, indica ocupadas/no operativas y permite selección vacía. F4 enfoca el contador o la búsqueda según modalidad. La entrega adicional no cambia precios ni número de personas.

Cuentas activas, detalle y checkout comparten `['activos']` de React Query y el sondeo operativo de cinco segundos. La disponibilidad comparte claves de consulta con búsqueda/página. Las operaciones invalidan cuentas y catálogo afectados. No se carga el historial completo del catálogo en el formulario.

### Cobro y devolución

Ejemplo: llaves 05, 12 y 25; devolver 12 resuelve únicamente su asignación, libera 12 y deja pendientes 05 y 25. Una devolución ajena, repetida con otra operación o mayor que la cantidad pendiente se rechaza.

Se permite cobrar conservando llaves pendientes. El ingreso queda `PENDIENTE_DEVOLUCION`. Al resolver la última llave se finaliza solo si el saldo está cubierto y no quedan alquileres o servicios pendientes; una cuenta no pagada sigue abierta. Devolver no genera cobro ni boleta.

En modo numerado `devolver_todo` se rechaza para impedir devoluciones físicas ficticias. La interfaz dejó de enviar el bloqueo genérico de pendientes; los alquileres conservan sus comprobaciones del servidor. La repetición de checkout de una cuenta cobrada no emite otro comprobante ni altera importes cerrados. Los descuentos, recargos y cargos de pérdida que formaron el cobro se guardan para conservar el saldo canónico.

### Pérdida y penalidad

Una pérdida identifica llave/asignación, cliente, cuenta, trabajador autenticado, fecha y observaciones. La llave pasa a PERDIDA y deja de estar asignada, pero no vuelve a estar disponible. Recuperarla genera otro evento y no borra ni devuelve automáticamente una penalidad ya aplicada.

Antes del cobro, una penalidad habilitada se incorpora una vez a la cuenta; su detalle usa el formato existente de pérdidas del ticket, sin rediseñar la impresión. Los importes de S/7,50 presentes en pruebas son fixtures, no valores predeterminados del sistema.

> **Decisión comercial pendiente:** si la visita ya se cobró, se registra la pérdida y el importe propuesto con `cobro_bloqueado`, pero no se modifica el comprobante ni se cobra un adicional. Se bloquea únicamente ese cargo. La visita puede finalizar si su obligación física ya se resolvió y no quedan otras obligaciones. Hace falta aprobar cómo emitir/cobrar ese adicional o condonarlo; no se implementó un flujo monetario inventado.

## 6. Archivos afectados

| Grupo | Archivos |
|---|---|
| Dominio nuevo | `api/app/Support/ControlLlaves.php`, `api/app/Http/Controllers/ControlLlavesController.php` |
| Integración API | `IngresosController.php`, `BoletasController.php`, `UserController.php`, `api/routes/api.php` |
| Esquema | Migración aditiva `2026_12_09_020000_modulo03a_llaves.php` |
| UI nueva reutilizable | `useControlLlaves.ts`, `SelectorLlaves.tsx`, `ControlLlavesPanel.tsx`, `ControlLlavesSettings.tsx` |
| UI integrada | `NewIngresoPage.tsx`, `ActiveAccountsPage.tsx`, `AddPersonasModal.tsx`, `DetalleIngresoModal.tsx`, `CheckoutModal.tsx`, `ConfiguracionPage.tsx` |
| QA y evidencia | `api/tools/contract/modulo03a_*`, wrapper `qa03a_modulo03_regresion.php`, `frontend/tests/modulo03a-browser.cjs`, `docs/evidencias/modulo03a/` |
| Documentación | Este archivo, índice README y actualización del estado de devoluciones en `03-flujo-del-dinero.md` |

No se reimplementaron tarifas, DNI, productos, correlativos, stock, caja ni reservas. Se conservaron sus servicios y pruebas; los cambios monetarios se limitan a integrar penalidades y conservar los importes ya cobrados en el cierre con devoluciones pendientes.

## 7. Pruebas y resultados reales

Las pruebas de concurrencia ejecutan procesos PHP independientes sobre MariaDB 10.11.18 local. No se sustituyeron por SQLite ni mocks. Las pruebas Feature y de temporizadores en memoria se ejecutan además como regresión.

- `sauna_m03a_qa`: casos funcionales numerados y operaciones monetarias.
- `sauna_m03_qa`: regresiones originales y comparación contra el commit de referencia.
- `sauna_m03a_qa2`: segunda instalación, carrera de modalidad y matriz de cantidad.
- `sauna_m03a_restore`: interrupción/reanudación y ensayo de respaldo/restauración.

El snapshot de QA está anonimizado y contiene 1.709 ingresos. No es el respaldo de 1.750 ingresos de la base del negocio citado en el documento 15. En la regresión original se conserva su mensaje heredado que dice 1.750; el ensayo 03-A mide realmente 1.709 y compara sus hashes. No se confundieron estos dos conjuntos.

| Caso | Evidencia comprobada | Resultado |
|---|---|---|
| M03-T01 | Stock de última unidad concurrente, repetidos y productos sin control de stock. | PASS |
| M03-T02 | Cliente y DNI simultáneos, rechazo de cuenta activa duplicada, reingreso tras cierre. | PASS |
| M03-T03 | 20 ingresos concurrentes con códigos únicos y reinicio anual en 00001. | PASS |
| M03-T04 | Cantidades concurrentes, exceso e idempotencia de devolución. | PASS |
| M03-T05 | Tarifas nuevas, cambio de nombre/precio/estado, conservación de precio en ticket. | PASS |
| M03-T06 | Rollback tras escritura y conservación histórica; complementado con recuperación 03-A. | PASS |
| M03-T07 | DNI existente con/sin cuenta y DNI desconocido. | PASS |
| M03-T08 | Cantidad, cero candados, parciales/adicionales e inexistencia de consultas al catálogo. | PASS |
| M03-T09 | Individual, rango, vista previa, ceros/prefijos, duplicados y asignaciones. | PASS |
| M03-T10 | Dos procesos por la misma llave: un éxito y un 409, una sola asignación activa. | PASS |
| M03-T11 | Devolver 12 de 05/12/25 libera solo 12. | PASS |
| M03-T12 | Última devolución pagada finaliza; no pagada sigue abierta; alquiler pendiente impide cierre. | PASS |
| M03-T13 | Asignación de otra cuenta rechazada y endpoint escalar no devuelve llaves numeradas. | PASS |
| M03-T14 | Reintento tras reasignar la llave no libera la nueva asignación; conflicto de actor/payload. | PASS |
| M03-T15 | Pérdida con/sin penalidad, recuperación autorizada, llave no disponible y cargo postpago bloqueado. | PASS |
| M03-T16 | Cobro con llaves pendientes, visibles después de 24h y devolución sin otro comprobante. | PASS |
| M03-T17 | Código literal, ceros, prefijos y búsqueda de cuenta en navegador por la llave física. | PASS |
| M03-T18 | Guardas de pendientes, versión obsoleta, carrera con ingreso y excepción solo para historia anterior. | PASS |
| M03-T19 | 401/403, usuario inactivo, permisos concedidos/revocados y dos bases independientes con IDs locales coincidentes. | PASS |
| M03-T20 | Fallos tras inserción/actualización, rollback de lote/configuración/pérdida/recuperación, DDL parcial y restauración. | PASS |
| M03-T21 | Matriz 0/50/150 y 1/3/6 sesiones; páginas de 50; SQL constante en entregas/devoluciones masivas; EXPLAIN. | PASS |
| M03-T22 | Entrega adicional sin cambiar personas/tarifas; carrera entre cuentas y contra checkout. | PASS |

Regresiones adicionales: 90 Feature / 295 aserciones, 5 pruebas JS, temporizadores 0/1/20/100, roles de temporizadores, caja/conteos, anticipos, boletas, reservas/servicios heredados, linter transaccional y build TypeScript/Vite. Hay pruebas específicas de descuento, recargo, cargo y combinación: conservar total, caja y único comprobante tras devolver.

Navegador real Chromium, API QA real sin respuestas simuladas: Ajustes, búsqueda, selección múltiple, F4, Space, registro, búsqueda de cuenta por llave, cobro pendiente y devolución final. Escritorio 1440×1000 y móvil 390×844, sin desborde horizontal ni errores JavaScript. El modo por cantidad registra cero candados y genera cero peticiones a `/llaves/catalogo`.

### Incidencias encontradas durante las pruebas

Se corrigieron los problemas de identidad devuelta por el servicio, codificación UTF-8 en archivos nuevos, persistencia de ajustes del cobro y operaciones SQL por llave. También se corrigieron localizadores/contrato del ejecutor QA y se restauraron fixtures antes de repetir regresiones que esperan una base limpia. Los resultados adjuntos corresponden a ejecuciones posteriores a sus correcciones, no a los intentos fallidos.

El arranque de un segundo servidor de desarrollo no respetó la selección de base mediante variable externa. Se verificó su modalidad por HTTP y se sustituyó por un router QA que fija y comprueba una única base permitida; no se alteró la configuración de producción para resolverlo.

## 8. Rendimiento

Los tiempos son del controlador y SQL en este equipo local; excluyen arranque del proceso, viaje HTTP y renderizado. Son mediciones de QA, no una garantía para hosting. La comparación usa el mismo esquema/fixtures y revierte las escrituras medidas. Hay calentamiento de la versión de referencia antes de medir.

| Sesiones simultáneas | p50 referencia → 03-A | p95 referencia → 03-A | SQL referencia → 03-A |
|---|---|---|---|
| 1 | 28.34 → 33.86 ms | 37.86 → 35.63 ms | 7 → 11 |
| 3 | 44.56 → 59.48 ms | 75.52 → 96.11 ms | 7 → 11 |
| 6 | 67.99 → 138.49 ms | 121.98 → 199.42 ms | 7 → 11 |

El modo por cantidad incorpora autenticación/rol del trabajador y la configuración histórica: cuatro consultas adicionales en el registro medido (7 → 11). No se presenta como una aceleración del registro individual. Mantiene **cero consultas al catálogo**, aun con 150 llaves registradas. La mejora de escalabilidad es evitar consultas/escrituras por cada llave y compartir las peticiones del frontend.

| Operación | 50 llaves: SQL / p50 | 150 llaves: SQL / p50 |
|---|---|---|
| Entrega | 18 / 48.05 ms | 18 / 50.91 ms |
| Devolución | 14 / 40.87 ms | 14 / 49.41 ms |

Las páginas del catálogo devuelven como máximo 50 filas. Su número de consultas no crece con 50 o 150 llaves; el catálogo vacío puede evitar la consulta de filas después del conteo. El historial se consulta únicamente al solicitarlo. Los detalles se hidratan por lote, sin SELECT por llave o cuenta numerada. Se mantuvo el sondeo operativo de cinco segundos sin Redis, WebSockets ni infraestructura nueva.

EXPLAIN real: búsqueda por prefijo usa `llaves_codigo_unique` con `range`; el JOIN de disponibilidad utiliza la clave única de asignación activa con `eq_ref`; pendientes por cuenta utilizan el índice compuesto cuenta/resolución; historia utiliza llave/ID. [Planes SQL](../api/tools/contract/modulo03a_explain.json).

## 9. Evidencias y reproducción

Resultados inspeccionables:

[Manifiesto de verificación final](evidencias/modulo03a/verificacion-final.json), con hashes de fuentes y resultados.

- [Casos 08–22](../api/tools/contract/modulo03a_resultados.json).
- [Regresiones concurrentes originales](../api/tools/contract/modulo03a_regresiones_resultados.json).
- [Aislamiento, modalidad y matriz de rendimiento](../api/tools/contract/modulo03a_complementarias_resultados.json).
- [Rollback, unicidad y carrera entrega/checkout](../api/tools/contract/modulo03a_fallos_resultados.json).
- [Entregas y devoluciones masivas](../api/tools/contract/modulo03a_lotes_resultados.json).
- [Saldos con descuentos/recargos](../api/tools/contract/modulo03a_saldos_resultados.json).
- [Recuperación de migración](../api/tools/contract/modulo03a_recuperacion_resultados.json) y [restauración real de respaldo](../api/tools/contract/modulo03a_backup_resultados.json).
- [Navegación numerada](evidencias/modulo03a/navegacion.json) y [compatibilidad por cantidad](evidencias/modulo03a/cantidad.json).
- [Ajustes escritorio](evidencias/modulo03a/ajustes-escritorio.png), [ingreso móvil](evidencias/modulo03a/ingreso-movil.png), [checkout pendiente](evidencias/modulo03a/checkout-llave-pendiente.png).

Desde la raíz de la copia QA, con dependencias instaladas:

```powershell
python api/tools/contract/modulo03a_preparar.py --reset
php api/tools/contract/qa03a_modulo03_regresion.php
python api/tools/contract/modulo03a_pruebas.py
python api/tools/contract/modulo03a_saldos.py
python api/tools/contract/modulo03a_fallos.py
python api/tools/contract/modulo03a_lotes.py
python api/tools/contract/modulo03a_explain.py

python api/tools/contract/modulo03a_preparar.py --reset --base sauna_m03_qa
python api/tools/contract/modulo03a_regresiones.py

python api/tools/contract/modulo03a_preparar.py --reset --base sauna_m03a_qa2
$env:M03A_REFERENCE_API='RUTA_ABSOLUTA_DE_API_DEL_COMMIT_91547c8'
python api/tools/contract/modulo03a_complementarias.py

python api/tools/contract/modulo03a_preparar.py --reset --base sauna_m03a_restore --sin03a
php api/tools/contract/modulo03a_recuperacion.php
python api/tools/contract/modulo03a_backup.py
```

Los preparadores solo admiten nombres QA enumerados y requieren `--reset`; reconstruyen fixtures de esas bases. No deben usarse como herramientas de migración del negocio. La comparación requiere una copia del commit exacto verificada por el script. MariaDB y Chromium/Playwright se localizaron en el entorno local existente; no se añadieron como dependencias de producción.

Pruebas de navegador: API QA en 8033 y Vite en 5133; para cantidad, router `modulo03a_http_quantity.php` en 8034 y Vite en 5134 con `VITE_API_URL` correspondiente. `PLAYWRIGHT_MODULE` permite señalar `playwright-core` instalado, `PLAYWRIGHT_CHROMIUM` su ejecutable, y `MODE_QUANTITY=1` selecciona la prueba de cantidad. `modulo03a_token.php` solo funciona por CLI y con la base QA esperada; no publica secretos en la evidencia.

```powershell
# Desde api/
php artisan test --testsuite=Feature
php tools/contract/timers_regresion.php
php tools/contract/lint_tx.php
# Desde frontend/
npm run build
node --test tests/timer-logic.test.mjs
node tests/modulo03a-browser.cjs
```

## 10. Recuperación y recomendaciones para producción

1. Antes de una futura instalación, respaldar la base completa y el código, verificar restauración en otra base y confirmar el motor/esquema. Esta entrega no hace ese despliegue.
2. Detener temporalmente escrituras durante la migración en la instalación destino. Aplicar únicamente la migración nueva pendiente con la versión compatible del backend. No ejecutar `migrate:fresh`, no modificar la migración 03 original y no ejecutar `config:cache`.
3. Si falla un DDL de 03-A, conservar el estado y los logs, corregir la causa y reanudar la migración. Las guardas de tabla/columna permiten continuar sin reinsertar historia ni reiniciar la configuración.
4. Si ya hubo asignaciones numeradas, mantener esta API y su pantalla de devoluciones hasta resolverlas. Una versión anterior que desconoce los códigos no sirve para operar esas cuentas. El cambio a CANTIDAD se hace por Ajustes cuando las guardas lo permitan.
5. Para recuperar un respaldo, restaurarlo primero en una base distinta y comparar cuentas, pagos, comprobantes, asignaciones y eventos. Conciliar cualquier operación posterior al respaldo antes de sustituir la instalación. **No restaurar un respaldo antiguo sobre cobros nuevos.**

El ensayo interrumpió la creación del catálogo tras DDL, reanudó y repitió la migración. Los 1.709 ingresos conservaron el mismo SHA-256 lógico. El ensayo de dump/restauración recuperó 41 tablas con hashes iguales. Los dumps con información de negocio no se incorporaron al repositorio.

Limitaciones: falta aprobar exclusivamente el cobro adicional por pérdida después de un comprobante cerrado; las pruebas son locales y deben repetirse sobre la configuración del hosting antes de una puesta en producción. El build conserva el aviso previo de chunks de más de 500 kB; no se realizó un rediseño ni una división general del bundle fuera de 03-A. El aislamiento probado corresponde a bases independientes, no a una base compartida con `tenant_id`.

No se avanzó al Módulo 04, no se activaron reservas ni facturación electrónica nueva y no se ejecutó despliegue automático. La ampliación queda para revisión del usuario.
