<?php

namespace App\Http\Middleware;

use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken as Middleware;

class VerifyCsrfToken extends Middleware
{
    protected $except = [];

    protected function addCookieToResponse($request, $response)
    {
        return IniciarSesionSpa::debeEmitirCookie() ? parent::addCookieToResponse($request, $response) : $response;
    }
}
