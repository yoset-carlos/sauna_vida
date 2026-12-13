<?php

namespace App\Http\Middleware;

use Illuminate\Contracts\Session\Session;
use Illuminate\Session\Middleware\StartSession;
use Symfony\Component\HttpFoundation\Response;

class IniciarSesionSpa extends StartSession
{
    protected function addCookieToResponse(Response $response, Session $session)
    {
        // Una consulta antigua no debe sobrescribir la cookie de un login nuevo.
        // La actividad ordinaria tampoco renueva el límite absoluto.
        if (self::debeEmitirCookie()) {
            parent::addCookieToResponse($response, $session);
        }
    }

    public static function debeEmitirCookie(): bool
    {
        $accion = request()->route()?->getActionName();
        $permitidas = [
            \App\Http\Controllers\Api\AuthController::class.'@login',
            \App\Http\Controllers\Api\AuthController::class.'@renovar',
            \App\Http\Controllers\Api\AuthController::class.'@logout',
            \Laravel\Sanctum\Http\Controllers\CsrfCookieController::class.'@show',
        ];

        return in_array($accion, $permitidas, true);
    }
}
