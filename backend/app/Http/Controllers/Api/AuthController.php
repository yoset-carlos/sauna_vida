<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\SesionSeguraService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(private SesionSeguraService $sesiones) {}

    public function login(Request $request)
    {
        $request->validate(['username' => 'required|string', 'password' => 'required|string']);
        $clave = 'login:'.Str::lower($request->input('username')).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($clave, 6)) {
            throw ValidationException::withMessages(['username' => ['Demasiados intentos fallidos. Vuelve a probar en '.RateLimiter::availableIn($clave).' segundos.']])->status(429);
        }
        $usuario = User::where('username', $request->username)->first();
        if (! $usuario || ! Hash::check($request->password, $usuario->password)) {
            RateLimiter::hit($clave, 60);
            throw ValidationException::withMessages(['username' => ['Las credenciales son incorrectas.']]);
        }

        // Se regenera antes de registrar el hash de la nueva sesión, sin emitir Bearer.
        Auth::guard('web')->login($usuario);
        $request->session()->regenerate();
        $metadatos = $this->sesiones->iniciar($usuario, $request->password, $request->session()->getId());
        RateLimiter::clear($clave);

        return response()->json(['user' => $usuario->fresh()->only(['id', 'name', 'username', 'rol']), 'sesion' => $metadatos]);
    }

    public function renovar(Request $request)
    {
        $request->validate(['password' => 'required|string']);
        $usuario = Auth::guard('web')->user();
        $clave = 'renovar:'.$usuario->id.'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($clave, 6)) {
            abort(429, 'Demasiados intentos. Inténtalo nuevamente en un minuto.');
        }
        if (! Hash::check($request->password, $usuario->password)) {
            RateLimiter::hit($clave, 60);
            throw ValidationException::withMessages(['password' => ['La contraseña es incorrecta.']]);
        }
        $anterior = $request->session()->getId();
        $request->session()->regenerate();
        $metadatos = $this->sesiones->renovar($usuario, $request->password, $anterior, $request->session()->getId());
        RateLimiter::clear($clave);

        return response()->json(['user' => $usuario->fresh()->only(['id', 'name', 'username', 'rol']), 'sesion' => $metadatos]);
    }

    public function logout(Request $request)
    {
        $usuario = Auth::guard('web')->user();
        if ($usuario) {
            $this->sesiones->revocar($usuario->id, $usuario->id, 'cierre voluntario', $request->session()->getId());
        }
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Sesión cerrada exitosamente']);
    }

    public function cerrarRemota(Request $request, int $id)
    {
        abort_unless(in_array(strtolower(trim($request->user()->rol)), ['administrador', 'admin']), 403);
        $this->sesiones->revocar($id, $request->user()->id, 'cierre administrativo');

        return response()->json(['message' => 'Sesión revocada.']);
    }

    public function conciliacion(Request $request)
    {
        abort_unless(in_array(strtolower(trim($request->user()->rol)), ['administrador', 'admin']), 403);
        $request->validate(['visita_id' => 'required|integer|min:1']);

        return response()->json(['pagos' => \App\Models\Pago::where('visita_id', $request->integer('visita_id'))->get(['id', 'monto_total', 'medio_pago', 'created_at'])]);
    }

    public function operacion(Request $request)
    {
        $request->validate(['uuid' => 'required|uuid']);
        $pago = \App\Models\Pago::where('uuid', $request->uuid)->first();

        return response()->json(['registrado' => $pago !== null, 'pago' => $pago]);
    }
}
