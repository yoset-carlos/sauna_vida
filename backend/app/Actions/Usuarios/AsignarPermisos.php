<?php

namespace App\Actions\Usuarios;

use App\Authorization\CatalogoPermisos;
use App\Models\User;
use App\Services\SesionSeguraService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class AsignarPermisos
{
    /** Ejecutar dentro del bloqueo administrativo y la transacción de gestión. */
    public function ejecutar(User $actor, User $usuario, array $codigos): void
    {
        $permitidos = app(CatalogoPermisos::class)->codigos('adicional');
        if (array_diff($codigos, $permitidos) || count($codigos) !== count(array_unique($codigos))) {
            throw ValidationException::withMessages(['permisos' => 'Solo se pueden asignar permisos adicionales conocidos y sin repetir.']);
        }
        $antes = $usuario->permisosAdicionales()->pluck('code')->sort()->values()->all();
        sort($codigos);
        $filas = DB::table('permissions')->whereIn('code', $codigos)->get();
        if ($filas->count() !== count($codigos)) throw new \RuntimeException('El catálogo de MySQL requiere sincronización.');
        $asignaciones = [];
        foreach ($filas as $permiso) $asignaciones[$permiso->id] = ['granted_by' => $actor->id, 'granted_at' => now()];
        $usuario->permisosAdicionales()->sync($asignaciones);
        $usuario->unsetRelation('permisosAdicionales');
        if ($antes !== $codigos) app(SesionSeguraService::class)->revocar($usuario->id, $actor->id, 'cambio de permisos');
    }
}
