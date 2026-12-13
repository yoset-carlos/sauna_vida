<?php

namespace App\Policies;

use App\Models\Servicio;
use App\Models\User;

class ServicioPolicy
{
    public function crear(User $usuario): bool { return $usuario->can('servicios.crear'); }
    public function actualizar(User $usuario, Servicio $servicio): bool { return $usuario->can('servicios.editar'); }
    public function desactivar(User $usuario, Servicio $servicio): bool { return $usuario->can('servicios.desactivar'); }
    public function reactivar(User $usuario, Servicio $servicio): bool { return $usuario->can('servicios.reactivar'); }
    public function convertir(User $usuario, Servicio $servicio): bool { return $usuario->can('servicios.convertir'); }
}
