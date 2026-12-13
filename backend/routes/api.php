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
    Route::get('/reporte/session', [ReporteController::class, 'sessionReport']);
    Route::get('/user', function (Request $request) {
        return response()->json(['user' => $request->user()->only(['id', 'name', 'username', 'rol']), 'sesion' => app(\App\Services\SesionSeguraService::class)->metadatos($request->user()->id)]);
    });

    Route::get('/sesion/operacion', [AuthController::class, 'operacion']);
    Route::get('/sesion/conciliacion', [AuthController::class, 'conciliacion']);
    Route::post('/sesion/renovar', [AuthController::class, 'renovar']);
    Route::post('/usuarios/{id}/cerrar-sesion', [AuthController::class, 'cerrarRemota']);

    // Gestión de Caja
    Route::get('/caja/estado', [CajaController::class, 'estado']);
    Route::get('/reporte/caja/{id}',      [ReporteController::class, 'cajaReport']);
    Route::get('/caja/resumen',           [CajaController::class, 'resumen']);
    Route::post('/caja/abrir', [CajaController::class, 'abrir']);
    Route::post('/caja/cerrar', [CajaController::class, 'cerrar']);
    Route::get('/caja/balance', [CajaController::class, 'balance']);
    Route::get('/caja/historial', [CajaController::class, 'historial']);
    
    // Movimientos
    Route::get('/movimientos', [MovimientoCajaController::class, 'index']);
    Route::get('/movimientos/detalle-origen', [MovimientoCajaController::class, 'detalleOrigen']);
    Route::post('/movimientos', [MovimientoCajaController::class, 'store']);
    Route::put('/movimientos/cambio-metodo-pago', [MovimientoCajaController::class, 'cambioMetodoPago']);
    Route::put('/movimientos/{id}', [MovimientoCajaController::class, 'update']);
    Route::delete('/movimientos/{id}', [MovimientoCajaController::class, 'destroy']);

    // Correcciones de cobros ya registrados. Sustituyen al "reajuste" que se hacía
    // creando un movimiento suelto por POST /movimientos con items_reajuste.
    Route::get('/correcciones', [CorreccionCajaController::class, 'index']);
    Route::post('/correcciones', [CorreccionCajaController::class, 'store']);

    // Pagos
    Route::post('/pagos', [PagoController::class, 'store']);

    // Gestión de Ingresos y Clientes
    Route::get('/clientes', [\App\Http\Controllers\Api\ClienteController::class, 'index']);
    Route::get('/clientes/{id}', [\App\Http\Controllers\Api\ClienteController::class, 'show']);
    Route::put('/clientes/{id}', [\App\Http\Controllers\Api\ClienteController::class, 'update']);
    Route::delete('/clientes/{id}', [\App\Http\Controllers\Api\ClienteController::class, 'destroy']);
    Route::get('/clientes/buscar/{dni}', [ClienteIngresoController::class, 'searchByDni']);
    Route::get('/llaves/disponibles', [ClienteIngresoController::class, 'getLlavesDisponibles']);
    Route::post('/ingresos', [ClienteIngresoController::class, 'store']);

    // Inventario y Consumos
    Route::get('/inventario', [InventarioController::class, 'index']);
    Route::get('/inventario/stats', [InventarioController::class, 'getStats']);
    Route::post('/inventario', [InventarioController::class, 'store']);
    Route::post('/inventario/{id}/stock', [InventarioController::class, 'updateStock']);
    Route::get('/inventario/{id}/impacto', [InventarioController::class, 'impactoConversion']);
    Route::post('/inventario/{id}/convertir', [InventarioController::class, 'convertir']);
    Route::put('/inventario/{id}', [InventarioController::class, 'update']);
    Route::delete('/inventario/{id}', [InventarioController::class, 'destroy']);
    Route::get('/inventario/historial/{id?}', [InventarioController::class, 'getHistorial']);
    Route::get('/inventario/kardex/{id?}', [InventarioController::class, 'getKardex']);
    Route::get('/visitas/{visitaId}/consumos', [ConsumoController::class, 'index']);
    Route::get('/consumos/pendientes', [ConsumoController::class, 'pendientes']);
    Route::post('/consumos', [ConsumoController::class, 'store']);
    Route::post('/consumos/multa', [ConsumoController::class, 'registrarMulta']);
    Route::patch('/consumos/{id}/entregar', [ConsumoController::class, 'entregar']);
    Route::post('/consumos/{id}/iniciar', [ConsumoController::class, 'iniciarTimer']);
    Route::delete('/consumos/{id}', [ConsumoController::class, 'destroy']);

    // Reportes
    Route::get('/reportes/sesion', [\App\Http\Controllers\Api\ReporteController::class, 'sessionReport']);


    // Dashboard Stats
    Route::get('/dashboard/stats', [\App\Http\Controllers\Api\DashboardController::class, 'stats']);
    Route::get('/reporte/rango', [ReporteController::class, 'rangeReport']);
    Route::get('/reporte/inventario', [ReporteController::class, 'inventoryReport']);

    /*
     * Compras y ganancias: lo que costó la mercadería y cuánto gana el negocio.
     *
     * Único bloque del proyecto con control de rol en el servidor. En el resto de la API
     * la comprobación vive solo en React, así que ocultar la pestaña no impide llamar al
     * endpoint; para estos datos eso no alcanza.
     */
    Route::middleware('rol:Administrador')->group(function () {
        Route::get('/compras', [CompraController::class, 'index']);
        Route::post('/compras', [CompraController::class, 'store']);
        Route::get('/compras/{id}', [CompraController::class, 'show']);
        Route::delete('/compras/{id}', [CompraController::class, 'destroy']);

        Route::get('/proveedores', [CompraController::class, 'proveedores']);
        Route::post('/proveedores', [CompraController::class, 'guardarProveedor']);

        Route::get('/inventario/costos-pendientes', [CompraController::class, 'costosPendientes']);
        Route::post('/inventario/costos-pendientes', [CompraController::class, 'guardarCostosPendientes']);

        Route::get('/reportes/ganancias', [\App\Http\Controllers\Api\GananciaController::class, 'reporte']);
    });

    // Catálogo de Servicios
    Route::get('/servicios', [ServicioController::class, 'index']);
    Route::post('/servicios', [ServicioController::class, 'store']);
    Route::put('/servicios/{id}', [ServicioController::class, 'update']);
    Route::delete('/servicios/{id}', [ServicioController::class, 'destroy']);

    // Gestión de Llaves
    Route::get('/llaves', [\App\Http\Controllers\Api\LlaveController::class, 'index']);
    Route::get('/llaves/buscar-historial/{numero}', [\App\Http\Controllers\Api\LlaveController::class, 'buscarHistorial']);
    Route::post('/llaves', [\App\Http\Controllers\Api\LlaveController::class, 'store']);
    Route::put('/llaves/{id}', [\App\Http\Controllers\Api\LlaveController::class, 'update']);
    Route::delete('/llaves/{id}', [\App\Http\Controllers\Api\LlaveController::class, 'destroy']);

    // Visitas / Servicios
    Route::get('/visitas/activas', [ServicioClienteController::class, 'visitasActivas']);
    Route::get('/visitas/finalizadas', [ServicioClienteController::class, 'visitasFinalizadas']);
    Route::post('/visitas/{id}/finalizar', [ServicioClienteController::class, 'finalizarVisita']);
    Route::post('/visitas/{id}/llaves', [ServicioClienteController::class, 'gestionarLlaves']);
    Route::post('/visitas/{id}/llaves/{llaveId}/perdida', [ServicioClienteController::class, 'reportarLlavePerdida']);
    Route::post('/visitas/{id}/personas', [ServicioClienteController::class, 'agregarPersona']);
    Route::post('/visitas/{id}/personas/quitar', [ServicioClienteController::class, 'quitarPersona']);
    Route::delete('/visitas/{id}', [ServicioClienteController::class, 'destroy']);

    // Alquileres
    Route::get('/visitas/{visitaId}/alquileres/activos', [AlquilerController::class, 'activos']);
    Route::post('/alquileres', [AlquilerController::class, 'store']);
    Route::post('/alquileres/{id}/retornar', [AlquilerController::class, 'retornar']);
    Route::post('/alquileres/{id}/perdida', [AlquilerController::class, 'reportarPerdida']);

    // Ventas Directas (POS)
    Route::post('/ventas/directa', [VentaController::class, 'ventaDirecta']);

    // Gestión de Usuarios (solo Administrador; el control está en UserController)
    Route::get('/users', [UserController::class, 'index']);
    Route::post('/users', [UserController::class, 'store']);
    Route::put('/users/{id}', [UserController::class, 'update']);
    Route::delete('/users/{id}', [UserController::class, 'destroy']);
    Route::post('/users/{id}/restaurar', [UserController::class, 'restaurar']);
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

