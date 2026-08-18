<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Repara los movimientos históricos del pago inicial, que se crearon sin `pago_id`.
 *
 * `ClienteIngresoController::store()` registraba el adelanto con
 * MovimientoCaja::create() sin enlazarlo a su Pago. Como
 * CajaService::obtenerResumen() arma el feed en tres tramos —manuales
 * (whereNull('pago_id')), pagos y ventas—, esos movimientos entraban a la vez como
 * "manual" y como "pago": el mismo dinero se listaba dos veces, y la copia manual llegaba
 * con editable=true, así que recepción podía borrar el movimiento de un cobro real.
 *
 * La causa está corregida en el controlador. Esto arregla lo ya escrito.
 *
 * El emparejamiento va por caja + monto exacto + una ventana de 5 segundos, y solo
 * cuando la correspondencia es UNO A UNO: si dos pagos idénticos del mismo turno caen en
 * la misma ventana, se dejan como estaban antes que arriesgar un enlace equivocado.
 * Esos quedan listados por el comando `php artisan caja:diagnosticar`.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('movimientos_caja') || ! Schema::hasColumn('movimientos_caja', 'pago_id')) {
            return;
        }

        $consultaHuerfanos = DB::table('movimientos_caja')
            ->whereNull('pago_id')
            ->whereNull('venta_id')
            ->where('tipo', 'ingreso')
            ->where('descripcion', 'like', 'PAGO INICIAL:%');

        // En instalaciones antiguas compra_id se agrega en una migracion posterior.
        // No debe bloquear la reparacion historica ni las migraciones siguientes.
        if (Schema::hasColumn('movimientos_caja', 'compra_id')) {
            $consultaHuerfanos->whereNull('compra_id');
        }

        $huerfanos = $consultaHuerfanos
            ->get(['id', 'caja_id', 'monto', 'created_at']);

        $enlazados = 0;
        $ambiguos = 0;

        foreach ($huerfanos as $movimiento) {
            $candidatos = DB::table('pagos')
                ->where('caja_id', $movimiento->caja_id)
                ->where('monto_total', $movimiento->monto)
                ->where('estado', 'completado')
                ->whereRaw('ABS(TIMESTAMPDIFF(SECOND, created_at, ?)) <= 5', [$movimiento->created_at])
                // Un pago que ya tiene su movimiento no puede reclamar otro.
                ->whereNotExists(function ($q) {
                    $q->select(DB::raw(1))->from('movimientos_caja as m2')
                        ->whereColumn('m2.pago_id', 'pagos.id');
                })
                ->pluck('id');

            if ($candidatos->count() === 1) {
                DB::table('movimientos_caja')
                    ->where('id', $movimiento->id)
                    ->update(['pago_id' => $candidatos->first()]);
                $enlazados++;
            } else {
                $ambiguos++;
            }
        }

        if ($ambiguos > 0) {
            echo "  [enlazar_movimientos] {$enlazados} enlazados, {$ambiguos} ambiguos sin tocar.\n";
        }
    }

    /**
     * No se revierte: deshacer el enlace devolvería el doble listado. Si hiciera falta,
     * se puede vaciar a mano con
     *   UPDATE movimientos_caja SET pago_id = NULL WHERE descripcion LIKE 'PAGO INICIAL:%';
     */
    public function down(): void
    {
        // Intencionadamente vacía.
    }
};
