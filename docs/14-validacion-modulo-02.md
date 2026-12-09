# Validación local del módulo 02

Fecha: 8 de diciembre de 2026. Se usó una instancia MariaDB 10.11.18 temporal con el snapshot de QA y datos sintéticos. Se actualizó en esa copia la columna `productos.controla_stock`, ausente del snapshot antiguo. No se desplegó el sistema.

## Resumen de pruebas

| Caso | Resultado |
| --- | --- |
| M02-T01: frecuencias | Durante una ventana de cinco minutos con el dashboard abierto se registraron 58 GET de temporizadores, 58 de cuentas, 58 de caja y 60 de solicitudes; 10 de ventas, 6 de gráficos y 5 de stock. Hubo además pruebas HTTP, una aprobación y recargas durante la ventana; las cifras no son una medición limpia de una única sesión. No se verificó una venta completa seguida de invalidación. |
| M02-T02: exactitud de caja | La prueba en MariaDB pasó para caja abierta y cerrada, pago mixto, anulación y comprobantes de un turno que cruza de día. El resultado se comparó con sumas SQL independientes. |
| M02-T03: gráfico por hora | Para 0, 1 y 500 boletas sintéticas, los totales por hora coincidieron con el reporte de movimientos; la respuesta incluyó como máximo 24 filas con hora y total. |
| M02-T04: stock | Encabezado y dashboard comparten la consulta de alertas. En navegador se ajustó un producto de QA y el panel pasó de 43 a 42 alertas inmediatamente. La lectura en reposo no descargó el catálogo para alimentar el encabezado. |
| M02-T05: solicitudes | Con 0, 1 y 20 solicitudes el listado ejecutó 1, 2 y 2 consultas de datos, respectivamente. Se incluyeron solicitudes sin ingreso y un ingreso con varias boletas. La selección de una boleta para editar sigue bloqueada por la regla contable pendiente. |
| M02-T06: privacidad y alias | Por HTTP, ambos alias rechazaron acceso sin token, consultas de otro usuario y marcado de una solicitud ajena. El dueño pudo marcarla. Cocina no pudo aprobar ni consultar solicitudes administrativas; administrador sí. Las métricas de Cocina no incluyeron solicitudes administrativas. |

También pasaron 86 pruebas PHP con 278 aserciones, el linter de transacciones, las pruebas de temporizadores y la compilación del frontend.

## Mediciones

- Con caja abierta, el método de métricas pasó de 10 a 9 consultas de datos/rol. En 30 ejecuciones locales, p50 pasó de 7,55 a 5,33 ms y p95 de 11,71 a 7,32 ms. Se comparó el contrato con el controlador anterior en la misma base.
- Con 500 boletas sintéticas, el JSON de datos de ventas, productos y detalle por hora pasó de 106.774 a 983 bytes al sustituir el detalle individual por agregados. Se midió el contenido JSON, sin cabeceras ni compresión HTTP.
- EXPLAIN utilizó `idx_fecha` para el gráfico por hora e `idx_ingreso` para consultar boletas por ingreso. No se añadieron índices.
- Una prueba de ráfagas contra el servidor PHP de desarrollo simuló 1, 3 y 6 clientes: 21, 63 y 126 solicitudes, respectivamente, con cero errores. Los p95 fueron 370,49 ms, 987,25 ms y 2.242,48 ms. Son resultados del servidor local de desarrollo, no capacidad validada del hosting ni una prueba continua de cinco minutos por cada nivel de concurrencia.

## Límites y pendientes

- La elección de una boleta entre varias no está habilitada para edición: los endpoints actuales de corrección actúan sobre la cuenta y podrían modificar una boleta distinta o varias. Véase la [propuesta de corrección individual](13-propuesta-correccion-boletas.md).
- Falta verificar una venta y el refresco de cada indicador en dos dispositivos, apertura y cierre de caja entre dispositivos, reconexión de red, carga sostenida de cinco minutos con 1, 3 y 6 sesiones, y uso de CPU/RAM del hosting. No se ha validado capacidad de producción.
