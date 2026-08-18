<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Primer control de rol real del backend.
 *
 * Hasta ahora la verificación existía solo en React (`user.rol === 'Administrador'`
 * ocultaba la pestaña), así que cualquier usuario con un token válido podía llamar a
 * cualquier endpoint. Ocultar un botón no es una restricción. Los costos de compra y la
 * utilidad del negocio son datos que el dueño no comparte con recepción, así que sus
 * rutas necesitan una puerta que no dependa de la interfaz.
 *
 * Uso: Route::middleware('rol:Administrador')
 */
class VerificarRol
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $usuario = $request->user();

        if (! $usuario) {
            return response()->json(['message' => 'No autenticado.'], 401);
        }

        // Las bases antiguas guardaron 'Admin' donde el resto del código espera
        // 'Administrador'; se comparan sin distinguir mayúsculas y aceptando el alias.
        $rol = strtolower(trim((string) $usuario->rol));
        $permitidos = array_map('strtolower', $roles);

        if ($rol === 'admin') {
            $rol = 'administrador';
        }

        if (! in_array($rol, $permitidos, true)) {
            return response()->json([
                'message' => 'No tienes permiso para ver esta información. Consulta con el administrador.',
            ], 403);
        }

        return $next($request);
    }
}
