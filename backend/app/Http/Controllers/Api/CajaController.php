<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Visita;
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
            'caja' => $caja ? (new \App\Http\Resources\CajaEstadoResource($caja))->resolve(request()) : null
        ]);
    }

    public function abrir(Request $request)
    {
        $request->validate([
            'monto_inicial' => 'required|numeric|min:0',
        ]);

        /*
         * El negocio trabaja con UN solo turno abierto a la vez.
         *
         * Sin esta comprobación se podían tener dos cajas en estado 'abierta', y
         * `CajaService::getCajaActiva()` resuelve el empate con `->latest()`: todos los
         * cobros posteriores caían en la caja nueva, incluidos los de clientes que
         * habían entrado en el turno anterior. El arqueo del primer turno quedaba
         * incompleto y no saltaba ningún aviso.
         */
        $abierta = $this->cajaService->getCajaActiva();

        if ($abierta) {
            return response()->json([
                'message' => "Ya hay una caja abierta (turno #{$abierta->id}, desde el "
                    .$abierta->fecha_apertura.'). Ciérrala antes de abrir el siguiente turno.',
                'caja' => $abierta,
            ], 422);
        }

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
            'observaciones' => 'nullable|string',
            'desglose_efectivo' => ['required', 'array', 'min:1'],
            'desglose_efectivo.*' => ['integer', 'min:0', 'max:9999'],
        ], [
            'desglose_efectivo.required' => 'Falta el conteo de billetes y monedas.',
            'desglose_efectivo.*.integer' => 'Las cantidades del conteo deben ser numeros enteros.',
            'desglose_efectivo.*.min' => 'Las cantidades del conteo no pueden ser negativas.',
            'desglose_efectivo.*.max' => 'Una cantidad del conteo es demasiado alta; revisa el numero tecleado.',
        ]);

        /*
         * `desglose_efectivo.*` valida los VALORES, no las claves, asi que las
         * denominaciones se comprueban aparte: estricto con lo que no existe,
         * tolerante con lo que falta. Una denominacion ausente vale cero, para que un
         * cliente que solo mande lo que tiene en el cajon siga pudiendo cerrar aunque
         * manana se desmonetice una moneda y desaparezca de la lista.
         */
        $desconocidas = array_diff(
            array_map('intval', array_keys($request->input('desglose_efectivo'))),
            CajaService::DENOMINACIONES_CENTIMOS
        );

        if ($desconocidas) {
            return response()->json([
                'message' => 'El conteo trae denominaciones que no existen: '.implode(', ', $desconocidas),
            ], 422);
        }

        $caja = $this->cajaService->getCajaActiva();
        
        if (!$caja) {
            return response()->json(['message' => 'No hay una caja activa para cerrar'], 400);
        }

        /*
         * No se cierra el turno con gente todavía en sala.
         *
         * Una visita activa es una cuenta abierta: puede seguir acumulando consumos y
         * su cobro caería en la caja del turno siguiente, aunque el servicio se prestó
         * en este. El arqueo del turno queda descuadrado y el del siguiente hereda un
         * ingreso que no le corresponde. Además las llaves de casillero quedan
         * entregadas sin ningún turno responsable de ellas.
         *
         * Por eso no hay forma de forzarlo desde la UI: primero se cobra y finaliza
         * cada visita (`POST /visitas/{id}/finalizar`) y después se cierra la caja.
         */
        $visitasActivas = Visita::with('cliente')
            ->where('estado', 'activo')
            ->get();

        if ($visitasActivas->isNotEmpty()) {
            return response()->json([
                'message' => 'No se puede cerrar la caja: hay '.$visitasActivas->count()
                    .' cuenta(s) abierta(s) en sala. Cobra y finaliza cada visita antes de cerrar el turno.',
                'visitas_activas' => $visitasActivas->map(fn ($visita) => [
                    'id' => $visita->id,
                    'cliente' => $visita->cliente->nombre ?? 'Cliente sin registrar',
                ])->values(),
            ], 422);
        }

        try {
            $cajaCerrada = $this->cajaService->cerrarCaja(
                $caja,
                $request->saldo_fisico,
                $request->observaciones,
                $request->input('desglose_efectivo')
            );
            $cajaCerrada->forceFill(['cerrado_por_user_id' => $request->user()->id])->save();
            return response()->json([
                'message' => 'Caja cerrada correctamente',
                'caja' => $cajaCerrada
            ]);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }
    }

    /**
     * Siempre con la misma forma, haya turno o no.
     *
     * Antes, sin caja abierta, esto devolvia 200 con solo un `message`. El frontend
     * cachea esta respuesta tal cual, asi que guardaba `{message: ...}` y despues lo
     * leia como `balance || 0`: una cifra inventada a partir de una respuesta que no
     * traia ninguna. El `caja_id` permite ademas descartar un balance cacheado que
     * pertenece a otro turno.
     */
    public function balance()
    {
        $caja = $this->cajaService->getCajaActiva();

        return response()->json([
            'balance' => $caja ? $this->cajaService->calcularBalance($caja) : 0,
            'abierta' => (bool) $caja,
            'caja_id' => $caja?->id,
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
