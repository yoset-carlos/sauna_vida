# Propuesta: corrección de una boleta cuando una cuenta tiene varias

Estado: propuesta para revisar. No autoriza cambios en reglas de cobro ni se ha implementado la corrección individual.

## Problema

Una cuenta puede tener un pago al entrar y otro al salir, cada uno con su propia boleta. El formulario actual muestra una boleta, pero sus operaciones envían el identificador de la cuenta: anular o cambiar el método puede afectar varias boletas; cambiar el monto puede tomar una distinta de la mostrada. Hasta resolverlo, la notificación enumera las boletas y no ofrece una edición que pueda afectar la incorrecta.

## Ejemplo propuesto

Una cuenta tiene la boleta A por S/ 20 y la boleta B por S/ 15. El trabajador selecciona B y solicita corregirla a S/ 18. A permanece en S/ 20 y B queda en S/ 18. La suma de comprobantes vigentes de esa cuenta pasa de S/ 35 a S/ 38.

La suma de comprobantes, el costo de la cuenta, el saldo pendiente y el dinero recibido son conceptos distintos. Que la suma de comprobantes sea S/ 38 no prueba por sí solo que se hayan recibido S/ 38 ni que la cuenta no tenga saldo pendiente. La corrección de un documento no debe registrar un pago o una devolución de dinero automáticamente.

## Comportamiento propuesto

1. Mostrar una lista con número, fecha, importe, estado, medio de pago y sesión de caja de cada boleta asociada. El trabajador elige una y ve un resumen antes de continuar.
2. La API debe recibir `ingreso_id` y `boleta_id`, comprobar que la boleta pertenece a esa cuenta, sigue vigente y que la persona tiene autorización. Si la información cambió desde que se mostró, pedir que se vuelva a revisar antes de guardar.
3. **Monto:** cambiar únicamente la boleta elegida. Calcular y mostrar la diferencia y actualizar los datos agregados de la cuenta según una regla contable aprobada; conservar los demás comprobantes. Una diferencia no crea un cobro ni una devolución automática.
4. **Medio de pago:** cambiar únicamente la boleta elegida y comprobar que su distribución por medios suma el importe de esa boleta. En pagos mixtos, solicitar el reparto explícito; no asignar todo a efectivo automáticamente.
5. **Anulación:** identificar claramente la boleta seleccionada y mostrar el efecto previsto en la cuenta y la caja. No anular otros comprobantes ni asumir que se devolvió el dinero. La operación debe respetar las reglas aplicables a documentos electrónicos.
6. **Detalle de la cuenta:** personas, tarifas y consumos pertenecen a la cuenta y no necesariamente a una boleta concreta. No presentarlos como una edición de un solo comprobante hasta definir cómo se reparte el cambio entre pagos anticipados y finales.
7. Mantener la restricción de administrador para cajas cerradas. Antes de corregir comprobantes electrónicos o cajas cerradas, definir el procedimiento fiscal y contable aplicable; no alterar retroactivamente un arqueo congelado por una actualización de pantalla.
8. Ejecutar cada corrección como una operación atómica, con bloqueo de las filas afectadas, validación de concurrencia y registro de quién cambió qué, valores anteriores y nuevos, motivo, fecha y comprobante. Mantener una ruta de revisión del ajuste y una estrategia de reversión compatible con la normativa y el estado fiscal.

## Decisiones necesarias antes de implementar

- Cómo se refleja una corrección de monto en el descuento, el total y el saldo de la cuenta cuando existen anticipos, pagos posteriores o importes ya devueltos.
- Cómo se reparte un cambio en personas, tarifas o consumos entre varias boletas; puede requerir datos que actualmente no están guardados por comprobante.
- Qué acciones se permiten con boletas anuladas, electrónicas o pertenecientes a cajas cerradas, y cómo se registra una devolución efectiva de dinero.
- Qué personas pueden solicitar, aprobar y ejecutar cada tipo de corrección.

## Verificación propuesta

Usar datos sintéticos en una base aislada. Probar una y varias boletas, anticipos, saldos pendientes, pagos mixtos, anulaciones, caja abierta y cerrada, selección de boleta ajena, dos ediciones simultáneas y fallo a mitad de operación. Verificar que solo cambia la boleta elegida, que los totales y el saldo obedecen la regla aprobada, que el arqueo congelado se conserva y que la auditoría registra el cambio.
