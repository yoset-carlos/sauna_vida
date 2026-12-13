<?php

namespace App\Authorization;

use App\Enums\RolUsuario;
use App\Models\User;

final class PermisosEfectivos
{
    public function __construct(private CatalogoPermisos $catalogo) {}

    /** La relación se carga una sola vez por instancia de usuario y solicitud.
     * @return list<string>
     */
    public function para(User $usuario): array
    {
        if ($usuario->trashed()) return [];
        $rol = RolUsuario::normalizar($usuario->rol);
        if ($rol === RolUsuario::Administrador) return $this->catalogo->codigos();
        if ($rol !== RolUsuario::Recepcionista) return [];
        $usuario->loadMissing('permisosAdicionales');
        $extras = $usuario->permisosAdicionales->where('delegable', true)->pluck('code')->all();
        return array_values(array_unique(array_merge(
            $this->catalogo->codigos('base'),
            array_intersect($extras, $this->catalogo->codigos('adicional'))
        )));
    }

    public function permite(User $usuario, string $codigo): bool
    {
        return $this->catalogo->conocido($codigo) && in_array($codigo, $this->para($usuario), true);
    }
}
