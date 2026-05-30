<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pago;
use App\Models\MovimientoCaja;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PagoController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    /**
     * Registrar un pago y su correspondiente movimiento de caja.
     */
    public function store(Request $request)
    {
        \Illuminate\Support\Facades\Log::info('Intento de pago:', $request->all());
        $request->validate([
            'cliente_id' => 'required|exists:clientes,id',
            'monto_total' => 'required|numeric|min:0',
            'medio_pago' => 'required|in:efectivo,yape,mixto',
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'visita_id' => 'nullable|exists:visitas,id',
        ]);

        if ($request->medio_pago === 'mixto') {
            $suma = (float)$request->monto_efectivo + (float)$request->monto_yape;
            if (abs($suma - (float)$request->monto_total) > 0.01) {
                return response()->json(['message' => 'La suma de efectivo y yape debe coincidir con el total'], 422);
            }
        }

        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
            return response()->json(['message' => 'Debe abrir caja para procesar pagos'], 400);
        }

        return DB::transaction(function () use ($request, $caja) {
            $pago = Pago::create([
                'cliente_id' => $request->cliente_id,
                'caja_id' => $caja->id,
                'visita_id' => $request->visita_id,
                'monto_total' => $request->monto_total,
                'monto_efectivo' => $request->monto_efectivo,
                'monto_yape' => $request->monto_yape,
                'medio_pago' => $request->medio_pago,
                'estado' => 'completado',
            ]);

            // Obtener datos para la descripción
            $cliente = \App\Models\Cliente::find($request->cliente_id);
            $clienteNombre = $cliente ? $cliente->nombre : 'Cliente Desconocido';
            $llavesStr = '';
            if ($request->visita_id) {
                $visita = \App\Models\Visita::with('llaves')->find($request->visita_id);
                if ($visita && $visita->llaves->count() > 0) {
                    $llavesStr = ' - Llave(s): ' . $visita->llaves->pluck('numero')->join(', ');
                }
            }
            $descBase = "Pago de {$clienteNombre}{$llavesStr}";

            // Crear movimientos de caja automáticos
            if ($request->medio_pago === 'mixto') {
                if ($request->monto_efectivo > 0) {
                    $this->registrarMovimiento($caja->id, $request->monto_efectivo, 'efectivo', "{$descBase} (Efectivo)", $pago->id, $request->monto_efectivo, null);
                }
                if ($request->monto_yape > 0) {
                    $this->registrarMovimiento($caja->id, $request->monto_yape, 'yape', "{$descBase} (Yape)", $pago->id, null, $request->monto_yape);
                }
            } else {
                $montoEfe = $request->medio_pago === 'efectivo' ? $request->monto_total : null;
                $montoYape = $request->medio_pago === 'yape' ? $request->monto_total : null;
                $this->registrarMovimiento($caja->id, $request->monto_total, $request->medio_pago, $descBase, $pago->id, $montoEfe, $montoYape);
            }

            return response()->json([
                'message' => 'Pago registrado con éxito',
                'pago' => $pago
            ]);
        });
    }

    private function registrarMovimiento($cajaId, $monto, $medio, $descripcion, $pagoId = null, $montoEfectivo = null, $montoYape = null)
    {
        MovimientoCaja::create([
            'caja_id' => $cajaId,
            'pago_id' => $pagoId,
            'monto' => $monto,
            'tipo' => 'ingreso',
            'descripcion' => $descripcion,
            'medio_pago' => $medio,
            'monto_efectivo' => $montoEfectivo,
            'monto_yape' => $montoYape,
        ]);
    }
}
