<?php

namespace App\Actions\Inventario;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class ConsultarEstadoStock
{
    public function ejecutar(): Collection
    {
        return DB::table('productos')->join('inventario', 'productos.id', '=', 'inventario.producto_id')
            ->where('productos.requiere_preparacion', false)
            ->select('productos.nombre', 'inventario.stock_actual', 'inventario.stock_minimo')->get()
            ->map(fn ($fila) => ['producto' => $fila->nombre, 'actual' => $fila->stock_actual, 'minimo' => $fila->stock_minimo,
                'status' => $fila->stock_actual <= 0 ? 'AGOTADO' : ($fila->stock_actual <= $fila->stock_minimo ? 'REPONER' : 'OK')]);
    }
}
