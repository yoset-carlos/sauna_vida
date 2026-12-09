# Validación local del módulo 01

Fecha: 8 de diciembre de 2026. Las pruebas de MariaDB y navegador usaron el snapshot de QA en una instancia temporal independiente, puerto 13317; las modificaciones de prueba se aplicaron solo a esa instancia.

## Resultados

- Laravel: 86 pruebas, 278 aserciones, ejecutadas sobre SQLite en memoria. El comando normal falla porque `phpunit.xml` referencia `tests/Unit`, directorio que no existe; se ejecutó la suite Feature directamente con configuración aislada.
- El harness `api/tools/contract/timers_regresion.php` comprobó 0, 1, 20 y 100 temporizadores, paridad entre listado y consulta individual, exclusión de finalizados, estados pendiente y vencido, ausencias y control de acceso. Estas pruebas usaron SQLite.
- `node --test frontend/tests/timer-logic.test.mjs`: cinco pruebas aprobadas del reloj, desfase, suspensión simulada, umbrales, avisos simultáneos, deduplicación y extensión.
- Frontend: `npm run build` aprobado; linter de transacciones PHP aprobado.
- Navegador con 19 cuentas y 20 temporizadores en QA: servicio pendiente iniciado y contador actualizado; extensión de 30 minutos reflejada en la pantalla y en una segunda pestaña; dos avisos simultáneos mostrados en secuencia; servicio vencido mostrado en `00:00`.

## Medición SQL en MariaDB 10.11.18

Con 20 temporizadores activos, 50 ejecuciones por método y una ejecución inicial de calentamiento, ejecutadas localmente desde PHP contra la copia QA:

| Método | Consultas por listado | p50 | p95 |
| --- | ---: | ---: | ---: |
| Patrón anterior: lista de IDs y consulta individual | 21 | 19,90 ms | 27,86 ms |
| Listado con JOIN | 1 | 1,24 ms | 1,86 ms |

Son tiempos del método y SQL en este equipo, no latencias HTTP ni una estimación de capacidad en hosting compartido.

EXPLAIN del listado global recorrió el índice primario de `servicios_activos` (123 filas estimadas) y usó búsquedas `eq_ref` por clave primaria para los JOIN. En cuentas activas usó `idx_fecha` y los índices existentes de ingreso en las subconsultas. Con esta muestra no se justifica agregar índices sin más mediciones.

En un intervalo observado de 25 segundos con dos pestañas hubo 10 GET a temporizadores y 10 GET a cuentas activas, más un OPTIONS por cada GET debido a CORS. No aparecieron peticiones por tarjeta o cuenta en el registro observado. La muestra no incluye toda la carga de la aplicación ni mide un escenario de producción.

## Pendiente de validación

- Medir latencia HTTP y carga con 1, 3 y 6 sesiones simultáneas, y datos con 0, 1, 20 y 100 temporizadores en MariaDB.
- Probar reconexión de red, suspensión real de pestaña, cierre de cuenta y regresiones completas de checkout en la copia QA. No se ha validado el comportamiento en hosting.
- La API de prueba arrancada inicialmente con `artisan serve` tomó la configuración normal al descartar variables de entorno. En esa etapa se realizaron inicio de sesión y lecturas; no se ejecutaron escrituras. Después se fijó y verificó la conexión a la copia aislada antes de probar operaciones.
