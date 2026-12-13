<?php

namespace App\Http\Controllers\Api;

use App\Authorization\AuditoriaPermisos;
use App\Authorization\CatalogoPermisos;
use App\Actions\Usuarios\GestionarTrabajadores;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class GestionarPermisosController extends Controller
{
    public function catalogo()
    {
        $this->authorize('usuarios.gestionar_permisos');
        return response()->json(['catalogo' => app(CatalogoPermisos::class)->todos()]);
    }

    public function consultar(int $id)
    {
        $this->authorize('usuarios.gestionar_permisos');
        $usuario = User::withTrashed()->findOrFail($id);
        return response()->json(['usuario' => $usuario->only(['id', 'name', 'username', 'rol', 'deleted_at']), 'permisos' => app(AuditoriaPermisos::class)->estado($usuario)['permisos']]);
    }

    public function actualizar(Request $request, int $id, GestionarTrabajadores $gestion)
    {
        $this->authorize('usuarios.gestionar_permisos');
        $datos = $request->validate([
            'permisos' => ['present', 'array'],
            'permisos.*' => ['string', 'distinct', Rule::in(app(CatalogoPermisos::class)->codigos('adicional'))],
            'motivo' => ['required', 'string', 'min:5', 'max:500'],
            'confirmacion_password' => ['required', 'string', 'max:4096'],
        ]);
        $gestion->actualizar($request->user(), $id, $datos);
        return response()->json(['message' => 'Permisos actualizados. El trabajador debe volver a ingresar.']);
    }

    public function historial(int $id)
    {
        $this->authorize('auditoria.ver_seguridad');
        User::withTrashed()->findOrFail($id);
        return response()->json(['eventos' => DB::table('permission_audit_events')->where('target_user_id', $id)->orderByDesc('id')->limit(100)->get()]);
    }
}
