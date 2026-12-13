<?php

namespace App\Http\Resources;

use App\Models\Servicio;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductoResource extends JsonResource
{
    public const CAMPOS_PUBLICOS = ['id', 'nombre', 'descripcion', 'precio', 'unidades_por_paquete', 'categoria', 'requiere_preparacion', 'es_alquiler', 'created_at', 'updated_at'];

    public function toArray(Request $request): array
    {
        $servicio = $this->resource instanceof Servicio;
        $datos = $this->resource->only($servicio ? ['id', 'nombre', 'descripcion', 'precio', 'control_tiempo', 'duracion_minutos', 'created_at', 'updated_at'] : self::CAMPOS_PUBLICOS);
        $datos['tipo'] = $servicio ? 'servicio' : ($this->resource->esAlquiler() ? 'alquiler' : 'venta');
        $inventario = $this->resource->inventario;
        $datos['inventario'] = $servicio ? ['stock_actual' => 'N/A', 'stock_minimo' => 0]
            : $inventario?->only(['id', 'producto_id', 'stock_actual', 'stock_minimo']);
        if (!$servicio && $request->user()?->can('inventario.ver_costos')) $datos['costo_unitario'] = $this->resource->costo_unitario;
        $datos['activo'] = (bool) ($this->resource->getAttribute('activo') ?? true);
        return $datos;
    }
}
