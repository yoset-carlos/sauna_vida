<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Exception;

class CajaController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    public function estado()
    {
        $caja = $this->cajaService->getCajaActiva();
        return response()->json([
            'abierta' => !!$caja,
            'caja' => $caja
        ]);
    }

    public function abrir(Request $request)
    {
        $request->validate([
            'monto_inicial' => 'required|numeric|min:0',
        ]);

        try {
            $caja = $this->cajaService->abrirCaja($request->user()->id, $request->monto_inicial);
            return response()->json([
                'message' => 'Caja abierta correctamente',
                'caja' => $caja
            ]);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }
    }

    public function cerrar(Request $request)
    {
        $request->validate([
            'saldo_fisico' => 'required|numeric|min:0',
            'observaciones' => 'nullable|string'
        ]);

        $caja = $this->cajaService->getCajaActiva();
        
        if (!$caja) {
            return response()->json(['message' => 'No hay una caja activa para cerrar'], 400);
        }

        try {
            $cajaCerrada = $this->cajaService->cerrarCaja(
                $caja,
                $request->saldo_fisico,
                $request->observaciones
            );
            return response()->json([
                'message' => 'Caja cerrada correctamente',
                'caja' => $cajaCerrada
            ]);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }
    }

    public function balance()
    {
        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
            return response()->json(['message' => 'No hay caja abierta'], 200);
        }

        return response()->json([
            'balance' => $this->cajaService->calcularBalance($caja)
        ]);
    }

    public function resumen()
    {
        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
            return response()->json(['message' => 'No hay caja abierta'], 400);
        }

        return response()->json($this->cajaService->obtenerResumen($caja));
    }

    public function historial()
    {
        $cajas = \App\Models\Caja::with('user')
            ->orderBy('created_at', 'desc')
            ->get();

        $resultado = $cajas->map(function ($caja) {
            $resumen = $this->cajaService->obtenerResumen($caja);
            
            // Desglose por medio de pago (solo ingresos de ventas, sin apertura)
            $movimientos = $caja->movimientos();
            $efectivo = (clone $movimientos)->where('tipo', 'ingreso')->where('medio_pago', 'efectivo')
                ->where('descripcion', '!=', 'Apertura de caja')->sum('monto');
            $yape = (clone $movimientos)->where('tipo', 'ingreso')->where('medio_pago', '!=', 'efectivo')
                ->sum('monto');
            
            // Número de tickets (pagos de cuentas + ventas directas)
            $numPagos = $caja->pagos()->where('estado', 'completado')->count();
            $numVentas = \App\Models\Venta::where('caja_id', $caja->id)->count();

            return [
                'id' => $caja->id,
                'fecha' => $caja->fecha_apertura,
                'apertura' => $caja->fecha_apertura,
                'cierre' => $caja->fecha_cierre,
                'estado' => $caja->estado,
                'monto_inicial' => $caja->monto_inicial,
                'ventas' => $resumen['ingresos_ventas'],
                'gastos' => $resumen['egresos'],
                'saldo_final' => $caja->monto_final ?? $resumen['saldo_esperado'],
                'diferencia' => $caja->diferencia,
                'observaciones' => $caja->observaciones,
                'usuario' => $caja->user ? $caja->user->name : 'N/A',
                'ingreso_efectivo' => $efectivo,
                'ingreso_yape' => $yape,
                'num_tickets' => $numPagos + $numVentas,
            ];
        });

        return response()->json($resultado);
    }
}
