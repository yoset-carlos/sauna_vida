# Casos de uso y escenarios por rol

Los casos siguientes resumen acciones y resultados del sistema actual. Los detalles y excepciones están en los documentos enlazados. Un actor puede tener varios roles, lo que modifica las opciones que ve y algunas autorizaciones.

## Recepcionista

| Caso | Inicio y pasos principales | Si ocurre una excepción | Resultado |
|---|---|---|---|
| Iniciar sesión | Introduce usuario y contraseña y selecciona rol cuando corresponde. | Credenciales inválidas o cuenta inactiva: acceso rechazado. | Accede a las opciones del rol. |
| Abrir caja | Indica fondo inicial. | Caja ya abierta o monto inválido: se rechaza. | Caja lista para la operación. |
| Registrar entrada | Busca o registra cliente; indica personas, llaves y posible pago. | Cliente con cuenta activa: no se abre otra; sin caja no se completa pago anticipado. | Cuenta para la visita. |
| Atender cuenta | Consulta, añade personas o consumos y revisa servicios. | Existencias insuficientes: consumo rechazado. | Cuenta actualizada. |
| Recibir devolución | Marca llaves y alquileres devueltos o perdidos. | No puede devolver más llaves de las entregadas. | Pendientes actualizados. |
| Cobrar | Revisa saldo, devoluciones y medios; confirma. | Pendientes en el recorrido habitual, caja cerrada o datos inválidos: no se completa. | Pago y estado de cuenta actualizados. |
| Cerrar caja | Cuenta efectivo y confirma cierre. | Cambios posteriores al conteo: se requiere uno nuevo. | Cierre y arqueo guardados. |
| Solicitar ajuste | Indica motivo y envía solicitud. | Una solicitud pendiente duplicada puede impedir otra para el mismo ingreso. | Solicitud pendiente de respuesta. |

## Cocina

| Caso | Inicio y pasos principales | Si ocurre una excepción | Resultado |
|---|---|---|---|
| Consultar cuentas | Abre Cuentas activas y busca la cuenta. | Si no encuentra la cuenta, debe coordinar con recepción. | Ve información para atenderla. |
| Agregar producto o servicio | Selecciona cuenta, producto y cantidad. | Si se controlan existencias y no alcanzan, se rechaza. | Consumo agregado. |
| Iniciar servicio | Selecciona un servicio pendiente y lo inicia. | Si ya no está pendiente, no se inicia nuevamente. | Atención en curso. |
| Extender servicio | Selecciona un servicio y solicita más tiempo. | Si no se completan los datos requeridos, se rechaza. | Tiempo actualizado. |
| Deshacer consumo | Solicita eliminar un consumo reciente. | Pasados diez minutos, un usuario que solo tenga cocina debe pedir ayuda a recepción. | Se elimina el consumo cuando procede. |
| Consultar productos | Abre Productos y consulta o filtra. | La vista aplica filtros específicos de cocina. | Información disponible para la atención. |

Las opciones normales de cocina no incluyen abrir la pantalla de nueva entrada, caja, pérdidas, reportes ni administración; tampoco se muestra el procedimiento habitual de devolución o cobro.

## Administrador

| Caso | Inicio y pasos principales | Si ocurre una excepción | Resultado |
|---|---|---|---|
| Realizar operación | Puede recorrer entrada, atención, devolución, cobro y caja. | Se aplican las mismas condiciones de caja, pendientes e importes. | Cuenta y caja actualizadas. |
| Anular ingreso | Selecciona la cuenta o venta e indica el motivo según el formulario. | La operación puede afectar varios registros asociados y la caja. | Se anula el ingreso y se ejecutan las acciones asociadas. |
| Revisar solicitud | Consulta solicitudes y aprueba o rechaza. | El resultado depende del estado y datos de la solicitud. | Se informa la respuesta al solicitante. |
| Corregir boleta de caja cerrada | Abre la venta y realiza la corrección permitida. | Si no corresponde un administrador, se rechaza la modificación de una boleta de caja cerrada. | Corrección registrada. |
| Gestionar personal | Crea, edita, activa, desactiva o solicita borrar. | No se puede borrar a sí mismo ni a alguien con historial. | Personal actualizado o desactivado. |
| Gestionar tarifas y configuración | Revisa y actualiza las opciones del negocio. | Faltan datos o existe conflicto: el sistema rechaza el cambio. | Configuración actualizada. |
| Gestionar facturación | Revisa estado, prueba configuración y reintenta emisión. | Si la emisión no está habilitada o faltan datos, no se completa el reintento. | Estado o configuración actualizados. |

## Gerente

Si el rol está activo y asignado, puede ver las secciones de operación indicadas en la [matriz de roles](01-actores-y-roles.md). No se debe prometer que pueda cobrar o registrar devoluciones solo por ver pantallas operativas: esas acciones comprueban expresamente otros roles. Se requiere verificar su asignación y responsabilidades reales con el negocio.

## Cliente

El cliente interviene en la atención: proporciona datos cuando corresponda, ingresa con sus acompañantes, recibe productos o servicios, devuelve llaves y artículos, paga y recibe su comprobante. La revisión no identificó un recorrido de acceso directo para que el cliente gestione estas operaciones por sí mismo.

## Estados que conviene distinguir

| Elemento | Estados o situaciones importantes |
|---|---|
| Cuenta | Activa; finalizada o cerrada; en circunstancias excepcionales, pendiente de devolución. |
| Alquiler | En uso; devuelto; perdido. |
| Servicio | Pendiente de inicio; en atención; finalizado. |
| Caja | Abierta; conteo registrado; cerrada. Si el libro cambia, el conteo debe actualizarse. |
| Reserva | Pendiente; puede completarse al finalizar la visita asociada; también puede modificarse o eliminarse. |
| Solicitud | Pendiente; aprobada o rechazada; una aprobada puede quedar completada tras el ajuste. |
