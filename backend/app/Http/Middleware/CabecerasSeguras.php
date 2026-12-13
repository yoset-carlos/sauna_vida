<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class CabecerasSeguras
{
    public function handle(Request $request, Closure $next)
    {
        $respuesta = $next($request);
        $respuesta->headers->set('Cache-Control', 'no-store, private');
        $respuesta->headers->set('X-Content-Type-Options', 'nosniff');
        $respuesta->headers->set('Referrer-Policy', 'same-origin');
        // Etapa de observación: no aplicar CSP estricta sin revisar el navegador.
        $respuesta->headers->set('Content-Security-Policy-Report-Only', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'self'");

        return $respuesta;
    }
}
