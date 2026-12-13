<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if (!$this->app->runningInConsole() && $this->app->environment('production') && (config('session.driver') !== 'database' || !config('session.secure') || config('session.domain') !== null)) {
            throw new \RuntimeException('Producción requiere sesiones database y cookies Secure sin Domain. Revisa la configuración privada antes de activar.');
        }
        \App\Models\User::observe(\App\Observers\ObservadorUsuario::class);
        \Illuminate\Support\Carbon::serializeUsing(function ($carbon) {
            return $carbon->format('Y-m-d H:i:s');
        });
    }
}
