<?php

namespace App\Policies;

use App\Models\Producto;
use App\Models\User;

class ProductoPolicy
{
    public function crear(User $usuario): bool { return $usuario->can('productos.crear'); }
    public function actualizar(User $usuario, Producto $producto): bool { return $usuario->can('productos.editar'); }
    public function desactivar(User $usuario, Producto $producto): bool { return $usuario->can('productos.desactivar'); }
    public function reactivar(User $usuario, Producto $producto): bool { return $usuario->can('productos.reactivar'); }
    public function convertir(User $usuario, Producto $producto): bool { return $usuario->can('productos.convertir'); }
}
