<?php

namespace App\Actions\Visitas;

use App\Models\ConsumoVisita;
use App\Models\User;
use App\Models\Visita;
use App\Services\AuditoriaOperativa;
use App\Services\InventarioCostoService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class RetirarConsumo
{
    public function ejecutar(User $actor, int $id, string $motivo, bool $reposicionFisica): Visita
    {
        $visitaId = ConsumoVisita::findOrFail($id, ['visita_id'])->visita_id;

        return DB::transaction(function () use ($actor, $id, $visitaId, $motivo, $reposicionFisica) {
            $visita = Visita::whereKey($visitaId)->lockForUpdate()->firstOrFail();
            $consumo = $visita->consumos()->whereKey($id)->lockForUpdate()->firstOrFail();
            Gate::forUser($actor)->authorize($consumo->estado === 'pendiente' ? 'consumos.retirar_pendiente' : 'consumos.anular_entregado');
            if ($visita->estado !== 'activo' || $visita->pagos()->exists()) throw ValidationException::withMessages(['consumo' => 'No se retiran consumos de visitas finalizadas o con pagos registrados. Usa el flujo financiero autorizado.']);
            if ($consumo->servicio && str_contains(mb_strtolower($consumo->servicio->nombre), 'multa')) Gate::forUser($actor)->authorize('multas.condonar');
            if ($consumo->producto?->esAlquiler() && $visita->alquileres()->where('producto_id', $consumo->producto_id)->where('estado', 'en uso')->exists()) throw ValidationException::withMessages(['alquiler' => 'Registra primero la devolución física del alquiler.']);
            $antes = $consumo->only(['cantidad', 'subtotal', 'estado', 'anulado_at']);
            if ($consumo->producto_id && ($consumo->estado === 'pendiente' || $reposicionFisica)) {
                $costos = app(InventarioCostoService::class);
                $salida = $costos->buscarSalida('consumo_visita', $consumo->id);
                if ($salida) $costos->revertirSalida($salida, 'Reposición física autorizada: '.$motivo);
                // Sin salida registrada no se inventa stock ni se modifica por incremento directo.
            }
            $consumo->forceFill(['anulado_at' => now(), 'motivo_anulacion' => $motivo])->save();
            app(AuditoriaOperativa::class)->registrar($actor, 'consumo', $id, 'anular', $antes, ['anulado_at' => $consumo->anulado_at, 'reposicion_fisica' => $reposicionFisica], $motivo);
            // Una multa anulada no repone una llave perdida físicamente.
            return $visita;
        }, 3);
    }
}
