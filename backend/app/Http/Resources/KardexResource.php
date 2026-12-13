<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class KardexResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $datos = [
            'id' => $this->id, 'fecha' => $this->created_at,
            'producto' => $this->producto?->nombre ?? 'Desactivado', 'producto_id' => $this->producto_id,
            'tipo' => $this->tipo, 'cantidad' => (int) $this->cantidad,
            'stock_resultante' => (int) $this->stock_resultante,
            'motivo' => $this->motivo, 'usuario' => $this->usuario?->name ?? '-',
        ];
        if ($request->user()->can('inventario.ver_kardex_valorizado')) {
            $datos['costo_unitario'] = $this->costo_unitario === null ? null : (float) $this->costo_unitario;
            $datos['valorizado'] = round($this->resource->valorizado(), 2);
        }
        return $datos;
    }
}
