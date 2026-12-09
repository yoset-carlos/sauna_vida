# Flujos del sistema por roles

Fecha de revisión: 8 de diciembre de 2026. Este documento describe el código presente en el repositorio, no una propuesta de funcionamiento. Los recorridos se reconstruyeron por lectura de rutas, pantallas, controladores y reglas. La ejecución no pudo comprobarse: el entorno de análisis rechazó las conexiones a `localhost`. La configuración y los datos reales pueden cambiar los resultados; las rutas que no se pudieron probar se describen como **comportamiento leído**, no observado en producción.

## 1. Cómo leer los permisos

Hay tres niveles distintos:

1. **Menú:** lo que se muestra para el rol seleccionado, definido en [`navegacion.ts`](../frontend/src/components/layout/navegacion.ts).
2. **Ruta de pantalla:** lo que React permite abrir escribiendo la URL, definido en [`Router.tsx`](../frontend/src/Router.tsx).
3. **API:** lo que efectivamente valida el servidor, en [`api.php`](../api/routes/api.php), los controladores y [`RequiereRol.php`](../api/app/Http/Middleware/RequiereRol.php). Ocultar un botón no equivale a restringir su endpoint.

El inicio de sesión devuelve los roles activos del usuario. El rol elegido gobierna la interfaz, pero `RequiereRol` consulta en la base **todos los roles activos asignados al usuario**, no exclusivamente el rol seleccionado. Así, una persona con roles de cocina y administrador puede tener acceso de administrador en la API aunque haya seleccionado cocina en la interfaz. `GERENTE` aparece en listas del frontend para operación, pero su existencia y actividad dependen de la base; el código de comentarios indica que estaba inactivo en los datos consultados anteriormente, sin que aquí se haya verificado su estado actual. `ADMIN` se normaliza en navegación, pero `SoloRoles` compara el nombre sin esa normalización: no debe asumirse equivalencia universal entre `ADMIN` y `ADMINISTRADOR`.

## 2. Roles y navegación

| Pantalla | Administrador | Recepcionista / gerente | Cocina | Observación |
|---|---|---|---|---|
| `/dashboard` | Menú y ruta | Menú y ruta | Ruta directa, sin entrada en menú | Cocina normalmente inicia en cuentas. |
| `/ingresos` | Menú y ruta | Menú y ruta | Menú y ruta | Cuentas activas. |
| `/ingresos/nuevo` | Menú y ruta | Menú y ruta | Denegada en router | Nueva entrada. |
| `/caja` | Menú y ruta | Menú y ruta | Denegada en router | Sesión, movimientos y cierre. |
| `/ingresos/historial` | Menú y ruta | Menú y ruta | Ruta directa, sin menú | Ventas y comprobantes. |
| `/productos` | Menú y ruta | Menú y ruta | Menú y ruta | La vista aplica filtros específicos para cocina. |
| `/perdidas`, `/reportes` | Menú y ruta | Menú y ruta | Denegada en router | Pérdidas y reportes. |
| `/reservas` | Ruta directa | Ruta directa | Denegada en router | Módulo conservado, oculto del menú. |
| `/admin/personal`, `/admin/configuracion`, `/admin/facturacion` | Menú y ruta | Denegada | Denegada | Solo `ADMINISTRADOR` en `SoloRoles`. |
| `/boleta/:id` | Con token | Con token | Con token | Sin layout y sin exigir rol seleccionado. |

Sin token, las rutas protegidas redirigen a `/login`; con token pero sin rol seleccionado, al selector. Una ruta `SoloRoles` no autorizada redirige a `/dashboard`. Las rutas desconocidas van a la página inicial del rol si hay token, o al login si no. El menú móvil reutiliza los destinos filtrados y limita la barra inferior a cuatro.

```mermaid
flowchart TD
    A[Login] --> B{Credenciales válidas}
    B -- No --> A
    B -- Sí --> C{Cantidad de roles}
    C -- Uno --> D[Selecciona automáticamente]
    C -- Varios --> E[Selección de rol]
    D --> F[/dashboard/]
    E --> F
    F --> G{Rol seleccionado}
    G -- Cocina --> H[Cuentas activas y productos]
    G -- Recepción o gerente --> I[Entrada, cuentas, caja, ventas, productos, pérdidas y reportes]
    G -- Administrador --> J[Operación y administración]
    H --> K[Consumos y servicios]
    I --> L[Ingreso, atención y cobro]
    J --> L
    J --> M[Personal, configuración y facturación]
    N[URL raíz /] --> O{Cocina}
    O -- Sí --> H
    O -- No --> F
```

**Matiz:** el login y el selector navegan explícitamente a `/dashboard`; la redirección de `/` y de rutas desconocidas usa `inicioDe`, que envía cocina a `/ingresos`. No son la misma transición. Véanse [`LoginPage.tsx`](../frontend/src/pages/auth/LoginPage.tsx), [`RoleSelectionPage.tsx`](../frontend/src/pages/auth/RoleSelectionPage.tsx) y el router.

## 3. Acceso y sesión

1. La persona escribe usuario y contraseña. `POST /auth/login` busca el usuario, comprueba la contraseña y su estado activo, consulta sus roles activos y devuelve usuario, roles y JWT. Si faltan credenciales responde 422; credenciales inválidas 401; cuenta inactiva 403.
2. El store persistente guarda token, usuario y roles en `auth-storage`. Si llega un solo rol, lo selecciona automáticamente; con varios, se muestra el selector.
3. Axios envía el JWT como `Authorization: Bearer` y como `X-Auth-Token`. Un 401 limpia el store y redirige a login. El cierre de sesión también limpia el estado.
4. El middleware de rol responde 401 sin identidad y 403 si el usuario no tiene ninguno de los roles requeridos. No se aplica globalmente a todas las rutas: hay validaciones puntuales y endpoints sin ese middleware.

Fuentes: [`AuthController.php`](../api/app/Http/Controllers/AuthController.php), [`useAuthStore.ts`](../frontend/src/store/useAuthStore.ts), [`axios.config.ts`](../frontend/src/api/axios.config.ts), [`Rol.php`](../api/app/Support/Rol.php).

```mermaid
sequenceDiagram
    actor U as Usuario
    participant UI as Interfaz
    participant API as API Laravel
    participant DB as Base de datos
    U->>UI: Usuario y contraseña
    UI->>API: POST /auth/login
    API->>DB: Buscar usuario y roles activos
    DB-->>API: Usuario y roles
    alt Credenciales válidas y usuario activo
        API-->>UI: JWT, usuario y roles
        UI->>UI: Guardar sesión; seleccionar rol
        UI-->>U: Dashboard
    else Error o cuenta inactiva
        API-->>UI: 401, 403 o 422
        UI-->>U: Mostrar error
    end
```

## 4. Flujo principal: entrada, atención y salida

```mermaid
flowchart TD
    A[Recepción abre caja si se cobrará] --> B[Nueva entrada]
    B --> C[Identificar cliente, personas y llaves]
    C --> D{¿Pago anticipado?}
    D -- Sí --> E[Registrar pago y boleta con caja abierta]
    D -- No --> F[Crear cuenta activa]
    E --> F
    F --> G[Cocina o recepción agrega consumos y servicios]
    G --> H[Recepción registra devoluciones o pérdidas]
    H --> I{¿Quedan activos pendientes?}
    I -- Sí --> H
    I -- No --> J[Recepción cobra saldo]
    J --> K[Boleta y finalización]
    K --> L[Consultar o imprimir comprobante]
    L --> M[Contar y cerrar caja]
```

### Caso de uso 1: registrar una entrada

**Actor de interfaz:** administrador, recepcionista o gerente. Pantalla `/ingresos/nuevo`.

1. La pantalla consulta tarifas y productos. Permite buscar al cliente por datos o DNI, consultar el servicio externo de DNI y registrar un cliente; también puede recibir una reserva por parámetro.
2. El usuario selecciona cantidades por tarifa, llaves y, si corresponde, consumos y pago anticipado. `POST /ingresos` resuelve el cliente por ID, DNI o nombre y puede crearlo con los datos manuales.
3. Si el cliente identificado ya tiene un ingreso `ACTIVO`, el controlador rechaza una segunda cuenta activa. Calcula el subtotal desde las tarifas y registra ingreso y consumos.
4. Con pago anticipado busca una caja abierta: primero intenta la del `usuario_id` enviado y, si no existe, usa una abierta disponible. Sin caja rechaza el proceso. Se registran importes y la boleta asociada según el camino de pago. El dinero previo se considera en el cobro posterior.
5. La interfaz vuelve a `/ingresos` tras el éxito.

El formulario es restringido por rol en React; `POST /ingresos` no tiene `RequiereRol` en la declaración de ruta. No deducir la autorización del endpoint del permiso del menú. Fuentes: [`NewIngresoPage.tsx`](../frontend/src/pages/ingresos/NewIngresoPage.tsx), [`IngresosController.php`](../api/app/Http/Controllers/IngresosController.php).

### Caso de uso 2: consultar cuenta y agregar consumos

**Actores:** cocina, recepción y administración. En `/ingresos` se listan cuentas activas; desde cada cuenta se puede abrir detalle o agregar consumos. La interfaz oculta a cocina opciones de dinero, cliente y devolución; el botón de anulación se muestra para administrador.

- `POST /consumos` registra un producto para un ingreso o reserva; valida datos y producto, actualiza importes y, según tipo/configuración, stock o servicio. Los tipos incluyen venta, alquiler y servicio.
- Los servicios pueden tener temporizador; las consultas de temporizadores alimentan los paneles y el sondeo. `POST /consumos/iniciar-servicio` inicia un servicio pendiente; `POST /consumos/extender` extiende el tiempo.
- Las escrituras de consumo, inicio, extensión y eliminación exigen en la API uno de los roles `ADMINISTRADOR`, `RECEPCIONISTA`, `COCINA`. Un usuario sin rol de administración o recepción solo puede eliminar un consumo reciente durante los **10 minutos** posteriores. No se comprueba autoría: cocina puede deshacer un consumo reciente registrado por otra persona.
- `POST /consumos/devolver` admite `DEVUELTO` o `PERDIDO` y exige administrador o recepcionista. La devolución de llaves también exige esos roles y no puede superar las entregadas.
- `POST /ingresos/agregar-personas` añade personas; la edición del cliente y la devolución de llaves tienen middleware de administración o recepción. La anulación de ingreso exige administrador en la API y revierte o modifica registros asociados.

Fuentes: [`ActiveAccountsPage.tsx`](../frontend/src/pages/ActiveAccountsPage.tsx), [`DetalleIngresoModal.tsx`](../frontend/src/components/ingresos/DetalleIngresoModal.tsx), [`ConsumosController.php`](../api/app/Http/Controllers/ConsumosController.php), [`IngresosController.php`](../api/app/Http/Controllers/IngresosController.php).

### Caso de uso 3: cobrar y emitir comprobante

**Actores de API:** administrador o recepcionista. **Precondición normal de interfaz:** cuenta activa, caja abierta y llaves/alquileres resueltos.

1. En la cuenta se abre el modal de cobro, que consulta cuenta, consumos, productos, tarifas y disponibilidad de facturación.
2. El operador revisa importes, registra devoluciones o pérdidas y determina efectivo, Yape, descuentos y cargos aplicables. El formulario bloquea el botón mientras haya pendientes y envía `permitir_pendientes: false` y `devolver_todo: false`.
3. `POST /checkout` exige administrador o recepcionista. El servidor bloquea la fila del ingreso y rechaza un ingreso ya `FINALIZADO` o `CERRADO`. Comprueba pendientes, importes, caja y medios de pago. Plin, transferencia y tarjeta están deshabilitados; se admite efectivo, Yape o combinación.
4. Calcula acceso + consumos + servicios + cargos − descuento y resta lo pagado previamente. Un descuento mayor que los cargos y los valores manuales negativos se rechazan.
5. Registra el pago y, según el caso, la boleta, actualiza el ingreso y termina servicios. Si corresponde, completa la reserva. La boleta local se registra según las condiciones del cobro. `emitir_boleta: false` omite la emisión electrónica; si está habilitada y solicitada, se intenta fuera de la transacción del cobro.
6. Se consulta o imprime el comprobante. La impresión usa `/boleta/:id`; el detalle de la API requiere sesión.

**Distinción:** la API conserva las opciones `permitir_pendientes` y `devolver_todo`; por tanto, la regla de la interfaz normal no equivale a afirmar que el endpoint nunca acepte pendientes. Cuando se permiten pendientes, el estado puede quedar en `PENDIENTE_DEVOLUCION`; sin ellos pasa a `FINALIZADO`. Fuentes: [`CheckoutModal.tsx`](../frontend/src/components/cuentas/CheckoutModal.tsx), [`BoletasController.php`](../api/app/Http/Controllers/BoletasController.php), [`08-facturacion-electronica.md`](08-facturacion-electronica.md).

```mermaid
sequenceDiagram
    actor R as Recepción
    participant UI as Cuentas y cobro
    participant API as API
    participant DB as Base de datos
    participant SUNAT as Servicio de facturación
    R->>UI: Abrir cuenta y revisar saldo
    UI->>API: GET ingreso, consumos y tarifas
    API->>DB: Consultar datos
    DB-->>UI: Cuenta y consumos
    R->>UI: Resolver llaves y alquileres; ingresar pago
    UI->>API: POST /checkout con JWT
    API->>DB: Validar rol y bloquear ingreso
    alt Pendientes o datos inválidos
        API-->>UI: Error; no completar cobro
    else Datos válidos y caja abierta
        API->>DB: Guardar pago, boleta y estado
        DB-->>API: Confirmar transacción
        opt Facturación habilitada y comprobante solicitado
            API->>SUNAT: Intentar emisión electrónica
            SUNAT-->>API: Resultado o fallo
        end
        API-->>UI: Resultado del cobro
        UI-->>R: Mostrar comprobante o resultado
    end
```

## 5. Caja

**Actor de interfaz:** administración, recepción o gerente. Las operaciones sensibles de sesión y movimientos exigen identidad autenticada en el controlador; eso no significa que todas las rutas de caja tengan middleware de rol.

1. `/caja` consulta la sesión y los movimientos. El operador abre caja con monto inicial no negativo. El controlador busca una sesión abierta global: si ya existe, rechaza otra. La identidad de apertura sale del token.
2. Con caja abierta se registran movimientos manuales de tipo `INGRESO` o `EGRESO` mediante `POST /caja/movimiento`; el controlador requiere usuario autenticado y sesión abierta.
3. Para cerrar se registra el efectivo contado mediante `POST /caja/contar`, antes de revelar el esperado. El esperado es fondo inicial + efectivo de boletas + ingresos manuales − egresos; Yape no es efectivo físico.
4. El conteo queda ligado a una fotografía del libro; si cambian los movimientos antes del cierre, se debe contar nuevamente. `POST /caja/cerrar` utiliza el conteo guardado y congela el desglose. `POST /caja/reabrir-conteo` exige administrador y no tiene pantalla dedicada según la documentación existente.
5. La pantalla permite consultar historial y detalle de sesiones.

Fuentes: [`CajaPage.tsx`](../frontend/src/pages/CajaPage.tsx), [`SesionCajaController.php`](../api/app/Http/Controllers/SesionCajaController.php), [`CajaController.php`](../api/app/Http/Controllers/CajaController.php). La afirmación antigua de que apertura y cierre siempre usan usuario 1 en [`03-flujo-del-dinero.md`](03-flujo-del-dinero.md) no coincide con el controlador actual.

```mermaid
sequenceDiagram
    actor R as Operador
    participant UI as Pantalla de caja
    participant API as API de caja
    participant DB as Base de datos
    R->>UI: Abrir con fondo inicial
    UI->>API: POST /caja/abrir
    API->>DB: Identificar usuario y comprobar caja abierta
    DB-->>UI: Sesión abierta o error
    R->>UI: Registrar ingresos y egresos
    UI->>API: POST /caja/movimiento
    R->>UI: Contar efectivo físico
    UI->>API: POST /caja/contar
    API->>DB: Guardar conteo y fotografía del libro
    API-->>UI: Esperado y diferencia
    R->>UI: Confirmar cierre
    UI->>API: POST /caja/cerrar
    API->>DB: Verificar fotografía y congelar arqueo
    API-->>UI: Caja cerrada o conteo obsoleto
```

## 6. Ventas, comprobantes y ajustes

`/ingresos/historial` consulta movimientos por fecha y comprobantes electrónicos; permite ver detalles. Administrador puede anular ingresos desde esta pantalla y desde caja o cuentas activas. Las acciones de ajuste de boleta incluyen anular, cambiar método o monto y editar ítems. En los endpoints de ajuste, el parámetro `id` se interpreta como **ID del ingreso**, no necesariamente ID de la boleta.

Para boletas asociadas a caja cerrada, el controlador exige usuario autenticado con rol administrador; con caja no cerrada, esa función específica no impone dicha restricción adicional. No debe confundirse con una protección general de todas las rutas de ajuste. Las solicitudes permiten crear, aprobar o rechazar un pedido y marcarlo visto; una edición puede llevar una solicitud `APROBADA` a `COMPLETADA`. El código tiene dos familias de URL que apuntan al mismo controlador. La interfaz muestra opciones según rol, pero los controladores de solicitudes no aplican una comprobación uniforme de rol a todas sus operaciones.

Fuentes: [`HistorialVentasPage.tsx`](../frontend/src/pages/HistorialVentasPage.tsx), [`AjusteAdminModal.tsx`](../frontend/src/components/reportes/AjusteAdminModal.tsx), [`SolicitudAjusteController.php`](../api/app/Http/Controllers/SolicitudAjusteController.php), [`BoletasController.php`](../api/app/Http/Controllers/BoletasController.php).

## 7. Productos y pérdidas

- En `/productos`, los roles con acceso consultan productos y categorías, buscan y filtran. Cocina tiene filtros de ubicación específicos en la pantalla. El código incluye alta, edición, eliminación y ajuste de stock; hay que distinguir los controles visibles de cada ruta de API, pues las rutas de producto no declaran `RequiereRol`.
- El ajuste de stock registra historial y bloquea la fila durante el ajuste. La creación o eliminación de consumos y la edición de ítems utilizan reglas de inventario diferentes; no se debe suponer que todos los caminos reponen o descuentan igual.
- En `/perdidas`, roles de operación consultan y registran mermas. El controlador exige datos y un producto con control de stock, y actualiza el registro y stock dentro de una transacción.

Fuentes: [`ProductosPage.tsx`](../frontend/src/pages/ProductosPage.tsx), [`ProductoController.php`](../api/app/Http/Controllers/ProductoController.php), [`PerdidaController.php`](../api/app/Http/Controllers/PerdidaController.php).

## 8. Reservas: flujo existente sin menú

La ruta `/reservas` permanece registrada para administración, recepción y gerente, aunque el menú no la muestra. Se puede consultar calendario y detalle, crear o editar una reserva, añadir consumos, eliminarla y generar un ingreso vinculado. La creación valida cliente o nombre temporal y disponibilidad del recurso; el conflicto depende de la capacidad y el solapamiento horario. Una reserva puede pasar al flujo de ingreso, y el checkout puede completarla. Las rutas de reserva no declaran middleware de rol en el router API.

Fuentes: [`ReservasPage.tsx`](../frontend/src/pages/ReservasPage.tsx), [`NuevaReservaModal.tsx`](../frontend/src/components/reservas/NuevaReservaModal.tsx), [`DetalleReservaModal.tsx`](../frontend/src/components/reservas/DetalleReservaModal.tsx), [`ReservaController.php`](../api/app/Http/Controllers/ReservaController.php).

## 9. Reportes y administración

- **Dashboard:** consulta métricas y muestra información o solicitudes según rol en la interfaz. Las solicitudes resueltas se consultan para el usuario que aparece en el cliente.
- **Reportes:** consultas de ventas diarias, productos, movimientos, medios de pago y reporte gerencial, con filtros de fecha. Las rutas de lectura correspondientes no declaran middleware de rol.
- **Personal:** administrador consulta roles y usuarios; puede crear, editar, activar/desactivar y solicitar borrado. El borrado se impide cuando existe historial vinculado o se intenta borrar al propio usuario; en esos casos corresponde desactivar. Las rutas `/admin/users` exigen administrador.
- **Configuración:** administrador gestiona tarifas y configuración. Escribir tarifas puede modificar columnas de la tabla de ingresos; no es solo cambiar un precio. Las rutas de escritura exigen administrador.
- **Facturación electrónica:** administrador consulta configuración y diagnóstico, prueba credenciales y guarda configuración. El reintento de emisión SUNAT también exige administrador; los endpoints de estado, listado y PDF exigen sesión desde el controlador.

Fuentes: [`DashboardPage.tsx`](../frontend/src/pages/DashboardPage.tsx), [`ReportesPage.tsx`](../frontend/src/pages/ReportesPage.tsx), [`UserController.php`](../api/app/Http/Controllers/UserController.php), [`ConfiguracionPage.tsx`](../frontend/src/pages/admin/ConfiguracionPage.tsx), [`FacturacionConfigController.php`](../api/app/Http/Controllers/FacturacionConfigController.php).

## 10. Matriz de acciones del servidor

Esta matriz resume controles expresos; una celda «sin middleware de rol» no garantiza que una acción funcione sin otras validaciones del controlador o configuración.

| Acción o familia | Control comprobado en código |
|---|---|
| Login | Credenciales y usuario activo. |
| Administración de usuarios, configuración y tarifas; configuración de facturación; setup; anular ingreso; reintentar SUNAT | `RequiereRol:ADMINISTRADOR`. |
| Checkout, devolver llaves, actualizar cliente, devolver alquiler | `RequiereRol:ADMINISTRADOR,RECEPCIONISTA`. |
| Agregar/iniciar/extender/eliminar consumo | `RequiereRol:ADMINISTRADOR,RECEPCIONISTA,COCINA`; eliminación antigua restringida adicionalmente. |
| Apertura, conteo, cierre y movimiento de caja | Identidad autenticada en controladores; reabrir conteo además exige administrador. |
| Detalle de boleta y consulta/estado/PDF SUNAT | Autenticación comprobada en controlador. |
| Ajustar boleta vinculada a caja cerrada | Controlador exige administrador para ese estado. |
| Consultas y varias escrituras de ingreso, productos, reservas, reportes y solicitudes | No hay un `RequiereRol` general en sus declaraciones; algunas funciones tienen validaciones o identidad propias. |

[`Actor::id`](../api/app/Support/Actor.php) puede usar la identidad enviada o un valor de respaldo según la configuración `legacy.auth.enforce`; `Actor::autenticado` exige token. Por ello la atribución debe comprobarse por operación y entorno.

## 11. Límites y comprobaciones pendientes

- **Ejecución:** no se pudo acceder a la API local ni al frontend por la restricción de conexión del entorno. No se verificaron en navegador accesos con cuentas reales, datos actuales, configuraciones de facturación ni resultados reales de las transacciones.
- **Permisos efectivos:** la tabla documenta código, no un inventario actual de usuarios y roles en la base. El alcance del JWT y algunas rutas sin middleware hacen indispensable distinguir interfaz y servidor.
- **Datos y estados:** nombres de tarifas, medios, recurso y reservas dependen de configuración y datos. Las ramas que dependen de estados concretos requieren datos adecuados para probarse.
- **Documentación anterior:** usarla como referencia histórica y contrastarla con código. Por ejemplo, las notas antiguas sobre usuario 1 en caja y sobre métodos de pago discrepan de controles posteriores.
- **Cambios no realizados:** esta revisión documenta el sistema; no modifica reglas de negocio, permisos ni datos.
