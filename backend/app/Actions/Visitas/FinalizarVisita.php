<?php

namespace App\Actions\Visitas;

use App\Models\User;
use App\Models\Visita;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class FinalizarVisita
{
    public function ejecutar(User $actor, int $id, bool $forzar, ?string $motivo): Visita
    {
        return DB::transaction(function () use ($actor, $id, $forzar, $motivo) {
            $visita = Visita::whereKey($id)->lockForUpdate()->firstOrFail();
            Gate::forUser($actor)->authorize('visitas.finalizar');
            abort_unless($visita->estado === 'activo', 400, 'La visita ya no está activa.');
            if ($visita->alquileres()->where('estado', 'en uso')->exists()) {
                // La autorización de condonar va primero: sin permiso no se revela ni se discute el detalle.
                $pendiente = round((float) $visita->consumos()->sum('subtotal') - (float) $visita->pagos()->where('estado', 'completado')->sum('monto_total'), 2);
                if ($forzar && $pendiente > 0.01) Gate::forUser($actor)->authorize('condonar', $visita);
                throw ValidationException::withMessages(['alquileres' => 'Hay artículos pendientes de devolución.']);
            }
            $saldo = round((float) $visita->consumos()->sum('subtotal') - (float) $visita->pagos()->where('estado', 'completado')->sum('monto_total'), 2);
            if ($saldo > 0.01) {
                if (!$forzar) throw new ValidationException(validator([], []), response()->json(['message' => 'La cuenta tiene saldo pendiente. Cobra antes de finalizar.', 'saldo_pendiente' => $saldo], 422));
                Gate::forUser($actor)->authorize('condonar', $visita);
                if (!$motivo || mb_strlen(trim($motivo)) < 5) throw ValidationException::withMessages(['motivo' => 'Indica el motivo de la condonación (al menos 5 caracteres).']);
                app(RegistrarCondonacion::class)->ejecutar($actor, $visita, $saldo, $motivo);
            }
            $visita->update(['estado' => 'completado', 'fecha_salida' => now()]);
            foreach ($visita->llaves()->lockForUpdate()->get() as $llave) {
                $otraVisita = $llave->visitasConLlave()->where('visitas.id', '!=', $visita->id)->where('visitas.estado', 'activo')->exists();
                if (!$otraVisita && $llave->estado === 'en uso') $llave->update(['estado' => 'disponible']);
            }
            return $visita;
        });
    }
}
