<?php

namespace App\Http\Controllers\Api;

use App\Actions\Usuarios\GestionarTrabajadores;
use App\Http\Controllers\Controller;
use App\Http\Requests\Usuarios\AccionCriticaUsuarioRequest;
use App\Http\Requests\Usuarios\GuardarUsuarioRequest;
use App\Http\Resources\UsuarioResource;
use App\Models\User;
use Illuminate\Http\Request;

class UserController extends Controller
{
    public function __construct(private GestionarTrabajadores $gestion) {}

    public function index(Request $request)
    {
        $this->authorize('usuarios.ver');
        return response()->json(User::withTrashed()->with('permisosAdicionales')->orderBy('name')->get()->map(fn (User $usuario) => (new UsuarioResource($usuario))->resolve($request)));
    }

    public function store(GuardarUsuarioRequest $request)
    {
        $usuario = $this->gestion->crear($request->user(), $request->validated());
        return response()->json(['message' => 'Usuario creado.', 'user' => (new UsuarioResource($usuario))->resolve($request)], 201);
    }

    public function update(GuardarUsuarioRequest $request, int $id)
    {
        $usuario = $this->gestion->actualizar($request->user(), $id, $request->validated());
        return response()->json(['message' => 'Usuario actualizado.', 'user' => (new UsuarioResource($usuario))->resolve($request)]);
    }

    public function destroy(AccionCriticaUsuarioRequest $request, int $id)
    {
        $this->gestion->desactivar($request->user(), $id, $request->validated());
        return response()->json(['message' => 'Usuario desactivado. Su historial se conserva.']);
    }

    public function restaurar(AccionCriticaUsuarioRequest $request, int $id)
    {
        $usuario = $this->gestion->reactivar($request->user(), $id, $request->validated());
        return response()->json(['message' => 'Usuario reactivado sin recuperar su sesión anterior.', 'user' => (new UsuarioResource($usuario))->resolve($request)]);
    }
}
