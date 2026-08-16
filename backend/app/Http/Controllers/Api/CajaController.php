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

        // Los totales de TODAS las cajas se calculan con tres consultas agrupadas, no con
        // una tanda por caja. Antes este metodo llamaba a CajaService::obtenerResumen() dentro
        // del bucle: ese metodo esta pensado para UNA caja y arma listados detallados
        // (movimientos_recientes, yape_detalle) que aqui se descartaban, lo que disparaba
        // ~2.700 consultas por peticion y agotaba el timeout del frontend.
        //
        // Las condiciones de abajo replican una a una las de CajaService (obtenerResumen y
        // calcularBalance) y las que este mismo metodo aplicaba. Si cambian alli, cambiarlas aqui.
        // Se usa SUM(CASE ... THEN monto END) SIN "ELSE 0" a proposito: asi devuelve NULL cuando
        // ninguna fila cumple, igual que ->sum() de Eloquent, y se conserva el tipo de la
        // respuesta (0 entero en vez de "0.00").
        $agregados = \App\Models\MovimientoCaja::selectRaw("
                caja_id,
                SUM(CASE WHEN tipo = 'ingreso' AND medio_pago = 'efectivo' AND descripcion <> 'Apertura de caja' THEN monto END) AS ingreso_efectivo_sin_apertura,
                SUM(CASE WHEN tipo = 'ingreso' AND medio_pago = 'efectivo' THEN monto END) AS ingreso_efectivo_con_apertura,
                SUM(CASE WHEN tipo = 'ingreso' AND medio_pago = 'mixto' THEN monto_efectivo END) AS ingreso_mixto_efectivo,
                SUM(CASE WHEN tipo = 'ingreso' AND medio_pago <> 'efectivo' THEN monto END) AS ingreso_yape,
                SUM(CASE WHEN tipo = 'egreso' AND medio_pago = 'efectivo' THEN monto END) AS egreso_efectivo,
                SUM(CASE WHEN tipo = 'egreso' AND medio_pago = 'mixto' THEN monto_efectivo END) AS egreso_mixto_efectivo
            ")
            ->groupBy('caja_id')
            ->get()
            ->keyBy('caja_id');

        $pagosPorCaja = \App\Models\Pago::selectRaw('caja_id, COUNT(*) AS total')
            ->where('estado', 'completado')
            ->groupBy('caja_id')
            ->pluck('total', 'caja_id');

        $ventasPorCaja = \App\Models\Venta::selectRaw('caja_id, COUNT(*) AS total')
            ->groupBy('caja_id')
            ->pluck('total', 'caja_id');

        $resultado = $cajas->map(function ($caja) use ($agregados, $pagosPorCaja, $ventasPorCaja) {
            $a = $agregados->get($caja->id);

            // ingresos_ventas: efectivo sin la apertura + la parte en efectivo de los mixtos.
            $ventasEfectivo = (float) ($a->ingreso_efectivo_sin_apertura ?? 0)
                            + (float) ($a->ingreso_mixto_efectivo ?? 0);

            // egresos: efectivo + parte en efectivo de los mixtos.
            $egresosEfectivo = (float) ($a->egreso_efectivo ?? 0)
                             + (float) ($a->egreso_mixto_efectivo ?? 0);

            // saldo_esperado (CajaService::calcularBalance): aqui el ingreso en efectivo SI
            // incluye la apertura, porque es dinero fisico que esta en el cajon.
            $saldoEsperado = (float) ($a->ingreso_efectivo_con_apertura ?? 0)
                           + (float) ($a->ingreso_mixto_efectivo ?? 0)
                           - $egresosEfectivo;

            return [
                'id' => $caja->id,
                'fecha' => $caja->fecha_apertura,
                'apertura' => $caja->fecha_apertura,
                'cierre' => $caja->fecha_cierre,
                'estado' => $caja->estado,
                'monto_inicial' => $caja->monto_inicial,
                'ventas' => $ventasEfectivo,
                'gastos' => $egresosEfectivo,
                'saldo_final' => $caja->monto_final ?? $saldoEsperado,
                'diferencia' => $caja->diferencia,
                'observaciones' => $caja->observaciones,
                'usuario' => $caja->user ? $caja->user->name : 'N/A',
                // Estas dos columnas conservan la semantica que ya tenian, aunque no cuadre con
                // el desglose de obtenerResumen(): 'ingreso_efectivo' excluye la parte mixta y
                // 'ingreso_yape' suma el monto TOTAL de los mixtos, no solo monto_yape.
                'ingreso_efectivo' => $a->ingreso_efectivo_sin_apertura ?? 0,
                'ingreso_yape' => $a->ingreso_yape ?? 0,
                'num_tickets' => ($pagosPorCaja[$caja->id] ?? 0) + ($ventasPorCaja[$caja->id] ?? 0),
            ];
        });

        return response()->json($resultado);
    }
}
