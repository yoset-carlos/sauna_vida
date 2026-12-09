<?php

declare(strict_types=1);

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BoletasController;
use App\Http\Controllers\CajaController;
use App\Http\Controllers\CatalogoController;
use App\Http\Controllers\ClientesController;
use App\Http\Controllers\ConsumosController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\FacturacionConfigController;
use App\Http\Controllers\IngresosController;
use App\Http\Controllers\PerdidaController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\ReporteController;
use App\Http\Controllers\ReservaController;
use App\Http\Controllers\SesionCajaController;
use App\Http\Controllers\SetupController;
use App\Http\Controllers\SolicitudAjusteController;
use App\Http\Controllers\UserController;
use App\Http\Middleware\RequiereRol;
use App\Support\Legacy;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Rutas de la API
|--------------------------------------------------------------------------
|
| Los 90 endpoints del router legacy viven aquí desde la fase A11. El puente que
| delegaba lo no migrado se retiró en la fase 12, así que esta lista ya no es
| «lo migrado hasta ahora»: es la API entera.
|
| Los encabezados por fase se conservan porque explican POR QUÉ cada endpoint es
| como es —qué rareza del legacy había que preservar y a costa de qué—, y eso
| sigue siendo la información más útil que hay aquí.
|
*/

/*
 * Fase A2 — primer endpoint nativo.
 *
 * `Route::any` porque el legacy resuelve /health antes de mirar el método
 * (index.php:53), así que responde igual con GET, POST o cualquier otro verbo.
 *
 * El payload es el del legacy tal cual: `timestamp` es un entero Unix de `time()`,
 * no una fecha ISO. El harness lo enmascara por volátil, pero el tipo importa.
 */
Route::any('/health', static fn () => Legacy::success([
    'status'    => 'ok',
    'timestamp' => time(),
]));

/*
 * Fase A3 — catálogos y reportes. Solo lectura: SELECT puro, sin escrituras ni
 * transacciones. Es el dominio de menor riesgo y donde se estrena la fachada Db.
 *
 * Solo se declara el verbo que el legacy atiende. Un verbo distinto sobre estas
 * mismas URIs devuelve 404 —no 405—, porque el router legacy exigía coincidencia
 * de URI y método. Lo garantiza el manejador de excepciones, no estas líneas.
 */
Route::get('/categorias', [CatalogoController::class, 'categorias']);
Route::get('/recursos', [CatalogoController::class, 'recursos']);
/*
 * Los datos del emisor que van impresos en el ticket. Ruta nueva: el RUC estaba
 * escrito a mano en `TicketBoleta.tsx` y ahora sale de `configuracion`, que es
 * la única fuente. Sin rol —lo necesita quien imprime—, a diferencia de
 * `/admin/config`, que devuelve la tabla entera.
 */
Route::get('/empresa', [CatalogoController::class, 'empresa']);
Route::get('/recursos/disponibilidad', [CatalogoController::class, 'disponibilidad']);
// Solo las consultan las pantallas de administración, así que van protegidas
// igual que sus hermanas de escritura (ver el bloque de la fase A5).
Route::middleware(RequiereRol::class . ':ADMINISTRADOR')->group(function (): void {
    Route::get('/admin/roles', [CatalogoController::class, 'roles']);
    Route::get('/admin/config', [CatalogoController::class, 'configuracion']);
});

Route::get('/reportes/ventas-diarias', [ReporteController::class, 'ventasDiarias']);
Route::get('/reportes/productos-vendidos', [ReporteController::class, 'productosVendidos']);
Route::get('/reportes/detalle-movimientos', [ReporteController::class, 'detalleMovimientos']);
Route::get('/reportes/metodos-pago', [ReporteController::class, 'metodosPago']);
Route::get('/reportes/gerencial', [ReporteController::class, 'gerencial']);

/*
 * Fase A4 — dashboard y clientes.
 *
 * Aquí vivía también el fichaje de personal (`/asistencia/*`), RETIRADO por
 * decisión del responsable: nunca llegó a usarse —0 empleados con PIN, 0
 * marcaciones— y su mecanismo de identificación era inseguro. Ver
 * `docs/06-deuda-y-pendientes.md`.
 *
 * `clientes` (UPSERT) es la primera escritura con transacción del proyecto: es
 * donde el patrón `throw ApiException` dentro de `DB::transaction()` empieza a
 * importar de verdad.
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA,COCINA')->group(function (): void {
    Route::get('/dashboard/metrics', [DashboardController::class, 'metrics']);
    Route::get('/dashboard/ventas', [DashboardController::class, 'ventas']);
    Route::get('/dashboard/graficos', [DashboardController::class, 'graficos']);
});

Route::get('/clientes/search', [ClientesController::class, 'search']);
Route::get('/clientes/buscar-dni', [ClientesController::class, 'findByDni']);
Route::get('/clientes/consultar-dni', [ClientesController::class, 'consultarDni']);
Route::post('/clientes', [ClientesController::class, 'store']);

/*
 * Fase A5 — inventario, pérdidas, usuarios y configuración.
 *
 * Primer bloque que toca STOCK, donde conviven cuatro reglas incompatibles
 * (landmine D-4) y solo `ajuste-stock` bloquea la fila. También trae la segunda
 * consulta que viola ONLY_FULL_GROUP_BY y la creación de usuarios con bcrypt.
 */
Route::get('/productos', [ProductoController::class, 'index']);
Route::get('/productos/ingreso', [ProductoController::class, 'paraIngreso'])->middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA');
Route::get('/productos/alertas', [ProductoController::class, 'alertas'])->middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA');
Route::post('/productos', [ProductoController::class, 'store']);
Route::post('/productos/update', [ProductoController::class, 'update']);
Route::post('/productos/ajuste-stock', [ProductoController::class, 'ajustarStock']);
// El legacy acepta los dos verbos en la misma URI.
Route::match(['post', 'delete'], '/productos/delete', [ProductoController::class, 'delete']);

Route::get('/perdidas', [PerdidaController::class, 'index']);
Route::post('/perdidas', [PerdidaController::class, 'store']);

/*
 * DIVERGENCIA DELIBERADA: la administración exige rol de ADMINISTRADOR.
 *
 * El legacy no comprobaba nada, así que un COCINA podía llamar a
 * `POST /admin/users` y **crearse una cuenta de administrador**. El menú lateral
 * le ocultaba el enlace, pero ocultar un enlace no protege un endpoint.
 *
 * Se agrupan aquí las cinco de usuarios y la escritura de configuración. El
 * `GET /admin/config` y `/admin/roles` se declaran arriba, en el bloque de
 * catálogos, y también quedan cubiertos (ver más abajo).
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR')->group(function (): void {
    Route::get('/admin/users', [UserController::class, 'index']);
    Route::post('/admin/users', [UserController::class, 'store']);
    Route::post('/admin/users/update', [UserController::class, 'update']);
    Route::post('/admin/users/toggle', [UserController::class, 'toggleActivo']);
    // Endpoint nuevo: el legacy no tiene borrado de personal. Acepta DELETE
    // además de POST, igual que `/productos/delete`.
    Route::match(['post', 'delete'], '/admin/users/delete', [UserController::class, 'destroy']);

    Route::post('/admin/config', [CatalogoController::class, 'actualizarConfiguracion']);
});

/*
 * Fase A6 — reservas.
 *
 * Dominio pequeño (7 endpoints) pero con la lógica más sutil hasta ahora: la
 * detección de solapamiento es por CAPACIDAD, no booleana. Las precondiciones
 * `reservas_sembradas` del harness existen para que esa rama se ejecute de
 * verdad; sin ellas la tabla está vacía y el conflicto nunca se dispara.
 */
Route::get('/reservas', [ReservaController::class, 'index']);
Route::post('/reservas', [ReservaController::class, 'store']);
Route::post('/reservas/update', [ReservaController::class, 'update']);
Route::get('/reservas/calendario', [ReservaController::class, 'getCalendario']);
Route::get('/reservas/detalle', [ReservaController::class, 'getDetalle']);
// El legacy acepta los dos verbos en la misma URI, igual que en productos.
Route::match(['post', 'delete'], '/reservas/delete', [ReservaController::class, 'delete']);

/*
 * Fase A7 — consumos y temporizadores.
 *
 * Aquí viven las cuatro reglas de stock incompatibles (D-4) y el único cálculo
 * del sistema que mezcla el reloj de PHP con el de MySQL. Los `/timers/*` los
 * consulta el frontend en bucle, así que son los endpoints más llamados de todo
 * el sistema: por eso `bootstrap/app.php` no registra `throttleApi()`.
 */
/*
 * ── Quién puede qué, según la matriz de la ficha 02 del rediseño ────────────
 *
 * Las LECTURAS se dejan abiertas a propósito. Cocina las necesita todas, así
 * que un `RequiereRol` no filtraría a nadie, y `Rol::tiene()` consulta la base
 * en cada llamada: `/timers/activos` y `/ingresos/timers` los pide el frontend
 * en bucle —son los endpoints más llamados del sistema— y añadirles una
 * consulta por sondeo sería pagar rendimiento por cero seguridad.
 *
 * Las ESCRITURAS sí se cierran, y en dos niveles.
 */

Route::get('/consumos', [ConsumosController::class, 'listByIngreso']);
Route::get('/consumos/reserva', [ConsumosController::class, 'listByReserva']);
Route::get('/consumos/timer', [ConsumosController::class, 'getTimer']);
Route::get('/ingresos/timers', [ConsumosController::class, 'listTimersByIngreso']);
Route::get('/timers/activos', [ConsumosController::class, 'getAllActiveTimers']);
Route::get('/timers/operativos', [ConsumosController::class, 'getOperationalTimers'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA,COCINA');

/*
 * Nivel 1 — operación de consumos: Cocina incluida.
 *
 * Agregar consumos, iniciar y extender temporizadores es el trabajo diario de
 * Cocina. El rol no filtra a nadie que opere, pero el middleware sí exige
 * token, que es lo que impide que un cliente sin sesión escriba en una cuenta.
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA,COCINA')->group(function (): void {
    Route::post('/consumos', [ConsumosController::class, 'store']);
    Route::post('/consumos/extender', [ConsumosController::class, 'extender']);
    Route::post('/consumos/iniciar-servicio', [ConsumosController::class, 'iniciarServicio']);

    /*
     * Borrar tiene además una regla DENTRO del controlador.
     *
     * El rol no basta porque el «deshacer» del panel de Cocina y el botón de
     * borrar del detalle llaman al MISMO endpoint. La distinción —Cocina
     * deshace lo recién agregado, Recepción corrige lo antiguo— se resuelve en
     * `destroy()` con la antigüedad del consumo. Ver allí el porqué.
     */
    Route::post('/consumos/delete', [ConsumosController::class, 'destroy']);
    // Solo DELETE y solo numérico, como el `preg_match('#^/consumos/(\d+)$#')` del
    // router legacy. `/consumos/delete` no puede colarse por aquí.
    Route::delete('/consumos/{id}', [ConsumosController::class, 'destroy'])->whereNumber('id');
});

/*
 * Nivel 2 — dinero y devoluciones: Cocina fuera.
 *
 * Devolver un alquiler o marcarlo PERDIDO decide si al cliente se le cobra una
 * penalidad, y devolver llaves es la condición para poder cerrar la cuenta.
 * La ficha 02 lo deja a Recepción y Administrador.
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA')->group(function (): void {
    Route::post('/consumos/devolver', [ConsumosController::class, 'devolver']);
});

/*
 * Fase A8 — tarifas e ingresos.
 *
 * Las tres rutas de escritura de `/tarifas` alteran la ESTRUCTURA de la tabla
 * `ingresos` en caliente: añaden columnas y reescriben la expresión GENERATED
 * de `total_personas`. Los casos del manifiesto que las cubren declaran
 * `esquema`, para que el harness compare `SHOW CREATE TABLE` además de los datos.
 *
 * Ojo con el orden: `/ingresos/timers` (fase A7) ya está declarada arriba y
 * `/ingresos/activos` y `/ingresos/check-status` son URIs distintas, así que no
 * hay solapamiento con `POST /ingresos`.
 */
/*
 * `GET /tarifas` queda ABIERTO: lo llaman el cobro, el alta de personas y el
 * ajuste de boletas para calcular precios. Restringirlo rompería la caja.
 */
Route::get('/tarifas', [IngresosController::class, 'getTarifas']);

/*
 * DIVERGENCIA DELIBERADA: escribir tarifas exige ADMINISTRADOR.
 *
 * Estas tres son, con diferencia, las rutas más peligrosas del sistema: alteran
 * la ESTRUCTURA de `ingresos` en caliente —añaden columnas y reescriben la
 * expresión GENERATED de `total_personas`— y el legacy las dejaba abiertas a
 * cualquiera.
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR')->group(function (): void {
    Route::post('/tarifas', [IngresosController::class, 'storeTarifa']);
    Route::post('/tarifas/update', [IngresosController::class, 'updateTarifa']);
    Route::post('/tarifas/delete', [IngresosController::class, 'deleteTarifa']);
});

Route::get('/ingresos/activos', [IngresosController::class, 'getActivos']);
Route::get('/ingresos/identificar', [IngresosController::class, 'identificar'])->middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA');
Route::get('/ingresos/check-status', [IngresosController::class, 'checkStatus']);
Route::post('/ingresos', [IngresosController::class, 'store']);
Route::post('/ingresos/agregar-personas', [IngresosController::class, 'addPersonas']);
Route::post('/ingresos/actualizar-cliente', [IngresosController::class, 'actualizarCliente'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA');
// Devolver llaves es la condición para poder cerrar la cuenta y decide si hay
// penalidad: Recepción y Administrador, como la devolución de alquileres.
Route::post('/ingresos/devolver-llaves', [IngresosController::class, 'devolverLlaves'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA');

/*
 * DIVERGENCIA DELIBERADA: anular un ingreso exige rol de ADMINISTRADOR.
 *
 * El legacy dejaba `POST /ingresos/anular` abierto a cualquiera —sin rol y sin
 * sesión siquiera—, y no es un endpoint menor: `anular()` marca la boleta como
 * anulada, repone el stock de los consumos, finaliza los temporizadores, cancela
 * la reserva asociada y **descuadra el arqueo del turno**, porque el efectivo
 * esperado se calcula sobre las boletas no anuladas. Es la operación con más
 * consecuencias sobre el dinero que se puede lanzar con una sola petición.
 *
 * En el frontend estaba tapado a medias: `CajaPage` e `HistorialVentasPage` ya
 * comprobaban el rol, pero `ActiveAccountsPage` solo escondía el botón a COCINA,
 * así que un RECEPCIONISTA lo veía y le funcionaba. Y esconder un botón no
 * protege un endpoint.
 *
 * Grupo aparte del de tarifas, aunque el rol exigido sea el mismo: allí el
 * motivo es el DDL en caliente sobre `ingresos` y juntarlos dejaría las dos
 * justificaciones ilegibles.
 *
 * Lo fijan tres casos del manifiesto —`ingresos.anular.sin_token`, `.cocina` y
 * `.recepcionista`— más `tests/Feature/AnularIngresoProtegidoTest.php`.
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR')->group(function (): void {
    Route::post('/ingresos/anular', [IngresosController::class, 'anular']);
});

/*
 * Fase A9 — caja.
 *
 * `POST /caja/egreso` NO se declara [D-1]: el frontend lo llama, el router
 * legacy no lo tiene y responde 404. Enrutarlo haría que los egresos empezaran a
 * contar en el arqueo, que es una decisión de negocio. Al no estar aquí, sigue
 * cayendo al puente y recibiendo el mismo 404 de siempre.
 */
Route::get('/caja/movimientos', [CajaController::class, 'getMovimientos']);
Route::post('/caja/movimiento', [CajaController::class, 'registrarMovimiento']);

Route::get('/caja/sesion-actual', [SesionCajaController::class, 'getSesionActual']);
Route::get('/caja/sesiones', [SesionCajaController::class, 'getHistorial']);
Route::get('/caja/sesion-detalle', [SesionCajaController::class, 'getDetalleSesion']);
Route::post('/caja/abrir', [SesionCajaController::class, 'abrir']);
Route::post('/caja/cerrar', [SesionCajaController::class, 'cerrar']);

/*
 * Endpoints NUEVOS, sin equivalente en el legacy. Sostienen el cierre a ciegas:
 * el recuento se graba una sola vez y `cerrar()` usa ese valor, de modo que ver
 * el esperado ya no permite revisar la cifra. `reabrir-conteo` es la válvula de
 * escape para un error genuino de conteo, y exige rol de administrador.
 */
Route::post('/caja/contar', [SesionCajaController::class, 'contar']);
Route::post('/caja/reabrir-conteo', [SesionCajaController::class, 'reabrirConteo']);

/* Fase A10a — checkout y boletas. */

/*
 * Cobrar es de Recepción y Administrador. Cocina no maneja dinero (ficha 02),
 * y hasta ahora podía llamar a `/checkout` sin más que saber la URL.
 *
 * El rol implica token, y el token es además de dónde sale la identidad que se
 * graba en la boleta: ver `processCheckout()`.
 */
Route::post('/checkout', [BoletasController::class, 'processCheckout'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR,RECEPCIONISTA');
Route::get('/boletas/detalle', [BoletasController::class, 'getBoletaDetail']);
Route::get('/boletas/items', [BoletasController::class, 'getAjusteItems']);
Route::post('/boletas/items/update', [BoletasController::class, 'updateAjusteItems']);
Route::post('/boletas/anular', [BoletasController::class, 'anular']);
Route::post('/boletas/cambiar-metodo', [BoletasController::class, 'cambiarMetodo']);
Route::post('/boletas/cambiar-monto', [BoletasController::class, 'cambiarMonto']);

/*
 * Facturación electrónica SUNAT.
 *
 * Las tres rutas van ANTES que cualquier `/boletas/{algo}` para que el router no
 * intente casar «sunat» como un parámetro. Hoy no hay ninguna así, pero el orden
 * es gratis y el fallo sería silencioso.
 *
 * `estado` y `pdf` los usa la pantalla de impresión: piden token pero no rol,
 * porque cualquier empleado que cobra necesita entregar el comprobante.
 * `reintentar` es otra cosa —puede crear un documento ante SUNAT— y va con rol.
 */
Route::get('/facturacion', [BoletasController::class, 'facturacionEstado']);
Route::get('/boletas/sunat', [BoletasController::class, 'sunatEstado']);
Route::get('/boletas/sunat/listado', [BoletasController::class, 'sunatListado']);
Route::get('/boletas/sunat/pdf', [BoletasController::class, 'sunatPdf']);
Route::post('/boletas/sunat/reintentar', [BoletasController::class, 'sunatReintentar'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR');

/*
 * El apartado de facturación de Administración.
 *
 * Las cuatro con rol, y no por costumbre: aquí se escribe el `api_secret` con el
 * que se firman comprobantes fiscales, y se enciende la emisión. `GET
 * /facturacion` —la de arriba, sin rol— es otra cosa: solo dice si el módulo
 * está activo, y la consulta el modal de cobro de cualquier recepcionista.
 *
 * Van DESPUÉS de `/facturacion` a secas y con su propio segmento, así que no se
 * pisan.
 */
Route::middleware(RequiereRol::class . ':ADMINISTRADOR')->group(function (): void {
    Route::get('/facturacion/config', [FacturacionConfigController::class, 'ver']);
    Route::post('/facturacion/config', [FacturacionConfigController::class, 'guardar']);
    Route::post('/facturacion/probar', [FacturacionConfigController::class, 'probar']);
    Route::get('/facturacion/diagnostico', [FacturacionConfigController::class, 'diagnostico']);
});

/*
 * Fase A10b — solicitudes de ajuste.
 *
 * `/solicitudes/*` y `/solicitudes-ajuste*` son ALIAS del mismo controlador, no
 * dos sistemas. Se declaran los dos juegos porque el frontend usa ambos.
 *
 * Ojo con el orden: `/solicitudes-ajuste/mis-resueltas` y `.../marcar-vista` van
 * ANTES que `/solicitudes-ajuste/{id}/aprobar`, para que Laravel no intente
 * casar «mis-resueltas» como un id.
 */
Route::get('/solicitudes', [SolicitudAjusteController::class, 'index'])->middleware(RequiereRol::class . ':ADMINISTRADOR');
Route::get('/dashboard/solicitudes', [SolicitudAjusteController::class, 'pendientesDashboard'])->middleware(RequiereRol::class . ':ADMINISTRADOR');
Route::post('/solicitudes/crear', [SolicitudAjusteController::class, 'store']);
Route::post('/solicitudes/aprobar', [SolicitudAjusteController::class, 'approve'])->middleware(RequiereRol::class . ':ADMINISTRADOR');
Route::post('/solicitudes/rechazar', [SolicitudAjusteController::class, 'reject'])->middleware(RequiereRol::class . ':ADMINISTRADOR');
Route::get('/solicitudes/mis-resueltas', [SolicitudAjusteController::class, 'getMisResueltas'])->middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA,COCINA');
Route::post('/solicitudes/marcar-vista', [SolicitudAjusteController::class, 'marcarVista'])->middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA,COCINA');

Route::get('/solicitudes-ajuste', [SolicitudAjusteController::class, 'index'])->middleware(RequiereRol::class . ':ADMINISTRADOR');
Route::post('/solicitudes-ajuste', [SolicitudAjusteController::class, 'store']);
Route::get('/solicitudes-ajuste/mis-resueltas', [SolicitudAjusteController::class, 'getMisResueltas'])->middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA,COCINA');
Route::post('/solicitudes-ajuste/marcar-vista', [SolicitudAjusteController::class, 'marcarVista'])->middleware(RequiereRol::class . ':ADMINISTRADOR,GERENTE,RECEPCIONISTA,COCINA');
Route::post('/solicitudes-ajuste/{id}/aprobar', [SolicitudAjusteController::class, 'approve'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR')
    ->where('id', '[0-9]+');
Route::post('/solicitudes-ajuste/{id}/rechazar', [SolicitudAjusteController::class, 'reject'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR')
    ->where('id', '[0-9]+');

/* Fase A11 — auth y setup: las últimas rutas que quedaban en el puente. */
Route::post('/auth/login', [AuthController::class, 'login']);

/*
 * [D-16] CERRADO CON ROL DE ADMINISTRADOR — primera divergencia deliberada
 * respecto al legacy en todo el proyecto.
 *
 * En el legacy esto es un GET anónimo que, además del DDL que anuncia, reescribe
 * las duraciones de productos y recursos y **reprograma las reservas
 * PENDIENTES**. Se comprobó en la fase A11: una reserva de 10:00 a 11:00 quedó
 * en 10:00–10:20 tras una petición sin autenticar.
 *
 * Hasta la fase 12 se conservó tal cual, porque la ruta ya estaba viva en el
 * legacy y cerrarla no habría reducido la exposición: bastaba llamar al sistema
 * viejo. Retirado el puente, cerrarla aquí sí sirve.
 *
 * Consecuencia para el harness: A responde 200 a cualquiera y B responde 401.
 * Los dos casos de `setup.*` declaran esa divergencia como desviación aprobada.
 * El comportamiento nuevo se verifica en `tests/Feature/SetupProtegidoTest.php`,
 * que es donde corresponde: el harness mide paridad con el legacy, no lo que
 * hemos decidido cambiar.
 */
Route::get('/setup/fix-schema', [SetupController::class, 'fixSchema'])
    ->middleware(RequiereRol::class . ':ADMINISTRADOR');

/*
|--------------------------------------------------------------------------
| El puente legacy ya no existe (fase 12)
|--------------------------------------------------------------------------
|
| Aquí vivía un catch-all `Route::any('{cualquiera}')` que delegaba en
| `legacy/front.php` todo lo que aún no estuviera migrado. Con los 90 endpoints
| del router legacy portados, se retiró junto con su controlador y el front
| controller.
|
| NO se puso un `Route::fallback()` en su lugar, aunque el plan original lo
| preveía: sería redundante. El 404 lo produce ya el manejador de excepciones de
| `bootstrap/app.php`, que traduce TANTO `NotFoundHttpException` COMO
| `MethodNotAllowedHttpException` al sobre del legacy.
|
| Esa segunda traducción es la que importa y conviene no perder de vista: el
| router legacy era una cadena de if/elseif que exigía coincidencia de URI **y**
| método, así que ante un verbo equivocado respondía 404. Laravel devolvería 405.
| Si alguien quita ese mapeo, `ruta.verbo_equivocado` en el harness lo detecta.
|
| Un `Route::fallback()` además solo cubre GET/HEAD, así que habría dejado dos
| caminos distintos para el mismo resultado según el verbo. Mejor uno solo.
|
*/

// M03-A: autenticación y capacidades verificadas también dentro del servicio.
Route::get('/llaves/config', [\App\Http\Controllers\ControlLlavesController::class, 'config']);
Route::post('/llaves/config', [\App\Http\Controllers\ControlLlavesController::class, 'guardarConfig']);
Route::get('/llaves/catalogo', [\App\Http\Controllers\ControlLlavesController::class, 'catalogo']);
Route::post('/llaves/catalogo', [\App\Http\Controllers\ControlLlavesController::class, 'crear']);
Route::post('/llaves/estado', [\App\Http\Controllers\ControlLlavesController::class, 'estado']);
Route::get('/llaves/historial', [\App\Http\Controllers\ControlLlavesController::class, 'historial']);
Route::get('/llaves/asignaciones', [\App\Http\Controllers\ControlLlavesController::class, 'asignaciones']);
Route::post('/llaves/permisos', [\App\Http\Controllers\ControlLlavesController::class, 'permisos']);
Route::post('/llaves/entregar', [\App\Http\Controllers\ControlLlavesController::class, 'entregar']);
Route::post('/llaves/devolver', [\App\Http\Controllers\ControlLlavesController::class, 'devolver']);
Route::post('/llaves/perdida', [\App\Http\Controllers\ControlLlavesController::class, 'perdida']);

Route::get('/llaves/permisos', [\App\Http\Controllers\ControlLlavesController::class, 'leerPermisos']);
