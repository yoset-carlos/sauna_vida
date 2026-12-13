<?php

namespace App\Authorization;

use App\Models\User;
use Illuminate\Support\Facades\DB;

final class AuditoriaPermisos
{
    /** Campos permitidos; jamás serializar el cuerpo de la petición. */
    public function estado(User $usuario): array
    {
        return [
            ...$usuario->only(['id', 'name', 'username', 'rol', 'deleted_at']),
            'permisos' => $usuario->permisosAdicionales()->orderBy('code')->pluck('code')->all(),
        ];
    }

    public function registrar(?int $actorId, int $destinoId, string $evento, ?array $antes, array $despues, string $motivo): void
    {
        DB::table('permission_audit_events')->insert([
            'actor_user_id' => $actorId, 'target_user_id' => $destinoId,
            'event_type' => $evento, 'before' => $antes === null ? null : json_encode($antes),
            'after' => json_encode($despues), 'reason' => $motivo, 'created_at' => now(),
        ]);
    }
}
