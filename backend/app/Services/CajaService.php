<?php

namespace App\Services;

use App\Models\Caja;
use App\Models\MovimientoCaja;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use LogicException;

class CajaService
{
    /**
     * Denominaciones vigentes en Peru, en CENTIMOS, de mayor a menor.
     *
     * En centimos enteros y no en soles con decimales porque una clave de JSON
     * siempre es cadena: `json_decode($x, true)` convierte "200" en clave entera y
     * "0.5" en clave cadena, y un array con claves mixtas rompe cualquier bucle que
     * compare con ===. Ademas el total sale de aritmetica entera exacta, que en algo
     * cuya razon de ser es detectar descuadres de centimos no es un detalle de estilo.
     */
    public const DENOMINACIONES_CENTIMOS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10];

    /**
     * Total en soles de un conteo {centimos => cantidad}.
     *
     * Entero hasta el ultimo paso: nunca se suman flotantes entre si.
     */
    public static function totalDelConteo(array $conteo): float
    {
        $centimos = 0;

        foreach ($conteo as $denominacion => $cantidad) {
            $centimos += (int) $denominacion * (int) $cantidad;
        }

        return $centimos / 100;
    }

    /**
     * Deja el conteo en su forma canonica: solo denominaciones vigentes, cantidades
     * enteras no negativas y en el mismo orden que DENOMINACIONES_CENTIMOS.
     *
     * Las denominaciones que el cliente no manda valen cero; las desconocidas ya las
     * rechazo el controlador con un 422 antes de llegar aqui.
     */
    public static function normalizarConteo(array $conteo): array
    {
        $normalizado = [];

        foreach (self::DENOMINACIONES_CENTIMOS as $denominacion) {
            $cantidad = (int) ($conteo[$denominacion] ?? $conteo[(string) $denominacion] ?? 0);
            $normalizado[$denominacion] = max(0, $cantidad);
        }

        return $normalizado;
    }

    /**
     * Obtener la caja activa del turno actual.
     */
    public function getCajaActiva()
    {
        return Caja::where('estado', 'abierta')->latest()->first();
    }

    /**
     * Reserva el turno elegido hasta confirmar el cierre o la escritura que lo afecta.
     * Si el turno cerró mientras se esperaba, no se cambia a una caja distinta.
     */
    public function bloquearCajaAbierta(int $cajaId): ?Caja
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('El turno debe bloquearse dentro de una transacción.');
        }

        return Caja::whereKey($cajaId)->where('estado', 'abierta')->lockForUpdate()->first();
    }

    /**
     * Abrir una nueva caja.
     */
    public function abrirCaja($userId, $montoInicial)
    {
        return DB::transaction(function () use ($userId, $montoInicial) {
            $caja = Caja::create([
                'user_id' => $userId,
                'monto_inicial' => $montoInicial,
                'estado' => 'abierta',
                'fecha_apertura' => now(),
            ]);

            // Crear movimiento inicial
            $caja->movimientos()->create([
                'usuario_id' => $userId,
                'tipo' => 'ingreso',
                'monto' => $montoInicial,
                'descripcion' => 'Apertura de caja',
                'medio_pago' => 'efectivo',
            ]);

            return $caja;
        });
    }

    /**
     * Cerrar la caja actual.
     *
     * El cuarto parametro es el conteo fisico {centimos => cantidad}. Es opcional en
     * la firma para no romper las llamadas posicionales que ya existian, pero cuando
     * llega MANDA: el total se recalcula desde el desglose y pisa el `saldoFisico`
     * recibido. El total que manda el cliente es un eco de su propia grilla, y un
     * saldo que no cuadre con su desglose seria un registro inauditable, que es
     * justamente lo que este conteo viene a evitar.
     */
    public function cerrarCaja(Caja $caja, $saldoFisico, $observaciones = null, ?array $conteoEfectivo = null)
    {
        return DB::transaction(function () use ($caja, $saldoFisico, $observaciones, $conteoEfectivo) {
            $desglose = null;

            if ($conteoEfectivo !== null) {
                $normalizado = self::normalizarConteo($conteoEfectivo);
                $totalContado = self::totalDelConteo($normalizado);

                // Si el cliente dijo otra cosa gana el desglose, pero queda el rastro:
                // esa diferencia solo puede venir de un bundle desincronizado, y no es
                // motivo para dejar el turno sin cerrar.
                if (abs($totalContado - (float) $saldoFisico) > 0.01) {
                    Log::warning('El saldo fisico enviado no coincide con su propio desglose', [
                        'caja_id' => $caja->id,
                        'saldo_enviado' => (float) $saldoFisico,
                        'total_del_conteo' => $totalContado,
                    ]);
                }

                $saldoFisico = $totalContado;
                $desglose = [
                    'version' => 1,
                    'moneda' => 'PEN',
                    'conteo' => $normalizado,
                    'total' => $totalContado,
                ];
            }

            $montoFinalTeorico = $this->calcularBalance($caja);
            $diferencia = $saldoFisico - $montoFinalTeorico;

            $caja->update([
                'monto_final' => $montoFinalTeorico,
                'saldo_fisico' => $saldoFisico,
                'desglose_efectivo' => $desglose,
                'diferencia' => $diferencia,
                'observaciones' => $observaciones,
                'estado' => 'cerrada',
                'fecha_cierre' => now(),
            ]);

            return $caja;
        });
    }

    /**
     * Calcular el balance actual de la caja.
     *
     * Fuente única de verdad: movimientos_caja.
     * Tanto VentaController como PagoController ya crean un MovimientoCaja
     * por cada venta/pago, por lo que no se debe volver a sumar desde las
     * tablas `ventas` o `pagos` para evitar doble conteo.
     */
    public function calcularBalance(Caja $caja)
    {
        $movimientos = $caja->movimientos();

        $ingresosEfectivo = (clone $movimientos)->where('tipo', 'ingreso')->where('medio_pago', 'efectivo')->sum('monto')
                            + (clone $movimientos)->where('tipo', 'ingreso')->where('medio_pago', 'mixto')->sum('monto_efectivo');

        $egresosEfectivo = (clone $movimientos)->where('tipo', 'egreso')->where('medio_pago', 'efectivo')->sum('monto')
                            + (clone $movimientos)->where('tipo', 'egreso')->where('medio_pago', 'mixto')->sum('monto_efectivo');

        return $ingresosEfectivo - $egresosEfectivo;
    }

    /**
     * Obtener un resumen detallado de la caja.
     */
    public function obtenerResumen(Caja $caja)
    {
        $movimientos = $caja->movimientos();

        $egresosEfectivo = (clone $movimientos)
            ->where('tipo', 'egreso')
            ->where('medio_pago', 'efectivo')
            ->sum('monto');

        $egresosEfectivo += (clone $movimientos)
            ->where('tipo', 'egreso')
            ->where('medio_pago', 'mixto')
            ->sum('monto_efectivo');

        // Desglose de VENTAS (Neto) — fuente única: movimientos_caja
        // PagoController y VentaController ya crean un MovimientoCaja por cada transacción,
        // por lo que NO hay que volver a sumar desde las tablas `pagos` o `ventas`.

        // 1. Efectivo (movimientos medio_pago='efectivo' + parte efectivo de mixto)
        $ventasEfectivo = (clone $movimientos)
            ->where('tipo', 'ingreso')
            ->where('descripcion', '!=', 'Apertura de caja')
            ->where('medio_pago', 'efectivo')
            ->sum('monto');

        $ventasEfectivo += (clone $movimientos)
            ->where('tipo', 'ingreso')
            ->where('medio_pago', 'mixto')
            ->sum('monto_efectivo');

        // 2. Digital (Yape/Plin)
        $ventasDigital = (clone $movimientos)
            ->where('tipo', 'ingreso')
            ->where('medio_pago', 'yape')
            ->sum('monto');

        $ventasDigital += (clone $movimientos)
            ->where('tipo', 'ingreso')
            ->where('medio_pago', 'mixto')
            ->sum('monto_yape');

        // Las correcciones del turno, agrupadas por el cobro al que pertenecen: así cada
        // fila del feed puede desplegar su historial sin una consulta por fila.
        $correcciones = \App\Models\CorreccionCaja::with('usuario:id,name')
            ->where('caja_id', $caja->id)
            ->orderBy('id')
            ->get()
            ->groupBy(fn ($c) => $c->origen_tipo.'_'.$c->origen_id);

        $formatearCorrecciones = function (string $tipo, int $id) use ($correcciones) {
            return $correcciones->get($tipo.'_'.$id, collect())->map(fn ($c) => [
                'id' => $c->id,
                'usuario' => $c->usuario->name ?? 'Desconocido',
                'motivo' => $c->motivo,
                'monto_antes' => (float) $c->monto_antes,
                'monto_despues' => (float) $c->monto_despues,
                'delta' => (float) $c->delta,
                'medio_pago_delta' => $c->medio_pago_delta,
                'detalle' => $c->detalle,
                'hora' => $c->created_at->format('H:i'),
            ])->values();
        };

        // Obtener movimientos manuales (excluyendo automáticos de pagos y ventas)
        $movsCaja = (clone $movimientos)
            ->with('usuario:id,name')
            ->whereNull('pago_id')
            ->whereNull('venta_id')
            ->orderBy('created_at', 'desc')->get()->map(function ($m) use ($caja) {
                return [
                    'id' => 'm_'.$m->id,
                    'real_id' => $m->id,
                    'tipo' => $m->tipo,
                    'descripcion' => $m->descripcion,
                    'monto' => $m->monto,
                    'monto_efectivo' => $m->monto_efectivo,
                    'monto_yape' => $m->monto_yape,
                    'medio_pago' => $m->medio_pago,
                    'origen_tipo' => 'manual',
                    'origen_id' => $m->id,
                    'cliente_nombre' => null,
                    'created_at' => clone $m->created_at,
                    // Quien registró el movimiento. Los anteriores a que existiera
                    // `usuario_id` no lo saben, y ahí sí se cae al dueño del turno: es lo
                    // único que se puede afirmar de ellos, y se dice tal cual.
                    'user' => ['name' => $m->usuario->name ?? ($caja->user->name ?? 'Admin')],
                    'correcciones' => [],
                    'editable' => ! $m->compra_id
                        && ! str_starts_with((string) $m->descripcion, '[ANULADO]')
                        && $m->descripcion !== 'Apertura de caja',
                ];
            });

        // Quien cobró cada pago: sale del movimiento enlazado, que es donde vive la firma.
        $cobradorPorPago = MovimientoCaja::with('usuario:id,name')
            ->where('caja_id', $caja->id)
            ->whereNotNull('pago_id')
            ->get()
            ->keyBy('pago_id')
            ->map(fn ($m) => $m->usuario->name ?? 'Sistema');

        // Obtener Pagos de Cuenta (Visitas)
        $pagos = $caja->pagos()->with('visita.cliente')->where('estado', 'completado')->get()->map(function ($p) use ($formatearCorrecciones, $cobradorPorPago) {
            // La columna es `fecha_entrada`; aquí se leía `fecha_ingreso`, que no existe
            // en la tabla `visitas`. Como siempre daba null, la condición nunca se cumplía
            // y NINGÚN pago se etiquetaba jamás como "Pago Inicial".
            $isInicial = false;
            if ($p->visita && $p->visita->fecha_entrada) {
                $isInicial = abs($p->created_at->getTimestamp() - $p->visita->fecha_entrada->getTimestamp()) < 60;
            }
            $tituloPago = $isInicial ? 'Pago Inicial' : 'Pago de Cuenta';

            return [
                'id' => 'p_'.$p->id,
                'real_id' => $p->id,
                'origen_tipo' => 'pago',
                'origen_id' => $p->id,
                'cliente_nombre' => $p->visita->cliente->nombre ?? 'Anónimo',
                'tipo' => 'ingreso',
                'descripcion' => $tituloPago.' ('.($p->visita->cliente->nombre ?? 'Anónimo').')',
                'monto' => $p->monto_total,
                'monto_efectivo' => $p->monto_efectivo,
                'monto_yape' => $p->monto_yape,
                'medio_pago' => $p->medio_pago,
                'created_at' => clone $p->created_at,
                'user' => ['name' => $cobradorPorPago[$p->id] ?? 'Sistema'],
                'correcciones' => $formatearCorrecciones('pago', $p->id),
                'editable' => false,
            ];
        });

        // Obtener Ventas Directas
        $ventas = \App\Models\Venta::where('caja_id', $caja->id)
            ->with(['cliente', 'detalles.producto', 'usuario:id,name'])
            ->get()->map(function ($v) use ($formatearCorrecciones) {
                $nombres = $v->detalles->map(function ($d) {
                    return $d->producto->nombre ?? 'Prod';
                })->unique();

                $cantProd = $nombres->count();
                $descProd = $nombres->take(3)->join(', ');
                if ($cantProd > 3) {
                    $descProd .= '...';
                }

                return [
                    'id' => 'v_'.$v->id,
                    'real_id' => $v->id,
                    'origen_tipo' => 'venta',
                    'origen_id' => $v->id,
                    'cliente_nombre' => $v->cliente->nombre ?? 'Anónimo',
                    'tipo' => 'ingreso',
                    'descripcion' => 'Venta Rápida Barra ('.($descProd ?: 'Productos').')',
                    'monto' => $v->monto_total,
                    'monto_efectivo' => $v->monto_efectivo,
                    'monto_yape' => $v->monto_yape,
                    'medio_pago' => $v->medio_pago,
                    'created_at' => clone $v->created_at,
                    'user' => ['name' => $v->usuario->name ?? 'Sistema'],
                    'correcciones' => $formatearCorrecciones('venta', $v->id),
                    'editable' => false,
                ];
            });

        // Combinar todos y ordenar por fecha descendente
        $todosLosMovimientos = collect()
            ->concat($movsCaja)
            ->concat($pagos)
            ->concat($ventas)
            ->sortByDesc('created_at')
            ->values();

        // Detalle de pagos con Yape para que la jefa pueda verificar en su app
        // Incluye pagos de visitas con medio_pago='yape' o 'mixto' (parte yape > 0)
        $yapeDetalle = $caja->pagos()
            ->with('visita.cliente')
            ->where('estado', 'completado')
            ->where(function ($q) {
                $q->where('medio_pago', 'yape')
                    ->orWhere('medio_pago', 'mixto');
            })
            ->orderBy('created_at', 'asc')
            ->get()
            ->filter(function ($p) {
                // Para mixto, solo incluir si la parte Yape es mayor a 0
                if ($p->medio_pago === 'mixto') {
                    return (float) ($p->monto_yape ?? 0) > 0;
                }

                return true;
            })
            ->map(function ($p) {
                $montoYape = $p->medio_pago === 'mixto'
                    ? (float) ($p->monto_yape ?? 0)
                    : (float) $p->monto_total;

                return [
                    'cliente' => $p->visita?->cliente?->nombre ?? 'Anónimo',
                    'monto' => $montoYape,
                    'hora' => $p->created_at->format('H:i'),
                ];
            })
            ->values();

        return [
            'monto_inicial' => (float) $caja->monto_inicial,
            'ingresos_ventas' => (float) $ventasEfectivo,
            'num_ventas' => \App\Models\Venta::where('caja_id', $caja->id)->count(),
            'egresos' => (float) $egresosEfectivo,
            'saldo_esperado' => (float) $this->calcularBalance($caja),
            'movimientos_recientes' => $todosLosMovimientos,
            'desglose' => [
                'efectivo' => (float) $ventasEfectivo,
                'digital' => (float) $ventasDigital,
                'egresos_efectivo' => (float) $egresosEfectivo,
                'efectivo_neto' => (float) ($ventasEfectivo - $egresosEfectivo),
            ],
            'yape_detalle' => $yapeDetalle,
        ];
    }
}
