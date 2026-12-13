<?php

namespace App\Http\Middleware;

use App\Services\SesionSeguraService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class VerificarSesionActiva
{
    public function __construct(private SesionSeguraService $sesiones) {}

    public function handle(Request $request, Closure $next): Response
    {
        // Las rutas de la SPA aceptan exclusivamente la sesión del guard web.
        $usuario = Auth::guard('web')->user();
        if (! $usuario || ! $request->hasSession() || ! $this->sesiones->vigente($usuario->id, $request->session()->getId())) {
            return response()->json(['message' => 'La sesión ha vencido o fue revocada.'], 401);
        }

        return $next($request);
    }
}
