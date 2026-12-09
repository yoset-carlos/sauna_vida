# Consumos, servicios y devoluciones

## Participantes y tipos

Cocina, recepción y administración pueden registrar consumos para una cuenta. El cliente recibe el producto o servicio; recepción se encarga de la devolución de llaves y artículos alquilados.

| Tipo | Tratamiento durante la visita |
|---|---|
| Venta | Se añade el producto y su importe a la cuenta. |
| Alquiler | Se registra el artículo y queda pendiente su devolución o declaración de pérdida. |
| Servicio | Se añade el servicio; puede quedar pendiente de inicio y tener un tiempo de atención. |

## Registrar un consumo

1. El trabajador abre una cuenta activa y elige el producto o servicio.
2. Indica la cantidad y confirma.
3. El sistema comprueba que el producto exista. Cuando tiene control de existencias, comprueba la cantidad disponible; si no alcanza, rechaza el registro e informa la disponibilidad.
4. Se añade el importe correspondiente a la cuenta. Cuando el producto controla existencias, se descuenta la cantidad registrada.
5. Si es un alquiler, queda en uso. Si es un servicio, se genera su atención pendiente de inicio.

## Iniciar y extender un servicio

1. El trabajador identifica el servicio pendiente y lo inicia cuando empieza la atención.
2. El sistema registra su duración y muestra el tiempo de atención.
3. Si se necesita más tiempo, el trabajador puede solicitar una extensión.
4. Un servicio que ya no esté pendiente no puede iniciarse nuevamente mediante la opción de inicio.
5. Al completar el cobro de la cuenta, el sistema finaliza los servicios asociados.

## Corregir un consumo

- Recepción o administración pueden corregir consumos antiguos.
- Cuando la persona solo tiene permisos de cocina, puede deshacer un consumo dentro de los **10 minutos** posteriores. Pasado ese plazo debe pedir la corrección a recepción.
- La regla se basa en el tiempo transcurrido, no en quién creó el consumo: uno reciente puede haber sido registrado por otra persona.
- La eliminación puede afectar las existencias y el total de la cuenta. Las reglas de existencias no son uniformes en todos los procedimientos, por lo que no debe suponerse que toda corrección produce el mismo ajuste.

## Registrar devolución o pérdida

1. Recepción o administración revisa las llaves y los artículos alquilados.
2. Para cada alquiler registra si fue **devuelto** o **perdido**. Se rechaza una opción distinta y no se puede tratar como alquiler un consumo que no lo sea.
3. Registra las llaves devueltas sin superar las entregadas.
4. Si hay un cargo por pérdida o penalidad, se incorpora en el cobro según corresponda.
5. El recorrido habitual impide cobrar mientras existan llaves o alquileres aún pendientes.

```mermaid
flowchart TD
    A[Cuenta activa] --> B[Seleccionar producto o servicio]
    B --> C{¿Controla existencias?}
    C -- Sí --> D{¿Hay suficiente?}
    D -- No --> E[Rechazar y mostrar disponibilidad]
    D -- Sí --> F[Registrar consumo]
    C -- No --> F
    F --> G{Tipo}
    G -- Servicio --> H[Pendiente de inicio]
    H --> I[Iniciar y extender si corresponde]
    G -- Alquiler --> J[En uso]
    J --> K[Recepción marca devuelto o perdido]
    G -- Venta --> L[Importe agregado a cuenta]
```
