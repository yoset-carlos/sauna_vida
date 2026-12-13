<?php

namespace App\Observers;

use App\Models\User;
use App\Services\SesionSeguraService;

class ObservadorUsuario
{
    public function updated(User $usuario): void
    {
        if ($usuario->wasChanged(['username', 'password', 'rol', 'permisos'])) {
            app(SesionSeguraService::class)->revocar($usuario->id, auth('web')->id(), 'cambio sensible');
        }
    }

    public function deleted(User $usuario): void
    {
        if (! $usuario->isForceDeleting()) {
            app(SesionSeguraService::class)->revocar($usuario->id, auth('web')->id(), 'baja');
        }
    }
}
