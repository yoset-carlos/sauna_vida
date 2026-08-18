<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** Intentos fallidos consecutivos antes de bloquear, y cuánto dura el bloqueo. */
    private const INTENTOS_MAXIMOS = 6;

    private const BLOQUEO_SEGUNDOS = 60;

    /**
     * Login por `username` (la tabla `users` no tiene email).
     *
     * El freno a la fuerza bruta cuenta SOLO los intentos fallidos y se lleva por
     * usuario + IP, no por IP a secas. Un `throttle` de ruta contaría también los
     * accesos correctos, y en producción todas las terminales del local salen por la
     * misma IP: una tarde con movimiento dejaría a recepción entera fuera del sistema.
     *
     * Hace falta porque los tokens de Sanctum no expiran: una contraseña adivinada vale
     * para siempre.
     */
    public function login(Request $request)
    {
        $request->validate([
            'username' => 'required',
            'password' => 'required',
        ]);

        $clave = $this->claveDeIntentos($request);

        if (RateLimiter::tooManyAttempts($clave, self::INTENTOS_MAXIMOS)) {
            $segundos = RateLimiter::availableIn($clave);

            throw ValidationException::withMessages([
                'username' => ["Demasiados intentos fallidos. Vuelve a probar en {$segundos} segundos."],
            ])->status(429);
        }

        $user = User::where('username', $request->username)->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            RateLimiter::hit($clave, self::BLOQUEO_SEGUNDOS);

            throw ValidationException::withMessages([
                'username' => ['Las credenciales son incorrectas.'],
            ]);
        }

        // Entrar correctamente limpia el contador: quien sabe su clave nunca se bloquea.
        RateLimiter::clear($clave);

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'access_token' => $token,
            'token_type' => 'Bearer',
            'user' => $user
        ]);
    }

    private function claveDeIntentos(Request $request): string
    {
        return 'login:'.Str::lower((string) $request->input('username')).'|'.$request->ip();
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Sesión cerrada exitosamente'
        ]);
    }
}
