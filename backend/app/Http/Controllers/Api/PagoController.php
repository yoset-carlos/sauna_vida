<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Pago;
use App\Models\MovimientoCaja;
use App\Services\CajaService;
use App\Support\ImportesCaja;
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
        $request->validate([
            'cliente_id' => 'required|exists:clientes,id',
            'monto_total' => 'required|numeric|min:0',
            'medio_pago' => 'required|in:efectivo,yape,mixto',
            'monto_efectivo' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'monto_yape' => 'required_if:medio_pago,mixto|nullable|numeric|min:0',
            'visita_id' => 'nullable|exists:visitas,id',
            'uuid' => 'nullable|uuid',
        ]);

        // Idempotencia: la cola offline reenvia el pago con el mismo uuid hasta recibir
        // respuesta. Si la peticion anterior si llego (y solo se perdio la respuesta), el
        // pago ya existe: devolverlo en vez de crear otro. Sin esto, cada reintento suma
        // un MovimientoCaja mas y el arqueo cierra con sobrante.
        if ($request->filled('uuid')) {
            $existente = Pago::where('uuid', $request->uuid)->first();
            if ($existente) {
                return response()->json([
                    'message' => 'El pago ya estaba registrado',
                    'pago' => $existente,
                    'duplicado' => true,
                ]);
            }
        }

        // Una operación ya confirmada se devuelve incluso si quedó en una cola antigua.
        $request->validate([
            'monto_total' => ImportesCaja::REGLA,
            'monto_efectivo' => 'nullable|'.ImportesCaja::REGLA,
            'monto_yape' => 'nullable|'.ImportesCaja::REGLA,
        ]);

        if ($request->medio_pago === 'mixto'
            && ! ImportesCaja::coincideDesglose($request->monto_total, $request->monto_efectivo, $request->monto_yape)) {
            return response()->json(['message' => 'La suma de efectivo y Yape debe coincidir exactamente con el total.'], 422);
        }

        $caja = $this->cajaService->getCajaActiva();
        if (!$caja) {
            return response()->json(['message' => 'Debe abrir caja para procesar pagos'], 400);
        }

        try {
            return $this->registrarPago($request, $caja);
        } catch (\Illuminate\Database\QueryException $e) {
            // Dos terminales reenviando la misma cola a la vez pueden pasar juntas el
            // chequeo de arriba; el indice unico es el que decide. El perdedor devuelve
            // el pago que gano, no un 500.
            $existente = $request->filled('uuid')
                ? Pago::where('uuid', $request->uuid)->first()
                : null;

            if (! $existente) {
                throw $e;
            }

            return response()->json([
                'message' => 'El pago ya estaba registrado',
                'pago' => $existente,
                'duplicado' => true,
            ]);
        }
    }

    /**
     * Crea el pago y sus movimientos de caja dentro de una transaccion.
     */
    private function registrarPago(Request $request, $caja)
    {
        return DB::transaction(function () use ($request, $caja) {
            if (! $this->cajaService->bloquearCajaAbierta($caja->id)) {
                return response()->json(['message' => 'La caja se cerró. El pago no se registró.'], 400);
            }

            $pago = Pago::create([
                'uuid' => $request->uuid,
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
            // Quien cobró. Sin esto el feed de caja atribuía el movimiento al dueño del
            // turno, que no tiene por qué ser quien atendió.
            'usuario_id' => auth('web')->id() ?? auth()->id(),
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
