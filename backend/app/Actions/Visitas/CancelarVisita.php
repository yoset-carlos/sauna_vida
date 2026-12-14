<?php

namespace App\Actions\Visitas;

use App\Models\User;
use App\Models\Visita;
use App\Services\AuditoriaOperativa;
use App\Services\InventarioCostoService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class CancelarVisita
{
    public function ejecutar(User $actor, int $id, string $motivo, bool $reposicionFisica = false): Visita
    {
        return DB::transaction(function () use ($actor, $id, $motivo, $reposicionFisica) {
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            Gate::forUser($actor)->authorize('cancelar', $visita);
            if ($visita->estado !== 'activo' || $visita->caja?->estado !== 'abierta') {
                throw ValidationException::withMessages(['visita' => 'Solo se cancela un ingreso activo de una caja abierta.']);
            }
            if ($visita->pagos()->exists()) {
                throw ValidationException::withMessages(['pagos' => 'La visita tiene pagos. Utiliza el flujo de corrección financiera; no se borrará su historial.']);
            }
            if ($visita->alquileres()->where('estado', 'en uso')->exists()) {
                throw ValidationException::withMessages(['alquileres' => 'Registra primero la devolución física de los alquileres pendientes.']);
            }

            $consumos = $visita->consumos()->lockForUpdate()->get();
            $hayProductoEntregado = $consumos->contains(fn ($c) => $c->producto_id !== null && $c->estado !== 'pendiente');
            if ($hayProductoEntregado) {
                Gate::forUser($actor)->authorize('consumos.anular_entregado');
            }

            $costos = app(InventarioCostoService::class);
            foreach ($consumos as $consumo) {
                if ($consumo->producto_id && ($consumo->estado === 'pendiente' || $reposicionFisica)) {
                    $salida = $costos->buscarSalida('consumo_visita', $consumo->id);
                    if ($salida) {
                        $costos->revertirSalida($salida, 'Cancelación de visita: '.$motivo);
                    }
                }
                $consumo->forceFill([
                    'anulado_at' => now(),
                    'motivo_anulacion' => 'Cancelación de visita: '.$motivo,
                ])->save();
            }

            $antes = $visita->only(['estado', 'fecha_salida']);
            $visita->update(['estado' => 'cancelado', 'fecha_salida' => now()]);
            $llaves = $visita->llaves()->lockForUpdate()->get();
            foreach ($llaves as $llave) {
                $otraVisita = $llave->visitasConLlave()->where('visitas.id', '!=', $visita->id)->where('visitas.estado', 'activo')->exists();
                if (! $otraVisita && $llave->estado === 'en uso') {
                    $llave->update(['estado' => 'disponible']);
                }
            }
            $this->auditar($actor, $visita, $antes, $motivo, $reposicionFisica);

            return $visita;
        });
    }

    private function auditar(User $actor, Visita $visita, array $antes, string $motivo, bool $reposicionFisica): void
    {
        app(AuditoriaOperativa::class)->registrar(
            $actor,
            'visita',
            $visita->id,
            'cancelar',
            $antes,
            array_merge($visita->only(['estado', 'fecha_salida']), ['reposicion_fisica' => $reposicionFisica]),
            $motivo
        );
    }
}
