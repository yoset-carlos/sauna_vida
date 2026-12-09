# Cobro, comprobantes y correcciones

## Caso de uso: cobrar una cuenta

**Participantes:** cliente y recepcionista o administrador. La atención normal parte de una cuenta activa y una caja abierta.

1. El trabajador abre la cuenta y revisa personas, consumos, servicios y pagos anteriores.
2. Comprueba que las llaves y los alquileres se hayan devuelto o se hayan gestionado como pérdida.
3. Si corresponde, registra descuento, penalidad o cargo por pérdida.
4. Indica el pago en efectivo, Yape o una combinación y confirma.
5. El sistema calcula el saldo, registra el pago y actualiza la cuenta. Según las condiciones del cobro, registra la boleta y presenta el resultado.
6. El trabajador puede consultar o imprimir el comprobante. Si está habilitada y solicitada la emisión electrónica, el sistema intenta tramitarla.

**Cálculo general:** importe de acceso + consumos + servicios + penalidades y cargos − descuento − pagos registrados anteriormente. El saldo no baja de cero.

### Condiciones y alternativas

| Situación | Resultado actual |
|---|---|
| Faltan llaves o alquileres en el recorrido habitual | El botón de cobro queda bloqueado; hay que resolverlos. |
| Ya se finalizó o cerró la cuenta | Se rechaza procesarla otra vez. |
| No hay caja abierta | No se completa el cobro que requiere caja. |
| Existe un pago anticipado | Se descuenta del monto por pagar. |
| Descuento o cargo manual negativo | Se rechaza. |
| El descuento supera los cargos de la cuenta | Se rechaza. |
| Se intenta usar Plin, transferencia o tarjeta | Esos medios no están habilitados y se rechazan. |
| Hay efectivo de más | El sistema calcula el vuelto; el vuelto no se considera ingreso cobrado. |
| Falla la emisión electrónica | El pago registrado no depende de que esa emisión salga bien; queda un proceso de seguimiento o reintento. |
| No se solicita emisión electrónica | La boleta local y la emisión electrónica son decisiones distintas; puede omitirse la emisión electrónica. |

**Excepción existente:** además del recorrido habitual de pantalla, el sistema conserva una alternativa para aceptar pendientes y otra para marcarlos como devueltos en conjunto. Si se aceptan pendientes, la cuenta puede quedar en estado de devolución pendiente. No se debe confundir esa posibilidad con el procedimiento habitual visible, que exige resolverlos antes de cobrar.

## Consulta y corrección posterior

1. En Ventas y comprobantes se consulta por período y se abre el detalle de la venta.
2. Según el caso se puede anular, cambiar el medio o el monto de una boleta, o corregir sus conceptos.
3. Si la caja vinculada ya cerró, modificar esa boleta exige administrador.
4. Existe un procedimiento para solicitar una corrección: el trabajador registra un motivo; la solicitud puede aprobarse o rechazarse, y una solicitud aprobada puede quedar completada al realizarse la corrección.
5. La anulación de un ingreso exige administrador y puede afectar boletas, existencias, servicios y reserva relacionada. Se debe considerar su efecto en el control de caja.

**Límite actual:** la visibilidad de las acciones y la comprobación de permisos no son iguales en todos los pasos de solicitudes y ajustes. El flujo anterior describe lo disponible; no demuestra que cada acción esté restringida de forma uniforme al responsable previsto.

```mermaid
sequenceDiagram
    actor C as Cliente
    actor R as Recepción
    participant S as Sistema
    participant F as Facturación electrónica
    C->>R: Solicita cerrar su cuenta
    R->>S: Revisa consumos, llaves y alquileres
    alt Hay pendientes en el recorrido habitual
        S-->>R: Solicita resolver las devoluciones
    else Cuenta lista
        R->>S: Indica importes y confirma pago
        alt Datos incorrectos o caja cerrada
            S-->>R: Informa el motivo y no completa el cobro
        else Pago aceptado
            S-->>R: Registra el pago y presenta el resultado
            opt Emisión electrónica habilitada y solicitada
                S->>F: Solicita emisión
                F-->>S: Confirma o informa fallo
            end
            R-->>C: Entrega o muestra el comprobante
        end
    end
```
