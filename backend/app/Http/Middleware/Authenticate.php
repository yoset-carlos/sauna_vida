<?php

namespace App\Http\Middleware;

use Illuminate\Auth\Middleware\Authenticate as Middleware;
use Illuminate\Http\Request;

class Authenticate extends Middleware
{
    /**
     * Todo el proyecto es una API: no hay vistas Blade y routes/web.php no se usa, asi
     * que no existe ninguna ruta llamada 'login' a la que redirigir. Devolver esa ruta
     * para las peticiones sin `Accept: application/json` provocaba un 500
     * (RouteNotFoundException) con la traza completa, en vez de un 401 limpio.
     */
    protected function redirectTo(Request $request): ?string
    {
        return null;
    }
}
