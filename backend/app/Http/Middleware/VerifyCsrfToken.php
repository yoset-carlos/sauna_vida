<?php

namespace App\Http\Middleware;

use Illuminate\Foundation\Http\Middleware\PreventRequestForgery as Middleware;

class VerifyCsrfToken extends Middleware
{
    protected $except = [];

    /**
     * S04 / S06 (D06-CA04): en Laravel 13 PreventRequestForgery omite por defecto la
     * comprobación criptográfica del token cuando recibe `Sec-Fetch-Site: same-origin`.
     * Sauna Vida exige validación explícita del token CSRF de sesión en toda mutación
     * (y rechazar tokens ausentes o inválidos con 419 sin depender de cabeceras de origen).
     */
    protected function hasValidOrigin($request): bool
    {
        return false;
    }

    protected function addCookieToResponse($request, $response)
    {
        return IniciarSesionSpa::debeEmitirCookie() ? parent::addCookieToResponse($request, $response) : $response;
    }
}
