<?php

namespace App\Actions\Visitas;

use App\Models\Llave;
use App\Models\User;
use App\Models\Visita;
use App\Services\AuditoriaOperativa;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class RegistrarSalidaParcial
{
    public function ejecutar(User $actor, int $visitaId, array $datos): Visita
    {
        Gate::forUser($actor)->authorize('visitas.finalizar');
        $operacionId = strtolower($datos['operacion_id']);
        $llavesIds = array_map('intval', $datos['llaves_ids'] ?? []);
        sort($llavesIds);
        if ($llavesIds !== []) {
            Gate::forUser($actor)->authorize('llaves.asignar');
        }
        $solicitud = [
            'adultos' => (int) $datos['adultos'],
            'ninos' => (int) $datos['ninos'],
            'llaves_ids' => $llavesIds,
        ];

        return DB::transaction(function () use ($actor, $visitaId, $operacionId, $solicitud, $llavesIds) {
            $visita = Visita::whereKey($visitaId)->lockForUpdate()->firstOrFail();
            $registrada = DB::table('operational_audit_events')
                ->where('resource_type', 'visita')->where('resource_id', $visitaId)
                ->where('event_type', 'salida_parcial')->where('after->operacion_id', $operacionId)
                ->value('after');
            if ($registrada !== null) {
                if ((json_decode($registrada, true)['solicitud'] ?? null) !== $solicitud) {
                    throw ValidationException::withMessages(['operacion_id' => 'Esta salida ya se registró con otros datos.']);
                }

                return $visita->load(['llaves', 'llavesDevueltas']);
            }

            if ($visita->estado !== 'activo') {
                throw ValidationException::withMessages(['visita' => 'La visita no está activa.']);
            }
            $antes = ['adultos_presentes' => $visita->adultos_presentes, 'ninos_presentes' => $visita->ninos_presentes];
            $adultosRestantes = $antes['adultos_presentes'] - $solicitud['adultos'];
            $ninosRestantes = $antes['ninos_presentes'] - $solicitud['ninos'];
            if ($solicitud['adultos'] + $solicitud['ninos'] === 0 || $adultosRestantes < 0 || $ninosRestantes < 0) {
                throw ValidationException::withMessages(['personas' => 'Indica cuántas personas presentes salen de la visita.']);
            }
            if ($adultosRestantes + $ninosRestantes === 0) {
                throw ValidationException::withMessages(['personas' => 'Para la última salida usa el cierre de la visita y concilia el saldo, las llaves y los alquileres.']);
            }

            $llaves = $this->bloquearLlavesDevueltas($visita, $llavesIds);
            $ahora = now();
            if ($llavesIds !== []) {
                DB::table('llave_visita')->where('visita_id', $visitaId)->whereIn('llave_id', $llavesIds)
                    ->whereNull('devuelta_at')->update(['devuelta_at' => $ahora, 'updated_at' => $ahora]);
                Llave::whereKey($llavesIds)->update(['estado' => 'disponible']);
            }

            $visita->forceFill([
                'adultos_salidos' => ($visita->adultos_salidos ?? 0) + $solicitud['adultos'],
                'ninos_salidos' => ($visita->ninos_salidos ?? 0) + $solicitud['ninos'],
            ])->save();

            app(AuditoriaOperativa::class)->registrar($actor, 'visita', $visitaId, 'salida_parcial', $antes, [
                'operacion_id' => $operacionId,
                'solicitud' => $solicitud,
                'adultos_presentes' => $adultosRestantes,
                'ninos_presentes' => $ninosRestantes,
                'llaves_devueltas' => $llaves,
            ], 'Salida parcial del grupo');

            return $visita->load(['llaves', 'llavesDevueltas']);
        }, 3);
    }

    private function bloquearLlavesDevueltas(Visita $visita, array $ids): array
    {
        if ($ids === []) {
            return [];
        }

        $llaves = Llave::whereKey($ids)->orderBy('id')->lockForUpdate()->get(['id', 'numero', 'estado']);
        $asignadas = $visita->llaves()->whereKey($ids)->pluck('llaves.id')->unique();
        $ocupadasPorOtraVisita = DB::table('llave_visita')
            ->join('visitas', 'visitas.id', '=', 'llave_visita.visita_id')
            ->whereIn('llave_visita.llave_id', $ids)->whereNull('llave_visita.devuelta_at')
            ->where('visitas.estado', 'activo')->where('visitas.id', '!=', $visita->id)
            ->exists();
        if ($llaves->count() !== count($ids) || $asignadas->count() !== count($ids)
            || $llaves->contains(fn (Llave $llave) => $llave->estado !== 'en uso') || $ocupadasPorOtraVisita) {
            throw ValidationException::withMessages(['llaves_ids' => 'Selecciona únicamente llaves en uso de esta visita que se hayan devuelto físicamente.']);
        }

        return $llaves->map(fn (Llave $llave) => $llave->only('id', 'numero'))->all();
    }
}
