<?php

namespace App\Providers;

use App\Authorization\PermisosEfectivos;
use App\Enums\Permiso;
use App\Models\User;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;
use Illuminate\Support\Facades\Gate;

class AuthServiceProvider extends ServiceProvider
{
    protected $policies = [
        \App\Models\Caja::class => \App\Policies\CajaPolicy::class,
        \App\Models\Producto::class => \App\Policies\ProductoPolicy::class,
        \App\Models\Servicio::class => \App\Policies\ServicioPolicy::class,
        \App\Models\Visita::class => \App\Policies\VisitaPolicy::class,
        \App\Models\Cliente::class => \App\Policies\ClientePolicy::class,
    ];

    public function boot(): void
    {
        $this->registerPolicies();
        foreach (Permiso::cases() as $permiso) {
            Gate::define($permiso->value, fn (User $usuario): bool => app(PermisosEfectivos::class)->permite($usuario, $permiso->value));
        }
        // Sin Gate::before administrativo: no habilitar capacidades desconocidas
        // ni omitir las restricciones financieras de los recursos.
    }
}
