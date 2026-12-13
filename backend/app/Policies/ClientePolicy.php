<?php

namespace App\Policies;

use App\Models\Cliente;
use App\Models\User;

class ClientePolicy
{
    public function verHistorial(User $usuario, Cliente $cliente): bool { return $usuario->can('clientes.ver_historial'); }
    public function actualizar(User $usuario, Cliente $cliente): bool { return $usuario->can('clientes.editar'); }
    public function desactivar(User $usuario, Cliente $cliente): bool { return $usuario->can('clientes.desactivar'); }
    public function reactivar(User $usuario, Cliente $cliente): bool { return $usuario->can('clientes.reactivar'); }
}
