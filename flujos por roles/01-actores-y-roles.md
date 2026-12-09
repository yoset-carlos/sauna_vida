# Actores, roles y permisos

## Actores

| Actor | Participación |
|---|---|
| Cliente | Recibe la atención, puede identificarse, ingresar con acompañantes, utilizar servicios y productos, devolver artículos y pagar. No se identificó un acceso propio para que opere el sistema. |
| Recepcionista | Registra entradas, atiende cuentas, gestiona devoluciones y cobros, opera caja y consulta información de la operación. |
| Cocina | Consulta cuentas y productos; registra consumos e inicia o extiende servicios. Trabaja sobre las cuentas abiertas por recepción. |
| Administrador | Realiza acciones de operación y administra personal, tarifas, configuración y facturación. Tiene acciones reservadas como anular un ingreso. |
| Gerente | Figura como rol admitido por varias pantallas operativas. Su disponibilidad depende de que esté activo y asignado; no se comprobó su situación actual. Sus permisos concretos de cobro y devoluciones no deben asumirse equivalentes a los de recepción. |
| Servicio de facturación | Participa cuando está habilitada la emisión electrónica; recibe la solicitud del comprobante. No es un trabajador que navegue por el sistema. |

## Inicio y selección de rol

1. El trabajador introduce su usuario y contraseña.
2. Si los datos son inválidos, no ingresa. Si la cuenta está inactiva, el sistema rechaza el acceso.
3. Con un solo rol, queda seleccionado automáticamente. Con varios roles, el trabajador elige uno.
4. Tras ingresar o elegir rol se muestra el inicio. El rol determina qué opciones aparecen. Cocina tiene como secciones principales cuentas activas y productos.
5. El trabajador cierra sesión al terminar; si la sesión deja de ser válida, el sistema solicita ingresar nuevamente.

**Persona con varios roles:** el rol seleccionado cambia lo que ve; algunas autorizaciones consideran todos los roles activos asignados a esa persona. Por tanto, seleccionar cocina no elimina necesariamente los permisos derivados de otro rol asignado.

## Secciones visibles por rol

| Sección | Administrador | Recepción | Cocina | Gerente |
|---|---|---|---|---|
| Inicio | Sí | Sí | No aparece en el menú; la pantalla existe | Sí |
| Nueva entrada | Sí | Sí | No | Sí |
| Cuentas activas | Sí | Sí | Sí | Sí |
| Caja | Sí | Sí | No | Sí |
| Ventas y comprobantes | Sí | Sí | No aparece en el menú | Sí |
| Productos | Sí | Sí | Sí | Sí |
| Pérdidas y reportes | Sí | Sí | No | Sí |
| Personal, configuración y facturación | Sí | No | No | No |
| Reservas | No aparece en el menú | No aparece en el menú | No | No aparece en el menú |

La tabla refleja la navegación, no garantiza que cada acción esté autorizada. Por ejemplo, el cobro y las devoluciones de llaves y alquileres reconocen expresamente administrador y recepcionista; gerente no figura entre esos roles permitidos para dichas acciones.

```mermaid
flowchart LR
    A[Trabajador] --> B{Rol elegido}
    B --> C[Administrador]
    B --> D[Recepcionista]
    B --> E[Cocina]
    B --> F[Gerente si está habilitado]
    C --> G[Operación y administración]
    D --> H[Entradas, cuentas, cobro y caja]
    E --> I[Cuentas, productos y servicios]
    F --> J[Secciones operativas disponibles]
```
