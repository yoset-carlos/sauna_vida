<?php

namespace App\Actions\Caja;

use App\Models\MovimientoCaja;
use App\Models\Pago;
use App\Models\User;
use App\Models\Venta;
use App\Services\AuditoriaOperativa;
use App\Services\CajaService;
use App\Support\ImportesCaja;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class CambiarMetodoCobro
{
    public function __construct(private CajaService $cajaService) {}

    public function ejecutar(User $actor, array $datos): void
    {
        Gate::forUser($actor)->authorize('cobros.cambiar_metodo');
        $clase = match ($datos['origen_tipo']) { 'pago' => Pago::class, 'venta' => Venta::class, 'manual' => MovimientoCaja::class };
        $cajaId = $clase::findOrFail($datos['origen_id'], ['caja_id'])->caja_id;

        DB::transaction(function () use ($actor, $datos, $clase, $cajaId) {
            $caja = $this->cajaService->bloquearCajaAbierta($cajaId);
            if (! $caja) $this->rechazar('No se cambia el medio de pago de una caja cerrada.');
            $origen = $clase::whereKey($datos['origen_id'])->where('caja_id', $cajaId)->lockForUpdate()->firstOrFail();
            if ($origen instanceof Pago && $origen->estado === 'anulado') $this->rechazar('El pago está anulado.');
            $manual = $origen instanceof MovimientoCaja;
            if ($manual && ($origen->pago_id || $origen->venta_id || $origen->compra_id || $origen->descripcion === 'Apertura de caja')) $this->rechazar('El movimiento está vinculado a un documento o apertura. Usa su flujo correspondiente.');
            if ($manual && str_starts_with((string) $origen->descripcion, '[ANULADO]')) {
                $this->rechazar('No se puede cambiar el medio de pago de un movimiento anulado.');
            }
            $total = (float) ($manual ? $origen->monto : $origen->monto_total);
            $efectivo = $datos['medio_pago'] === 'efectivo' ? $total : 0.0;
            $yape = $datos['medio_pago'] === 'yape' ? $total : 0.0;
            if ($datos['medio_pago'] === 'mixto') {
                $efectivo = (float) $datos['monto_efectivo']; $yape = (float) $datos['monto_yape'];
                if (! ImportesCaja::coincideDesglose($total, $efectivo, $yape)) {
                    $this->rechazar('La suma de efectivo y Yape debe coincidir exactamente con el monto total.');
                }
            }
            $movimientos = $manual ? collect([$origen]) : MovimientoCaja::where($datos['origen_tipo'] === 'pago' ? 'pago_id' : 'venta_id', $origen->id)->orderBy('id')->lockForUpdate()->get();
            // Validar ANTES de modificar el documento. Una excepción revierte todo.
            if ($movimientos->isEmpty()) $this->rechazar('El cobro no tiene movimiento de caja asociado. No se ha modificado.');
            foreach ($movimientos as $movimiento) if ((int) $movimiento->caja_id !== (int) $caja->id) $this->rechazar('Hay movimientos enlazados a otro turno. Requiere revisión.');
            $campos = ['medio_pago', $manual ? 'monto' : 'monto_total', 'monto_efectivo', 'monto_yape'];
            $antes = ['documento' => $origen->only($campos), 'movimientos' => $movimientos->map(fn ($m) => $m->only(['id', 'medio_pago', 'monto', 'monto_efectivo', 'monto_yape']))->all()];
            if (!$manual) $origen->update(['medio_pago' => $datos['medio_pago'], 'monto_efectivo' => $efectivo, 'monto_yape' => $yape]);
            foreach ($movimientos as $indice => $movimiento) {
                $movimiento->update(['medio_pago' => $datos['medio_pago'], 'monto' => $indice === 0 ? $total : 0, 'monto_efectivo' => $indice === 0 ? $efectivo : 0, 'monto_yape' => $indice === 0 ? $yape : 0]);
            }
            // Las filas auxiliares quedan a cero, nunca se eliminan del historial.
            app(AuditoriaOperativa::class)->registrar($actor, $datos['origen_tipo'], $origen->id, 'cambiar_metodo', $antes, ['documento' => $origen->fresh()->only($campos), 'movimientos' => $movimientos->map(fn ($m) => $m->only(['id', 'medio_pago', 'monto', 'monto_efectivo', 'monto_yape']))->all()], $datos['motivo']);
        });
    }

    private function rechazar(string $mensaje): never
    {
        throw ValidationException::withMessages(['cobro' => $mensaje]);
    }
}
