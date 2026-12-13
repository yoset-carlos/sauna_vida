<?php

namespace App\Policies;

use App\Models\Visita;
use App\Models\User;

class VisitaPolicy
{
    public function ver(User $usuario, Visita $visita): bool
    {
        return $usuario->can($visita->estado === 'activo' ? 'visitas.ver_activas' : 'clientes.ver_historial');
    }
    public function cancelar(User $usuario, Visita $visita): bool { return $usuario->can('visitas.cancelar'); }
    public function condonar(User $usuario, Visita $visita): bool { return $usuario->can('visitas.condonar_saldo'); }
}
