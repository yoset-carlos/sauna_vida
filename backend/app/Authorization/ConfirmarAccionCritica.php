<?php

namespace App\Authorization;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

final class ConfirmarAccionCritica
{
    public function verificar(User $actor, ?string $contrasena): void
    {
        $clave = 'confirmacion-administrativa:'.$actor->id.'|'.request()->ip();
        if (RateLimiter::tooManyAttempts($clave, 6)) abort(429, 'Demasiados intentos. Espera un minuto.');
        if (!$contrasena || !Hash::check($contrasena, $actor->password)) {
            RateLimiter::hit($clave, 60);
            throw ValidationException::withMessages(['confirmacion_password' => 'Confirma la acción con tu contraseña actual.']);
        }
        RateLimiter::clear($clave);
    }
}
