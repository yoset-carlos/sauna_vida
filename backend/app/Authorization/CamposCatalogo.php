<?php

namespace App\Authorization;

use App\Models\Producto;
use App\Models\Servicio;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

final class CamposCatalogo
{
    public function crear(User $usuario, array $datos): void
    {
        $servicio = ($datos['tipo'] ?? '') === 'servicio';
        Gate::forUser($usuario)->authorize('crear', $servicio ? Servicio::class : Producto::class);
        if (!$servicio && (int) ($datos['stock_inicial'] ?? 0) > 0) Gate::forUser($usuario)->authorize('inventario.ajustar_stock');
        $this->protegerCosto($usuario, $datos);
    }

    public function actualizar(User $usuario, Producto|Servicio $item, array $datos): void
    {
        Gate::forUser($usuario)->authorize('actualizar', $item);
        $modulo = $item instanceof Servicio ? 'servicios' : 'productos';
        if (isset($datos['precio']) && round((float) $datos['precio'], 2) !== round((float) $item->precio, 2)) Gate::forUser($usuario)->authorize($modulo.'.modificar_precio');
        if ($item instanceof Producto && isset($datos['stock_actual']) && (int) $datos['stock_actual'] !== (int) $item->inventario?->stock_actual) Gate::forUser($usuario)->authorize('inventario.ajustar_stock');
        $this->protegerCosto($usuario, $datos);
    }

    private function protegerCosto(User $usuario, array $datos): void
    {
        if (array_key_exists('costo_unitario', $datos) && $datos['costo_unitario'] !== null) Gate::forUser($usuario)->authorize('inventario.gestionar_costos');
    }
}
