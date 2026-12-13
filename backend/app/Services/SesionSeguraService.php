<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class SesionSeguraService
{
    public function duracion(): int
    {
        $duracion = config('sesiones.duracion');
        $aviso = config('sesiones.aviso');
        if (! ctype_digit((string) $duracion) || ! ctype_digit((string) $aviso) || (int) $duracion < 1 || (int) $aviso < 1 || (int) $aviso >= (int) $duracion) {
            throw new \RuntimeException('La configuración de sesiones no es válida.');
        }

        return (int) $duracion;
    }

    public function iniciar(User $usuario, string $contrasena, string $identificador, ?string $anterior = null): array
    {
        return DB::transaction(function () use ($usuario, $contrasena, $identificador, $anterior) {
            $actual = User::whereKey($usuario->id)->lockForUpdate()->first();
            if (! $actual || $actual->username !== $usuario->username || ! Hash::check($contrasena, $actual->password)) {
                throw ValidationException::withMessages(['username' => ['Las credenciales son incorrectas.']]);
            }
            if ($anterior !== null && ! $this->vigente($actual->id, $anterior)) {
                abort(401, 'La sesión ya no está vigente.');
            }
            $ahora = now();
            $vence = $ahora->copy()->addMinutes($this->duracion());
            if (DB::table('user_session_controls')->where('user_id', $actual->id)->whereNull('revoked_at')->exists()) {
                DB::table('auth_session_events')->insert(['user_id' => $actual->id, 'actor_user_id' => $actual->id, 'event_type' => 'revocacion', 'reason' => $anterior === null ? 'nuevo inicio' : 'renovacion', 'created_at' => $ahora]);
            }
            DB::table('user_session_controls')->updateOrInsert(['user_id' => $actual->id], [
                'session_reference_hash' => hash('sha256', $identificador),
                'started_at' => $ahora,
                'expires_at' => $vence,
                'revoked_at' => null,
                'revocation_reason' => null,
                'updated_at' => $ahora,
                'created_at' => $ahora,
            ]);
            DB::table('auth_session_events')->insert(['user_id' => $actual->id, 'actor_user_id' => $actual->id, 'event_type' => $anterior === null ? 'inicio' : 'renovacion', 'created_at' => $ahora]);

            return $this->metadatos($actual->id);
        });
    }

    public function renovar(User $usuario, string $contrasena, string $anterior, string $identificador): array
    {
        return $this->iniciar($usuario, $contrasena, $identificador, $anterior);
    }

    public function vigente(int $usuarioId, string $identificador): bool
    {
        $control = DB::table('user_session_controls')->where('user_id', $usuarioId)->first();

        return User::whereKey($usuarioId)->exists() && $control && ! $control->revoked_at && now()->lt($control->expires_at)
            && hash_equals($control->session_reference_hash, hash('sha256', $identificador));
    }

    public function metadatos(int $usuarioId): array
    {
        $control = DB::table('user_session_controls')->where('user_id', $usuarioId)->first();

        return ['vence_en' => \Illuminate\Support\Carbon::parse($control->expires_at)->toISOString(), 'servidor_ahora' => now()->toISOString(), 'aviso_minutos' => (int) config('sesiones.aviso')];
    }

    public function revocar(int $usuarioId, ?int $actorId, string $motivo, ?string $identificador = null): bool
    {
        return DB::transaction(function () use ($usuarioId, $actorId, $motivo, $identificador) {
            User::withTrashed()->whereKey($usuarioId)->lockForUpdate()->firstOrFail();
            $consulta = DB::table('user_session_controls')->where('user_id', $usuarioId)->whereNull('revoked_at');
            if ($identificador !== null) {
                $consulta->where('session_reference_hash', hash('sha256', $identificador));
            }
            if (! $consulta->update(['revoked_at' => now(), 'revocation_reason' => $motivo, 'updated_at' => now()])) {
                return false;
            }
            DB::table('auth_session_events')->insert(['user_id' => $usuarioId, 'actor_user_id' => $actorId, 'event_type' => 'revocacion', 'reason' => $motivo, 'created_at' => now()]);

            return true;
        });
    }
}
