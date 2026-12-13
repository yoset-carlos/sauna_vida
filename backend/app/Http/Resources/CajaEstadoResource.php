<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CajaEstadoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $campos = ['id', 'estado', 'fecha_apertura', 'fecha_cierre'];
        if ($request->user()->can('caja.ver_balance')) $campos = [...$campos, 'monto_inicial', 'monto_final', 'saldo_fisico', 'diferencia'];
        return $this->resource->only($campos);
    }
}
