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
        $modulo = $item instanceof Servicio ? 'servicios' : 'productos';
        $cambiaPrecio = isset($datos['precio']) && round((float) $datos['precio'], 2) !== round((float) $item->precio, 2);
        $cambiaStock = $item instanceof Producto && isset($datos['stock_actual']) && (int) $datos['stock_actual'] !== (int) $item->inventario?->stock_actual;

        $camposMeta = $item instanceof Servicio
            ? ['nombre', 'descripcion', 'duracion_minutos', 'control_tiempo']
            : ['nombre', 'descripcion', 'categoria', 'stock_minimo', 'unidades_por_paquete', 'es_alquiler', 'requiere_preparacion'];

        $cambiaMeta = false;
        foreach ($camposMeta as $campo) {
            if (! array_key_exists($campo, $datos)) {
                continue;
            }
            $actual = $campo === 'stock_minimo' ? $item->inventario?->stock_minimo : $item->{$campo};
            if (is_bool($actual) || in_array($campo, ['control_tiempo', 'es_alquiler', 'requiere_preparacion'], true)) {
                if ((bool) $datos[$campo] !== (bool) $actual) {
                    $cambiaMeta = true;
                }
            } elseif (is_numeric($actual) && is_numeric($datos[$campo])) {
                if ((float) $datos[$campo] !== (float) $actual) {
                    $cambiaMeta = true;
                }
            } elseif (trim((string) $datos[$campo]) !== trim((string) ($actual ?? ''))) {
                $cambiaMeta = true;
            }
        }

        if ($cambiaMeta || (! $cambiaPrecio && ! $cambiaStock)) {
            Gate::forUser($usuario)->authorize('actualizar', $item);
        }
        if ($cambiaPrecio) {
            Gate::forUser($usuario)->authorize($modulo.'.modificar_precio');
        }
        if ($cambiaStock) {
            Gate::forUser($usuario)->authorize('inventario.ajustar_stock');
        }
        $this->protegerCosto($usuario, $datos, $item);
    }

    private function protegerCosto(User $usuario, array $datos, Producto|Servicio|null $item = null): void
    {
        if (! array_key_exists('costo_unitario', $datos)) {
            return;
        }
        $costoActual = $item instanceof Producto ? $item->costo_unitario : null;
        $nuevoCosto = $datos['costo_unitario'];
        if ($nuevoCosto !== null && ($costoActual === null || round((float) $nuevoCosto, 4) !== round((float) $costoActual, 4))) {
            Gate::forUser($usuario)->authorize('inventario.gestionar_costos');
        } elseif ($nuevoCosto === null && $costoActual !== null) {
            Gate::forUser($usuario)->authorize('inventario.gestionar_costos');
        }
    }
}
