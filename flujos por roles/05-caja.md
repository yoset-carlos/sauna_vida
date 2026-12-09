# Caja y cierre

## Objetivo

Controlar la caja física desde su apertura hasta el conteo y cierre. En la navegación participan recepción, administración y, si está habilitado, gerente. Las acciones que requieren identificación del trabajador no deben confundirse con una autorización idéntica para todos los roles.

## Abrir caja

1. El trabajador ingresa a Caja e indica el monto inicial y, opcionalmente, notas.
2. El monto inicial no puede ser negativo.
3. El sistema verifica si existe una caja abierta. Si ya hay una, rechaza abrir otra.
4. Si no existe, abre la sesión y registra quién la abrió.

Se maneja una caja física compartida en la lógica actual; no se abre una caja independiente por cada trabajador.

## Registrar movimientos

Con la caja abierta, el trabajador puede registrar ingresos o egresos manuales. Debe indicar el tipo y los datos requeridos; un tipo inválido o la ausencia de caja abierta impide registrar el movimiento. Los cobros de las visitas también participan en la información de caja.

## Contar y cerrar

1. El trabajador cuenta físicamente el dinero e ingresa el monto contado.
2. El sistema guarda el conteo antes de revelar el efectivo esperado y la diferencia.
3. El esperado se calcula con el fondo inicial, el efectivo de las ventas, los ingresos manuales y los egresos. Los pagos por Yape no son efectivo del cajón.
4. Si cambian los movimientos después del conteo, el conteo deja de corresponder a la situación actual y debe repetirse antes de cerrar.
5. Al confirmar el cierre se utiliza el conteo guardado y se conserva el resultado del arqueo.
6. El trabajador puede consultar el historial y detalle de cajas anteriores.

| Si ocurre esto | Entonces |
|---|---|
| No hay caja abierta | No se puede operar el cierre o registrar un movimiento como si existiera. |
| Ya hay una caja abierta | No se abre otra. |
| La cantidad contada es inválida | Se rechaza. |
| El conteo se cometió con error | Existe una reapertura del conteo reservada a administración; no se identificó una pantalla dedicada para realizarla. |
| Se registra una venta o movimiento tras contar | Se solicita un nuevo conteo para cerrar con información vigente. |

```mermaid
flowchart TD
    A[Ingresar a caja] --> B{¿Hay caja abierta?}
    B -- No --> C[Indicar fondo y abrir]
    B -- Sí --> D[Registrar cobros y movimientos]
    C --> D
    D --> E[Contar efectivo físico]
    E --> F[Guardar conteo]
    F --> G[Ver esperado y diferencia]
    G --> H{¿Cambió el libro?}
    H -- Sí --> E
    H -- No --> I[Confirmar cierre]
    I --> J[Consultar historial]
```
