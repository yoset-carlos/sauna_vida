<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReporteInventarioResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $usuario = $request->user();
        $datos = array_intersect_key($this->resource, array_flip(['rango', 'stock_status']));
        $costos = $usuario->can('reportes.ver_ganancias');
        if ($usuario->can('reportes.ver_ventas')) $datos['top_sellers'] = collect($this->resource['top_sellers'])->map(fn ($fila) => $costos ? $fila : array_intersect_key($fila, array_flip(['producto', 'vendidos', 'ingresos'])));
        if ($usuario->can('inventario.ver_kardex')) $datos['bajas'] = collect($this->resource['bajas'])->map(fn ($fila) => $costos ? $fila : array_intersect_key($fila, array_flip(['fecha', 'producto', 'motivo', 'cant', 'registro'])));
        if ($costos) $datos['total_perdida'] = $this->resource['total_perdida'];
        return $datos;
    }
}
