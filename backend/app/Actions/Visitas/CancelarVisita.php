<?php

namespace App\Actions\Visitas;

use App\Models\User;
use App\Models\Visita;
use App\Services\AuditoriaOperativa;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class CancelarVisita
{
    public function ejecutar(User $actor, int $id, string $motivo): Visita
    {
        return DB::transaction(function () use ($actor, $id, $motivo) {
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            Gate::forUser($actor)->authorize('cancelar', $visita);
            if ($visita->estado !== 'activo' || $visita->caja?->estado !== 'abierta') throw ValidationException::withMessages(['visita' => 'Solo se cancela un ingreso activo de una caja abierta.']);
            if ($visita->pagos()->exists()) throw ValidationException::withMessages(['pagos' => 'La visita tiene pagos. Utiliza el flujo de corrección financiera; no se borrará su historial.']);
            if ($visita->alquileres()->where('estado', 'en uso')->exists() || $visita->consumos()->whereNotNull('producto_id')->exists()) throw ValidationException::withMessages(['consumos' => 'Revisa primero consumos y devoluciones mediante su flujo autorizado. La cancelación no inventa devoluciones de stock.']);
            $antes = $visita->only(['estado', 'fecha_salida']);
            $visita->update(['estado' => 'cancelado', 'fecha_salida' => now()]);
            $llaves = $visita->llaves()->lockForUpdate()->get();
            foreach ($llaves as $llave) {
                $otraVisita = $llave->visitas()->where('visitas.id', '!=', $visita->id)->where('visitas.estado', 'activo')->exists();
                if (!$otraVisita && $llave->estado === 'en uso') $llave->update(['estado' => 'disponible']);
            }
            $this->auditar($actor, $visita, $antes, $motivo);
            return $visita;
        });
    }

    private function auditar(User $actor, Visita $visita, array $antes, string $motivo): void
    {
        app(AuditoriaOperativa::class)->registrar($actor, 'visita', $visita->id, 'cancelar', $antes, $visita->only(['estado', 'fecha_salida']), $motivo);
    }
}
