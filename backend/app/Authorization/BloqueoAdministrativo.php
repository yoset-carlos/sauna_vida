<?php

namespace App\Authorization;

use App\Models\User;
use App\Services\SesionSeguraService;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class BloqueoAdministrativo
{
    public function ejecutar(User $actor, ?int $destinoId, string $capacidad, Closure $operacion): mixed
    {
        return DB::transaction(function () use ($actor, $destinoId, $capacidad, $operacion) {
            if (!DB::table('authorization_locks')->where('name', 'administradores')->lockForUpdate()->first()) throw new \RuntimeException('Falta inicializar el bloqueo de autorización.');
            $ids = array_values(array_unique(array_filter([$actor->id, $destinoId])));
            $usuarios = User::withTrashed()->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $actual = $usuarios->get($actor->id);
            abort_unless($actual && !$actual->trashed(), 403, 'El responsable ya no tiene acceso.');
            Gate::forUser($actual)->authorize($capacidad);
            if (request()->hasSession()) {
                abort_unless(app(SesionSeguraService::class)->vigente($actual->id, request()->session()->getId()), 401, 'Verifica nuevamente tu sesión.');
            }
            $destino = $destinoId ? $usuarios->get($destinoId) : null;
            if ($destinoId && !$destino) abort(404);
            return $operacion($actual, $destino);
        });
    }
}
