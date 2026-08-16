<?php

namespace App\Services;

use App\Models\Caja;
use App\Models\MovimientoCaja;
use Illuminate\Support\Facades\DB;

class CajaService
{
    /**
     * Obtener la caja activa del turno actual.
     */
    public function getCajaActiva()
    {
        return Caja::where('estado', 'abierta')->latest()->first();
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
     */
    public function cerrarCaja(Caja $caja, $saldoFisico, $observaciones = null)
    {
        return DB::transaction(function () use ($caja, $saldoFisico, $observaciones) {
            $montoFinalTeorico = $this->calcularBalance($caja);
            $diferencia = $saldoFisico - $montoFinalTeorico;

            $caja->update([
                'monto_final' => $montoFinalTeorico,
                'saldo_fisico' => $saldoFisico,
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
                            
        $egresosEfectivo  = (clone $movimientos)->where('tipo', 'egreso')->where('medio_pago', 'efectivo')->sum('monto')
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

        // Obtener movimientos manuales (excluyendo automáticos de pagos y ventas)
        $movsCaja = (clone $movimientos)
            ->whereNull('pago_id')
            ->whereNull('venta_id')
            ->orderBy('created_at', 'desc')->get()->map(function($m) use ($caja) {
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
                    // $m->caja es esta misma $caja: leerlo desde el modelo recargaba la caja y su
                    // usuario desde la BD en cada fila (dos consultas por movimiento).
                    'user' => ['name' => $caja->user->name ?? 'Admin'],
                    'editable' => true
                ];
            });

        // Obtener Pagos de Cuenta (Visitas)
        $pagos = $caja->pagos()->with('visita.cliente')->where('estado', 'completado')->get()->map(function($p) {
            $isInicial = false;
            if ($p->visita && $p->visita->fecha_ingreso) {
                $isInicial = abs(strtotime($p->created_at) - strtotime($p->visita->fecha_ingreso)) < 60;
            }
            $tituloPago = $isInicial ? 'Pago Inicial' : 'Pago de Cuenta';
            
            return [
                'id' => 'p_'.$p->id,
                'real_id' => $p->id,
                'origen_tipo' => 'pago',
                'origen_id' => $p->id,
                'cliente_nombre' => $p->visita->cliente->nombre ?? 'Anónimo',
                'tipo' => 'ingreso',
                'descripcion' => $tituloPago . ' (' . ($p->visita->cliente->nombre ?? 'Anónimo') . ')',
                'monto' => $p->monto_total,
                'monto_efectivo' => $p->monto_efectivo,
                'monto_yape' => $p->monto_yape,
                'medio_pago' => $p->medio_pago,
                'created_at' => clone $p->created_at,
                'user' => ['name' => 'Sistema'],
                'editable' => false
            ];
        });

        // Obtener Ventas Directas
        $ventas = \App\Models\Venta::where('caja_id', $caja->id)->with(['cliente', 'detalles.producto'])->get()->map(function($v) {
            $nombres = $v->detalles->map(function($d) {
                return $d->producto->nombre ?? 'Prod';
            })->unique();
            
            $cantProd = $nombres->count();
            $descProd = $nombres->take(3)->join(', ');
            if ($cantProd > 3) $descProd .= '...';

            return [
                'id' => 'v_'.$v->id,
                'real_id' => $v->id,
                'origen_tipo' => 'venta',
                'origen_id' => $v->id,
                'cliente_nombre' => $v->cliente->nombre ?? 'Anónimo',
                'tipo' => 'ingreso',
                'descripcion' => 'Venta Rápida Barra (' . ($descProd ?: 'Productos') . ')',
                'monto' => $v->monto_total,
                'monto_efectivo' => $v->monto_efectivo,
                'monto_yape' => $v->monto_yape,
                'medio_pago' => $v->medio_pago,
                'created_at' => clone $v->created_at,
                'user' => ['name' => 'Sistema'],
                'editable' => false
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
                    return (float)($p->monto_yape ?? 0) > 0;
                }
                return true;
            })
            ->map(function ($p) {
                $montoYape = $p->medio_pago === 'mixto'
                    ? (float)($p->monto_yape ?? 0)
                    : (float)$p->monto_total;
                return [
                    'cliente' => $p->visita?->cliente?->nombre ?? 'Anónimo',
                    'monto'   => $montoYape,
                    'hora'    => $p->created_at->format('H:i'),
                ];
            })
            ->values();

        return [
            'monto_inicial'     => (float)$caja->monto_inicial,
            'ingresos_ventas'   => (float)$ventasEfectivo,
            'num_ventas'        => \App\Models\Venta::where('caja_id', $caja->id)->count(),
            'egresos'           => (float)$egresosEfectivo,
            'saldo_esperado'    => (float)$this->calcularBalance($caja),
            'movimientos_recientes' => $todosLosMovimientos,
            'desglose' => [
                'efectivo'          => (float)$ventasEfectivo,
                'digital'           => (float)$ventasDigital,
                'egresos_efectivo'  => (float)$egresosEfectivo,
                'efectivo_neto'     => (float)($ventasEfectivo - $egresosEfectivo),
            ],
            'yape_detalle' => $yapeDetalle,
        ];
    }
}
