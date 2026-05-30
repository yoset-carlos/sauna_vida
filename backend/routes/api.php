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

Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/reporte/session', [ReporteController::class, 'sessionReport']);
    Route::get('/user', function (Request $request) {
        return $request->user();
    });
    Route::post('/logout', [AuthController::class, 'logout']);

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
    Route::put('/inventario/{id}', [InventarioController::class, 'update']);
    Route::delete('/inventario/{id}', [InventarioController::class, 'destroy']);
    Route::get('/inventario/historial/{id?}', [InventarioController::class, 'getHistorial']);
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

    // Gestión de Usuarios
    Route::get('/users', [UserController::class, 'index']);
    Route::post('/users', [UserController::class, 'store']);
    Route::put('/users/{id}', [UserController::class, 'update']);
    Route::delete('/users/{id}', [UserController::class, 'destroy']);
});

// Ruta temporal para solucionar el descuadre de caja en producción
Route::get('/fix-caja', function () {
    // 1. Eliminar huérfanos
    $deleted = \Illuminate\Support\Facades\DB::delete("
        DELETE FROM movimientos_caja
        WHERE (descripcion LIKE 'Pago de %' OR descripcion LIKE 'PAGO INICIAL:%')
          AND tipo = 'ingreso'
          AND NOT EXISTS (
              SELECT 1 FROM pagos
              WHERE pagos.caja_id = movimientos_caja.caja_id
                AND ABS(TIMESTAMPDIFF(SECOND, pagos.created_at, movimientos_caja.created_at)) < 120
          )
    ");
    
    // 2. Diagnóstico de la caja actual
    $caja = \App\Models\Caja::where('estado', 'abierta')->latest()->first();
    $detalle_efectivo = [];
    $total_efectivo_calculado = 0;
    
    if ($caja) {
        $movs_efectivo_puros = \App\Models\MovimientoCaja::where('caja_id', $caja->id)
            ->where('tipo', 'ingreso')
            ->where('descripcion', '!=', 'Apertura de caja')
            ->where('medio_pago', 'efectivo')
            ->get();
            
        $movs_mixtos = \App\Models\MovimientoCaja::where('caja_id', $caja->id)
            ->where('tipo', 'ingreso')
            ->where('descripcion', '!=', 'Apertura de caja')
            ->where('medio_pago', 'mixto')
            ->get();
            
        foreach ($movs_efectivo_puros as $m) {
            $detalle_efectivo[] = "[EFECTIVO] S/ {$m->monto} - {$m->descripcion} (ID: {$m->id})";
            $total_efectivo_calculado += (float)$m->monto;
        }
        foreach ($movs_mixtos as $m) {
            $detalle_efectivo[] = "[MIXTO] S/ {$m->monto_efectivo} (de S/ {$m->monto}) - {$m->descripcion} (ID: {$m->id})";
            $total_efectivo_calculado += (float)$m->monto_efectivo;
        }
    }

    return response()->json([
        'status' => 'success',
        'message' => 'Descuadre solucionado.',
        'movimientos_fantasma_eliminados' => $deleted,
        'caja_activa_id' => $caja ? $caja->id : null,
        'total_efectivo_calculado' => $total_efectivo_calculado,
        'detalle_ingresos_efectivo' => $detalle_efectivo
    ]);
});

