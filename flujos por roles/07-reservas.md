# Reservas

## Disponibilidad del módulo

El sistema conserva la gestión de reservas, pero no la presenta actualmente en el menú principal. La sección existe para administración, recepción y gerente; cocina no tiene acceso normal a esa sección. No se comprobó si el negocio la usa actualmente.

## Caso de uso: crear una reserva

1. El trabajador selecciona un cliente existente o introduce un nombre temporal.
2. Elige el recurso, la fecha y la hora de inicio. Puede indicar duración, contacto, adelanto, precio y notas según los datos disponibles.
3. El sistema calcula la hora de fin según la duración proporcionada o la duración del recurso.
4. Comprueba la disponibilidad para ese recurso y horario.
5. Si la capacidad lo permite, registra la reserva, normalmente como pendiente, y genera un código.
6. Si no hay capacidad suficiente, rechaza la reserva por conflicto.

La disponibilidad considera la capacidad del recurso: una coincidencia de horario no significa necesariamente conflicto si todavía queda capacidad.

| Situación | Resultado |
|---|---|
| No se indica recurso, fecha u hora | Se rechaza por datos incompletos. |
| No se identifica cliente ni se indica nombre temporal | Se solicita una identificación del cliente. |
| El horario supera la capacidad disponible | Se rechaza por conflicto. |
| Se modifica una reserva a un horario con conflicto | Se rechaza el cambio. |
| El cliente llega | Se puede crear una entrada vinculada a la reserva. |
| Se finaliza una visita vinculada | La reserva puede quedar completada. |

## Consultar, modificar o eliminar

El módulo incluye calendario, detalle, cambios de datos y eliminación de una reserva. Algunas pantallas ofrecen añadir consumos a la reserva. **Limitación identificada:** el sistema presenta esa opción, pero el código indica que registrar un consumo asociado únicamente a una reserva falla con el esquema previsto. No se ha vuelto a comprobar en ejecución durante esta revisión.

```mermaid
flowchart TD
    A[Elegir cliente y recurso] --> B[Indicar fecha y hora]
    B --> C{¿Hay capacidad?}
    C -- No --> D[Informar conflicto]
    C -- Sí --> E[Registrar reserva pendiente]
    E --> F{¿Cliente llega?}
    F -- Sí --> G[Crear entrada vinculada]
    G --> H[Atender y cobrar]
    H --> I[Completar reserva cuando corresponda]
```
