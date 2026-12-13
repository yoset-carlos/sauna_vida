<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

final class AuditoriaOperativa
{
    public function registrar(User $actor, string $tipo, int $id, string $evento, array $antes, array $despues, string $motivo): void
    {
        DB::table('operational_audit_events')->insert([
            'actor_user_id' => $actor->id, 'resource_type' => $tipo, 'resource_id' => $id,
            'event_type' => $evento, 'before' => json_encode($antes), 'after' => json_encode($despues),
            'reason' => $motivo, 'created_at' => now(),
        ]);
    }
}
