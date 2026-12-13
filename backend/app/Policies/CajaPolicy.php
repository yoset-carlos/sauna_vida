<?php

namespace App\Policies;

use App\Models\Caja;
use App\Models\User;

class CajaPolicy
{
    public function ver(User $usuario, Caja $caja): bool
    {
        return $usuario->can($caja->estado === 'abierta' ? 'caja.ver_resumen' : 'caja.ver_historial');
    }

    public function exportar(User $usuario, Caja $caja): bool
    {
        return $usuario->can('caja.exportar_reporte') && $this->ver($usuario, $caja);
    }
}
