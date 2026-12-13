<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DashboardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $usuario = $request->user();
        $datos = array_intersect_key($this->resource, array_flip(['servicios_hoy', 'alertas_stock', 'clientes_activos', 'alertas_stock_detalle', 'servicios_breakdown', 'alquileres_resumen', 'llaves_pendientes', 'pedidos_pendientes', 'duchas_activas']));
        foreach ([
            'caja.ver_balance' => ['balance'],
            'caja.ver_resumen' => ['ingresos_caja_actual', 'egresos_caja_actual'],
            'reportes.ver_ventas' => ['grafico_categorias', 'ventas_productos_top', 'ventas_productos_all', 'ventas_productos_total'],
        ] as $permiso => $campos) if ($usuario->can($permiso)) $datos += array_intersect_key($this->resource, array_flip($campos));
        if ($usuario->can('reportes.ver_ingresos') || $usuario->can('reportes.ver_egresos')) {
            $datos['grafico_ingresos'] = collect($this->resource['grafico_ingresos'])->map(function ($fila) use ($usuario) {
                if (!$usuario->can('reportes.ver_ingresos')) unset($fila['ingresos']);
                if (!$usuario->can('reportes.ver_egresos')) unset($fila['gastos']);
                return $fila;
            });
        }
        $datos['actividad_reciente'] = collect($this->resource['actividad_reciente'])->filter(fn ($fila) => match ($fila['tipo']) {
            'gasto' => $usuario->can('reportes.ver_egresos'),
            'pago' => $usuario->can('reportes.ver_ingresos'),
            default => true,
        })->values();
        return $datos;
    }
}
