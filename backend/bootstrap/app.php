<?php

use App\Http\Middleware\Authenticate;
use App\Http\Middleware\CabecerasSeguras;
use App\Http\Middleware\EncryptCookies;
use App\Http\Middleware\IniciarSesionSpa;
use App\Http\Middleware\PreventRequestsDuringMaintenance;
use App\Http\Middleware\RedirectIfAuthenticated;
use App\Http\Middleware\TrimStrings;
use App\Http\Middleware\TrustProxies;
use App\Http\Middleware\ValidateSignature;
use App\Http\Middleware\VerificarRol;
use App\Http\Middleware\VerificarSesionActiva;
use App\Http\Middleware\VerifyCsrfToken;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Http\Middleware\ValidatePostSize;
use Illuminate\Http\Middleware\HandleCors;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: $_ENV['APP_BASE_PATH'] ?? dirname(__DIR__))
    ->withEvents(discover: false)
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        apiPrefix: 'api',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->use([
            CabecerasSeguras::class,
            TrustProxies::class,
            HandleCors::class,
            PreventRequestsDuringMaintenance::class,
            ValidatePostSize::class,
            TrimStrings::class,
            ConvertEmptyStringsToNull::class,
        ]);

        $middleware->web(replace: [
            \Illuminate\Cookie\Middleware\EncryptCookies::class => EncryptCookies::class,
            PreventRequestForgery::class => VerifyCsrfToken::class,
        ]);

        // La sesión SPA y la verificación CSRF estricta preceden al límite y a los bindings.
        $middleware->group('api', [
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            IniciarSesionSpa::class,
            VerifyCsrfToken::class,
            ThrottleRequests::class.':api',
            SubstituteBindings::class,
        ]);

        $middleware->alias([
            'auth' => Authenticate::class,
            'guest' => RedirectIfAuthenticated::class,
            'rol' => VerificarRol::class,
            'sesion.activa' => VerificarSesionActiva::class,
            'signed' => ValidateSignature::class,
        ]);
    })
    ->withExceptions(function (Exceptions $excepciones): void {
        $excepciones->dontFlash(['confirmacion_password']);
        $excepciones->shouldRenderJsonWhen(fn () => true);
        $excepciones->respond(function (Response $respuesta): Response {
            $codigo = $respuesta->getStatusCode();

            if (app()->environment('production') && $codigo >= 500) {
                return response()->json([
                    'message' => 'Ocurrió un error en el servidor. Si se repite, avisa al administrador.',
                ], $codigo);
            }

            return $respuesta;
        });
    })
    ->withSchedule(function (Schedule $horario): void {
        $horario->command('sesiones:limpiar')->hourly()->withoutOverlapping();
    })
    ->create();
