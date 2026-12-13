<?php

namespace App\Exceptions;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Exceptions\Handler as ExceptionHandler;
use Illuminate\Http\Request;
use Throwable;

class Handler extends ExceptionHandler
{

    /**
     * Este proyecto es una API pura: no hay vistas Blade, routes/web.php no se usa y no
     * existe ninguna ruta llamada 'login'.
     *
     * El comportamiento de Laravel para una petición sin autenticar es
     * `redirect()->guest($exception->redirectTo() ?? route('login'))` cuando
     * `expectsJson()` es falso, así que cualquier cliente que no enviara
     * `Accept: application/json` —la página de emergencia, un script de diagnóstico,
     * curl, un monitor— recibía un 500 con la traza completa (RouteNotFoundException)
     * en vez de un 401 limpio. Devolver null en Authenticate::redirectTo() no bastaba:
     * el `??` de arriba seguía llegando a route('login').
     */
    protected function unauthenticated($request, AuthenticationException $exception)
    {
        return response()->json(['message' => $exception->getMessage()], 401);
    }

    /** Por la misma razón: los errores de validación siempre se responden en JSON. */
    protected function shouldReturnJson($request, Throwable $e): bool
    {
        return true;
    }

    /**
     * En producción nunca se devuelve el detalle interno de un error, aunque el .env
     * tenga APP_DEBUG=true.
     *
     * Con APP_DEBUG activo, Laravel responde a cualquier fallo con la ruta absoluta de
     * los archivos del servidor, la versión del framework y la consulta SQL completa
     * —con los datos reales que llevaba dentro—. Basta con provocar un error desde el
     * navegador para leer todo eso.
     *
     * El .env de producción no está versionado, así que no hay forma de garantizar desde
     * el repositorio que APP_DEBUG esté en false. Esta comprobación lo cierra por código:
     * si APP_ENV es 'production', el cliente recibe un mensaje genérico y el detalle se
     * queda en storage/logs/laravel.log, que es donde tiene que estar.
     *
     * En local (APP_ENV=local) no cambia nada: se siguen viendo las trazas completas.
     */
    public function render($request, Throwable $e)
    {
        $respuesta = parent::render($request, $e);

        if (! app()->environment('production')) {
            return $respuesta;
        }

        $codigo = $respuesta->getStatusCode();

        // Los 4xx son respuestas de negocio (validación, permisos, no encontrado) y sus
        // mensajes están escritos para que el cajero los entienda: se dejan pasar.
        if ($codigo < 500) {
            return $respuesta;
        }

        return response()->json([
            'message' => 'Ocurrió un error en el servidor. Si se repite, avisa al administrador.',
        ], $codigo);
    }

    /**
     * The list of the inputs that are never flashed to the session on validation exceptions.
     *
     * @var array<int, string>
     */
    protected $dontFlash = [
        'current_password',
        'password',
        'password_confirmation',
        'confirmacion_password',
    ];

    /**
     * Register the exception handling callbacks for the application.
     */
    public function register(): void
    {
        $this->reportable(function (Throwable $e) {
            //
        });
    }
}
