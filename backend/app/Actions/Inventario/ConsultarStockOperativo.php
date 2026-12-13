<?php

namespace App\Actions\Inventario;

use App\Models\Producto;

final class ConsultarStockOperativo
{
    public function ejecutar(): array
    {
        $productos = Producto::select(['id', 'nombre', 'precio', 'categoria', 'es_alquiler', 'requiere_preparacion'])->with('inventario:id,producto_id,stock_actual,stock_minimo')->get();
        $venta = $productos->filter(fn ($producto) => !$producto->esAlquiler() && !$producto->requiere_preparacion);
        $alquiler = $productos->filter(fn ($producto) => $producto->esAlquiler());
        return [
            'valor_venta' => round($venta->sum(fn ($p) => max(0, (int) $p->inventario?->stock_actual) * (float) $p->precio), 2),
            'productos_venta' => $venta->count(),
            'unidades_ropero' => $alquiler->sum(fn ($p) => (int) $p->inventario?->stock_actual),
            'productos_alquiler' => $alquiler->count(),
            'en_alquiler' => (int) \App\Models\Alquiler::where('estado', 'en uso')->sum('cantidad'),
            'stock_bajo' => $productos->filter(fn ($p) => (int) $p->inventario?->stock_actual > 0 && (int) $p->inventario?->stock_actual <= (int) ($p->inventario?->stock_minimo ?? 5))->count(),
            'agotados' => $productos->filter(fn ($p) => (int) $p->inventario?->stock_actual <= 0)->count(),
            'fecha' => now()->translatedFormat('d F Y'),
        ];
    }
}
