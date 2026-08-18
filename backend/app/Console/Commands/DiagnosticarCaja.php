<?php

namespace App\Console\Commands;

use App\Models\Caja;
use App\Models\MovimientoCaja;
use App\Services\CajaService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Reemplaza a la antigua ruta GET /fix-caja, que estaba fuera del grupo auth:sanctum y
 * ejecutaba un DELETE sobre movimientos_caja: cualquiera con la URL podía borrar datos
 * financieros de producción desde el navegador.
 *
 * Este comando NO borra nada. Solo informa, y lo hace desde consola, que no es alcanzable
 * por HTTP. Si aparecen movimientos huérfanos, la reparación correcta es la migración
 * enlazar_movimientos_de_pago_inicial, que los enlaza a su pago en vez de eliminarlos.
 */
class DiagnosticarCaja extends Command
{
    protected $signature = 'caja:diagnosticar {--caja= : Id de la caja a revisar; por defecto, la abierta}';

    protected $description = 'Revisa el arqueo de una caja y busca movimientos sin enlazar. No modifica nada.';

    public function handle(CajaService $cajaService): int
    {
        $caja = $this->option('caja')
            ? Caja::find($this->option('caja'))
            : $cajaService->getCajaActiva();

        if (! $caja) {
            $this->error('No hay caja abierta. Indica una con --caja=ID.');

            return self::FAILURE;
        }

        $this->info("Caja #{$caja->id} — {$caja->estado} — abierta el {$caja->fecha_apertura}");
        $this->newLine();

        // ── Arqueo ───────────────────────────────────────────────────────────
        $resumen = $cajaService->obtenerResumen($caja);

        $this->table(['Concepto', 'Importe (S/)'], [
            ['Monto inicial', number_format($resumen['monto_inicial'], 2)],
            ['Ingresos en efectivo', number_format($resumen['desglose']['efectivo'], 2)],
            ['Ingresos digitales (Yape)', number_format($resumen['desglose']['digital'], 2)],
            ['Egresos en efectivo', number_format($resumen['egresos'], 2)],
            ['Saldo esperado en el cajón', number_format($resumen['saldo_esperado'], 2)],
        ]);

        // ── Movimientos sin enlazar ──────────────────────────────────────────
        // Un movimiento que parece un cobro pero no lleva pago_id se lista dos veces en
        // el feed (como manual y como pago) y llega marcado como editable.
        $huerfanos = MovimientoCaja::where('caja_id', $caja->id)
            ->whereNull('pago_id')->whereNull('venta_id')->whereNull('compra_id')
            ->where('tipo', 'ingreso')
            ->where(function ($q) {
                $q->where('descripcion', 'like', 'PAGO INICIAL:%')
                    ->orWhere('descripcion', 'like', 'Pago de %')
                    ->orWhere('descripcion', 'like', 'VENTA DIRECTA POS%');
            })
            ->get(['id', 'monto', 'descripcion', 'created_at']);

        $this->newLine();

        if ($huerfanos->isEmpty()) {
            $this->info('Sin movimientos huérfanos: todos los cobros llevan su enlace de origen.');
        } else {
            $this->warn("{$huerfanos->count()} movimiento(s) de cobro SIN enlace de origen.");
            $this->line('Se listan dos veces en el resumen y llegan como editables.');
            $this->line('Reparación: php artisan migrate  (enlazar_movimientos_de_pago_inicial)');
            $this->newLine();

            $this->table(
                ['Id', 'Monto', 'Fecha', 'Descripción'],
                $huerfanos->map(fn ($m) => [
                    $m->id, $m->monto, $m->created_at, mb_strimwidth($m->descripcion ?? '', 0, 50, '…'),
                ])->all()
            );
        }

        // ── Pagos sin movimiento ─────────────────────────────────────────────
        $pagosSinMovimiento = DB::table('pagos')
            ->where('caja_id', $caja->id)
            ->where('estado', 'completado')
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))->from('movimientos_caja')
                    ->whereColumn('movimientos_caja.pago_id', 'pagos.id');
            })
            ->count();

        if ($pagosSinMovimiento > 0) {
            $this->newLine();
            $this->warn("{$pagosSinMovimiento} pago(s) sin movimiento de caja: ese dinero no entra en el saldo.");
        }

        return self::SUCCESS;
    }
}
