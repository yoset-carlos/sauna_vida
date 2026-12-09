# Ingreso y atención del cliente

## Objetivo y participantes

Registrar una visita y mantener una cuenta a la que se puedan agregar personas, consumos y servicios. Participan el cliente y el trabajador de recepción o administración. El gerente tiene acceso a la pantalla de nueva entrada si el rol está habilitado.

## Caso de uso: registrar una nueva entrada

**Antes de empezar:** el trabajador inició sesión. Si se cobrará por adelantado, debe existir una caja abierta.

1. El trabajador abre Nueva entrada.
2. Busca al cliente o ingresa sus datos. Puede consultar los datos asociados al documento de identidad; si la consulta externa no ayuda, puede registrar los datos disponibles manualmente.
3. Indica las cantidades de personas según las tarifas disponibles y la cantidad de llaves entregadas, cuando corresponda.
4. Puede incluir consumos iniciales y optar por un pago anticipado.
5. El sistema calcula el importe de acceso con las tarifas vigentes y agrega los consumos incluidos.
6. Al confirmar, registra el ingreso y presenta la cuenta en la relación de cuentas activas.

### Decisiones y casos alternativos

| Situación | Resultado |
|---|---|
| Ya existe un cliente con el documento indicado | Se utiliza el cliente encontrado. |
| No se encuentra por documento, pero coincide un nombre exacto | Se puede asociar al cliente encontrado por nombre. |
| No se encuentra un cliente y se proporcionó un nombre manual | Se crea un registro de cliente. |
| El cliente identificado ya tiene un ingreso activo | Se rechaza una segunda cuenta activa para ese cliente. |
| Se elige pago anticipado y no hay caja abierta | No se completa el ingreso con ese pago. |
| No se elige pago anticipado | La cuenta se mantiene para que se atienda y liquide después. |
| El cliente viene de una reserva | Se puede vincular la visita a ella desde el recorrido correspondiente. |

**Pago anticipado:** el importe pagado queda asociado a la visita y se descuenta al calcular el saldo posterior. El sistema contempla efectivo, Yape y su combinación; otros medios no habilitados se rechazan.

## Atención mientras la cuenta está abierta

Desde Cuentas activas el personal puede consultar la cuenta y sus consumos. Recepción puede añadir personas, gestionar la información del cliente y registrar la devolución de llaves. Cocina puede atender consumos y servicios. Administración dispone además de la opción de anulación de ingreso.

Cuando se devuelven llaves, la cantidad debe ser mayor que cero y no puede superar las llaves entregadas. Mientras existan llaves o alquileres pendientes, el recorrido habitual de cobro mantiene bloqueada la salida hasta resolverlos.

```mermaid
sequenceDiagram
    actor C as Cliente
    actor R as Recepción
    participant S as Sistema
    C->>R: Solicita ingreso y entrega sus datos
    R->>S: Busca o registra al cliente
    R->>S: Indica personas, llaves y consumos iniciales
    alt Cliente con cuenta activa
        S-->>R: Informa que debe cerrar la cuenta anterior
    else Pago anticipado sin caja abierta
        S-->>R: Solicita abrir caja
    else Datos aceptados
        S-->>R: Crea la cuenta y calcula el importe
        R-->>C: Continúa la atención
    end
```
