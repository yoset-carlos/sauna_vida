<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules;

class UserController extends Controller
{
    private const ROLES = ['Administrador', 'Recepcionista'];

    /**
     * Laravel no trae traducciones al español en este proyecto y los mensajes salían
     * en inglés al cajero ("The username has already been taken").
     */
    private const MENSAJES = [
        'name.required' => 'El nombre es obligatorio.',
        'username.required' => 'El nombre de usuario es obligatorio.',
        'username.unique' => 'Ese nombre de usuario ya está en uso, elige otro.',
        'password.required' => 'La contraseña es obligatoria.',
        'password.confirmed' => 'Las dos contraseñas no coinciden.',
        'password.min' => 'La contraseña debe tener al menos 8 caracteres.',
        'rol.required' => 'Debes elegir un rol.',
        'rol.in' => 'El rol debe ser Administrador o Recepcionista.',
    ];

    /**
     * La gestión de usuarios es solo para administradores. El proyecto no tiene middleware
     * de roles, y sin esta comprobación cualquier recepcionista autenticado podría crearse
     * un administrador o dar de baja a sus compañeros llamando a la API directamente.
     */
    private function soloAdministrador(Request $request)
    {
        if (! $this->esAdministrador($request->user())) {
            abort(response()->json([
                'message' => 'Solo un Administrador puede gestionar usuarios.',
            ], 403));
        }
    }

    /**
     * Acepta 'Admin' como alias de 'Administrador', igual que el middleware VerificarRol.
     * Comparar con !== estricto dejaba al mismo usuario dentro de /compras y fuera de
     * /users, y ademas lo excluia del recuento del "ultimo administrador".
     */
    private function esAdministrador(?User $usuario): bool
    {
        $rol = strtolower(trim((string) $usuario?->rol));

        return in_array($rol, ['administrador', 'admin'], true);
    }

    /**
     * Listado. Incluye a los dados de baja para poder reactivarlos desde la interfaz.
     *
     * Era el unico metodo sin comprobacion de rol, asi que cualquier recepcionista
     * autenticada obtenia la nomina completa con los roles de cada uno.
     */
    public function index(Request $request)
    {
        $this->soloAdministrador($request);

        $users = User::withTrashed()->orderBy('name')->get();

        return response()->json($users);
    }

    public function store(Request $request)
    {
        $this->soloAdministrador($request);

        $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'username' => ['required', 'string', 'max:255', 'unique:users,username'],
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
            'rol' => ['required', 'string', 'in:'.implode(',', self::ROLES)],
        ], self::MENSAJES);

        // El modelo castea 'password' => 'hashed', así que no hay que hashear aquí.
        $user = User::create([
            'name' => $request->name,
            'username' => $request->username,
            'password' => $request->password,
            'rol' => $request->rol,
        ]);

        return response()->json([
            'message' => 'Usuario creado exitosamente',
            'user' => $user,
        ], 201);
    }

    public function update(Request $request, string $id)
    {
        return \Illuminate\Support\Facades\DB::transaction(function () use ($request, $id) {

            $this->soloAdministrador($request);

            $user = User::withTrashed()->lockForUpdate()->findOrFail($id);

            $rules = [
                'name' => ['sometimes', 'required', 'string', 'max:255'],
                // El unique ignora al propio usuario para poder guardar sin cambiar el username
                'username' => ['sometimes', 'required', 'string', 'max:255', 'unique:users,username,'.$id],
                'rol' => ['sometimes', 'required', 'string', 'in:'.implode(',', self::ROLES)],
            ];

            if ($request->has('password')) {
                $rules['password'] = ['required', 'confirmed', Rules\Password::defaults()];
            }

            $request->validate($rules, self::MENSAJES);

            // Quitarse a uno mismo el rol de administrador deja el sistema sin quien lo gestione
            $sePierdeElUltimoAdmin = $request->filled('rol')
                && $request->rol !== 'Administrador'
                && $this->esAdministrador($user)
                && $this->contarAdministradores($user->id) === 0;

            if ($sePierdeElUltimoAdmin) {
                return response()->json([
                    'message' => 'No puedes quitar el rol de Administrador: es el único que queda.',
                ], 422);
            }

            $data = $request->only(['name', 'username', 'rol']);
            if ($request->has('password')) {
                $data['password'] = $request->password;
            }

            $user->update($data);

            return response()->json([
                'message' => 'Usuario actualizado exitosamente',
                'user' => $user->fresh(),
            ]);

        });
    }

    /**
     * Da de baja al usuario. No borra la fila: las cajas, ventas e historial de precios
     * apuntan a ella, y un borrado real rompería esos registros.
     */
    public function destroy(Request $request, string $id)
    {
        return \Illuminate\Support\Facades\DB::transaction(function () use ($request, $id) {

            $this->soloAdministrador($request);

            $user = User::findOrFail($id);

            if ((int) $user->id === (int) $request->user()->id) {
                return response()->json([
                    'message' => 'No puedes darte de baja a ti mismo.',
                ], 422);
            }

            if ($this->esAdministrador($user) && $this->contarAdministradores($user->id) === 0) {
                return response()->json([
                    'message' => 'No puedes dar de baja al único Administrador del sistema.',
                ], 422);
            }

            $user->delete();

            // Sin tokens no puede seguir usando la sesión que tuviera abierta
            $user->tokens()->delete();

            return response()->json([
                'message' => 'Usuario desactivado. Su historial de cajas y ventas se conserva.',
            ]);

        });
    }

    /**
     * Vuelve a dar de alta a un usuario desactivado.
     */
    public function restaurar(Request $request, string $id)
    {
        return \Illuminate\Support\Facades\DB::transaction(function () use ($request, $id) {

            $this->soloAdministrador($request);

            $user = User::withTrashed()->lockForUpdate()->findOrFail($id);

            if (! $user->trashed()) {
                return response()->json([
                    'message' => 'Este usuario ya está activo.',
                ], 422);
            }

            $user->restore();

            return response()->json([
                'message' => 'Usuario reactivado exitosamente',
                'user' => $user->fresh(),
            ]);

        });
    }

    /**
     * Cuántos administradores activos quedarían sin contar al usuario indicado.
     *
     * Cuenta también el alias 'Admin': si no, un sistema con un 'Administrador' y varios
     * 'Admin' dejaría dar de baja al único que esta comprobación reconoce.
     */
    private function contarAdministradores(int $exceptoId): int
    {
        return User::whereRaw("LOWER(TRIM(rol)) IN ('administrador', 'admin')")
            ->where('id', '!=', $exceptoId)
            ->count();
    }
}
