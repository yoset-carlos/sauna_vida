<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CajaController;
use App\Http\Controllers\Api\CompraController;
use App\Http\Controllers\Api\CorreccionCajaController;
use App\Http\Controllers\Api\MovimientoCajaController;
use App\Http\Controllers\Api\PagoController;
use App\Http\Controllers\Api\ServicioClienteController;
use App\Http\Controllers\Api\ClienteIngresoController;
use App\Http\Controllers\Api\InventarioController;
use App\Http\Controllers\Api\ConsumoController;
use App\Http\Controllers\Api\ServicioController;
use App\Http\Controllers\Api\AlquilerController;
use App\Http\Controllers\Api\VentaController;
use App\Http\Controllers\Api\ReporteController;
use App\Http\Controllers\Api\UserController;

// El freno a la fuerza bruta vive dentro de AuthController::login, que cuenta solo los
// intentos FALLIDOS y por usuario + IP. Un `throttle` de ruta contaría también los
// accesos correctos, y en producción todas las terminales salen por la misma IP.
// El throttle de aquí queda como tope de seguridad, holgado a propósito.
Route::post('/logout', [AuthController::class, 'logout']);
Route::get('/csrf-cookie', [\Laravel\Sanctum\Http\Controllers\CsrfCookieController::class, 'show']);
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:30,1');

Route::middleware(['auth:web', 'sesion.activa'])->group(function () {
    Route::get('/reporte/session', [ReporteController::class, 'sessionReport'])->middleware('can:reportes.ver_operativos');
    Route::get('/user', function (Request $request) {
        return response()->json(['user' => (new \App\Http\Resources\UsuarioResource($request->user()))->resolve($request), 'sesion' => app(\App\Services\SesionSeguraService::class)->metadatos($request->user()->id)]);
    });

    Route::get('/sesion/operacion', [AuthController::class, 'operacion'])->middleware('can:cobros.registrar');
    Route::get('/sesion/conciliacion', [AuthController::class, 'conciliacion'])->middleware('can:usuarios.ver');
    Route::post('/sesion/renovar', [AuthController::class, 'renovar'])->middleware('can:sesiones.cerrar_propia');
    Route::post('/usuarios/{id}/cerrar-sesion', [AuthController::class, 'cerrarRemota'])->middleware('can:sesiones.revocar');

    // Gestión de Caja
    Route::get('/caja/estado', [CajaController::class, 'estado'])->middleware('can:caja.ver_estado');
    Route::get('/reporte/caja/{id}',      [ReporteController::class, 'cajaReport'])->middleware('can:caja.ver_estado');
    Route::get('/caja/resumen',           [CajaController::class, 'resumen'])->middleware('can:caja.ver_resumen');
    Route::post('/caja/abrir', [CajaController::class, 'abrir'])->middleware('can:caja.abrir');
    Route::post('/caja/cerrar', [CajaController::class, 'cerrar'])->middleware('can:caja.cerrar');
    Route::get('/caja/balance', [CajaController::class, 'balance'])->middleware('can:caja.ver_balance');
    Route::get('/caja/historial', [CajaController::class, 'historial'])->middleware('can:caja.ver_historial');
    
    // Movimientos
    Route::get('/movimientos', [MovimientoCajaController::class, 'index'])->middleware('can:caja.ver_movimientos');
    Route::get('/movimientos/detalle-origen', [MovimientoCajaController::class, 'detalleOrigen'])->middleware('can:caja.ver_movimientos');
    Route::post('/movimientos', [MovimientoCajaController::class, 'store'])->middleware('can:caja.ver_estado');
    Route::put('/movimientos/cambio-metodo-pago', [MovimientoCajaController::class, 'cambioMetodoPago'])->middleware('can:cobros.cambiar_metodo');
    Route::put('/movimientos/{id}', [MovimientoCajaController::class, 'update'])->middleware('can:caja.editar_movimiento');
    Route::delete('/movimientos/{id}', [MovimientoCajaController::class, 'destroy'])->middleware('can:caja.anular_movimiento');

    // Correcciones de cobros ya registrados. Sustituyen al "reajuste" que se hacía
    // creando un movimiento suelto por POST /movimientos con items_reajuste.
    Route::get('/correcciones', [CorreccionCajaController::class, 'index'])->middleware('can:correcciones.ver_historial');
    Route::post('/correcciones', [CorreccionCajaController::class, 'store'])->middleware('can:cobros.corregir');

    // Pagos
    Route::post('/pagos', [PagoController::class, 'store'])->middleware('can:cobros.registrar');

    // Gestión de Ingresos y Clientes
    Route::get('/clientes', [\App\Http\Controllers\Api\ClienteController::class, 'index'])->middleware('can:clientes.buscar');
    Route::get('/clientes/{id}', [\App\Http\Controllers\Api\ClienteController::class, 'show'])->middleware('can:clientes.ver_historial');
    Route::put('/clientes/{id}', [\App\Http\Controllers\Api\ClienteController::class, 'update'])->middleware('can:clientes.editar');
    Route::delete('/clientes/{id}', [\App\Http\Controllers\Api\ClienteController::class, 'destroy'])->middleware('can:clientes.desactivar');
    Route::get('/clientes/buscar/{dni}', [ClienteIngresoController::class, 'searchByDni'])->middleware('can:clientes.buscar');
    Route::get('/llaves/disponibles', [ClienteIngresoController::class, 'getLlavesDisponibles'])->middleware('can:llaves.ver_disponibles');
    Route::post('/ingresos', [ClienteIngresoController::class, 'store'])->middleware('can:visitas.registrar');

    // Inventario y Consumos
    Route::get('/inventario', [InventarioController::class, 'index'])->middleware('can:productos.ver');
    Route::get('/inventario/stats', [InventarioController::class, 'getStats'])->middleware('can:inventario.ver_stock');
    Route::post('/inventario', [InventarioController::class, 'store'])->middleware('can:productos.ver');
    Route::post('/inventario/{id}/stock', [InventarioController::class, 'updateStock'])->middleware('can:inventario.ajustar_stock');
    Route::get('/inventario/{id}/impacto', [InventarioController::class, 'impactoConversion'])->middleware('can:productos.convertir');
    Route::post('/inventario/{id}/convertir', [InventarioController::class, 'convertir'])->middleware('can:productos.convertir');
    Route::put('/inventario/{id}', [InventarioController::class, 'update'])->middleware('can:productos.ver');
    Route::delete('/inventario/{id}', [InventarioController::class, 'destroy'])->middleware('can:productos.ver');
    Route::get('/inventario/historial/{id?}', [InventarioController::class, 'getHistorial'])->middleware('can:inventario.ver_kardex');
    Route::get('/inventario/kardex/{id?}', [InventarioController::class, 'getKardex'])->middleware('can:inventario.ver_kardex');
    Route::get('/visitas/{visitaId}/consumos', [ConsumoController::class, 'index'])->middleware('can:consumos.ver');
    Route::get('/consumos/pendientes', [ConsumoController::class, 'pendientes'])->middleware('can:consumos.ver');
    Route::post('/consumos', [ConsumoController::class, 'store'])->middleware('can:consumos.agregar');
    Route::post('/consumos/multa', [ConsumoController::class, 'registrarMulta'])->middleware('can:multas.modificar');
    Route::patch('/consumos/{id}/entregar', [ConsumoController::class, 'entregar'])->middleware('can:consumos.entregar');
    Route::post('/consumos/{id}/iniciar', [ConsumoController::class, 'iniciarTimer'])->middleware('can:consumos.iniciar_timer');
    Route::delete('/consumos/{id}', [ConsumoController::class, 'destroy'])->middleware('can:consumos.retirar_pendiente');

    // Reportes
    Route::get('/reportes/sesion', [\App\Http\Controllers\Api\ReporteController::class, 'sessionReport'])->middleware('can:reportes.ver_operativos');


    // Dashboard Stats
    Route::get('/dashboard/stats', [\App\Http\Controllers\Api\DashboardController::class, 'stats'])->middleware('can:reportes.ver_operativos');
    Route::get('/reporte/rango', [ReporteController::class, 'rangeReport'])->middleware('can:reportes.ver_historicos');
    Route::get('/reporte/inventario', [ReporteController::class, 'inventoryReport'])->middleware('can:inventario.ver_stock');

    /*
     * Compras y ganancias: lo que costó la mercadería y cuánto gana el negocio.
     *
     * Único bloque del proyecto con control de rol en el servidor. En el resto de la API
     * la comprobación vive solo en React, así que ocultar la pestaña no impide llamar al
     * endpoint; para estos datos eso no alcanza.
     */
    Route::middleware('rol:Administrador')->group(function () {
        Route::get('/compras', [CompraController::class, 'index'])->middleware('can:compras.ver');
        Route::post('/compras', [CompraController::class, 'store'])->middleware('can:compras.registrar');
        Route::get('/compras/{id}', [CompraController::class, 'show'])->middleware('can:compras.ver');
        Route::delete('/compras/{id}', [CompraController::class, 'destroy'])->middleware('can:compras.anular');

        Route::get('/proveedores', [CompraController::class, 'proveedores'])->middleware('can:proveedores.gestionar');
        Route::post('/proveedores', [CompraController::class, 'guardarProveedor'])->middleware('can:proveedores.gestionar');

        Route::get('/inventario/costos-pendientes', [CompraController::class, 'costosPendientes'])->middleware('can:inventario.ver_costos');
        Route::post('/inventario/costos-pendientes', [CompraController::class, 'guardarCostosPendientes'])->middleware('can:inventario.gestionar_costos');

        Route::get('/reportes/ganancias', [\App\Http\Controllers\Api\GananciaController::class, 'reporte'])->middleware('can:reportes.ver_ganancias');
    });

    // Catálogo de Servicios
    Route::get('/servicios', [ServicioController::class, 'index'])->middleware('can:servicios.ver');
    Route::post('/servicios', [ServicioController::class, 'store'])->middleware('can:servicios.crear');
    Route::put('/servicios/{id}', [ServicioController::class, 'update'])->middleware('can:servicios.ver');
    Route::delete('/servicios/{id}', [ServicioController::class, 'destroy'])->middleware('can:servicios.desactivar');

    // Gestión de Llaves
    Route::get('/llaves', [\App\Http\Controllers\Api\LlaveController::class, 'index'])->middleware('can:llaves.ver_disponibles');
    Route::get('/llaves/buscar-historial/{numero}', [\App\Http\Controllers\Api\LlaveController::class, 'buscarHistorial'])->middleware('can:clientes.ver_historial');
    Route::post('/llaves', [\App\Http\Controllers\Api\LlaveController::class, 'store'])->middleware('can:llaves.crear');
    Route::put('/llaves/{id}', [\App\Http\Controllers\Api\LlaveController::class, 'update'])->middleware('can:llaves.ver_disponibles');
    Route::delete('/llaves/{id}', [\App\Http\Controllers\Api\LlaveController::class, 'destroy'])->middleware('can:llaves.administrar_estado');

    // Visitas / Servicios
    Route::get('/visitas/activas', [ServicioClienteController::class, 'visitasActivas'])->middleware('can:visitas.ver_activas');
    Route::get('/visitas/finalizadas', [ServicioClienteController::class, 'visitasFinalizadas'])->middleware('can:clientes.ver_historial');
    Route::post('/visitas/{id}/finalizar', [ServicioClienteController::class, 'finalizarVisita'])->middleware('can:visitas.finalizar');
    Route::post('/visitas/{id}/llaves', [ServicioClienteController::class, 'gestionarLlaves'])->middleware('can:llaves.asignar');
    Route::post('/visitas/{id}/llaves/{llaveId}/perdida', [ServicioClienteController::class, 'reportarLlavePerdida'])->middleware('can:llaves.reportar_perdida');
    Route::post('/visitas/{id}/personas', [ServicioClienteController::class, 'agregarPersona'])->middleware('can:visitas.registrar');
    Route::post('/visitas/{id}/personas/quitar', [ServicioClienteController::class, 'quitarPersona'])->middleware('can:visitas.cancelar');
    Route::delete('/visitas/{id}', [ServicioClienteController::class, 'destroy'])->middleware('can:visitas.cancelar');

    // Alquileres
    Route::get('/visitas/{visitaId}/alquileres/activos', [AlquilerController::class, 'activos'])->middleware('can:consumos.ver');
    Route::post('/alquileres', [AlquilerController::class, 'store'])->middleware('can:alquileres.registrar');
    Route::post('/alquileres/{id}/retornar', [AlquilerController::class, 'retornar'])->middleware('can:alquileres.devolver');
    Route::post('/alquileres/{id}/perdida', [AlquilerController::class, 'reportarPerdida'])->middleware('can:alquileres.reportar_perdida');

    // Ventas Directas (POS)
    Route::post('/ventas/directa', [VentaController::class, 'ventaDirecta'])->middleware('can:ventas.registrar');

    Route::get('/permisos/catalogo', [\App\Http\Controllers\Api\GestionarPermisosController::class, 'catalogo'])->middleware('can:usuarios.gestionar_permisos');
    Route::get('/users/{id}/permisos', [\App\Http\Controllers\Api\GestionarPermisosController::class, 'consultar'])->middleware('can:usuarios.gestionar_permisos');
    Route::put('/users/{id}/permisos', [\App\Http\Controllers\Api\GestionarPermisosController::class, 'actualizar'])->middleware('can:usuarios.gestionar_permisos');
    Route::get('/users/{id}/permisos/historial', [\App\Http\Controllers\Api\GestionarPermisosController::class, 'historial'])->middleware('can:auditoria.ver_seguridad');

    Route::post('/clientes/{id}/reactivar', [\App\Http\Controllers\Api\ClienteController::class, 'reactivar'])->middleware('can:clientes.reactivar');
    Route::post('/inventario/{id}/reactivar', [InventarioController::class, 'reactivar'])->middleware('can:productos.ver');

    // Gestión de Usuarios (solo Administrador; el control está en UserController)
    Route::get('/users', [UserController::class, 'index'])->middleware('can:usuarios.ver');
    Route::post('/users', [UserController::class, 'store'])->middleware('can:usuarios.crear');
    Route::put('/users/{id}', [UserController::class, 'update'])->middleware('can:usuarios.editar');
    Route::delete('/users/{id}', [UserController::class, 'destroy'])->middleware('can:usuarios.desactivar');
    Route::post('/users/{id}/restaurar', [UserController::class, 'restaurar'])->middleware('can:usuarios.reactivar');
});

/*
 * Aquí vivía GET /fix-caja: una ruta SIN autenticación que ejecutaba un DELETE sobre
 * movimientos_caja y devolvía el arqueo del turno en curso. Estaba fuera del grupo
 * auth:sanctum, así que cualquiera con la URL podía borrar datos financieros de
 * producción desde el navegador.
 *
 * Existía para limpiar los movimientos huérfanos que dejaba el pago inicial al no
 * guardar su `pago_id`. Esa causa está corregida en ClienteIngresoController::store(),
 * y los registros históricos se repararon con la migración
 * 2026_08_16_000001_enlazar_movimientos_de_pago_inicial.
 *
 * El diagnóstico que ofrecía se conserva como comando de consola, fuera del alcance de
 * HTTP: `php artisan caja:diagnosticar`.
 */

