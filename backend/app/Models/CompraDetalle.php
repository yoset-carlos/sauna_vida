<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Una linea de compra guarda las dos caras del mismo dato: la presentacion tal como la
 * facturo el proveedor (2 cajas de 24 a S/60) y su equivalente en unidades sueltas, que es
 * lo unico que el inventario sabe contar.
 */
class CompraDetalle extends Model
{
    use HasFactory;

    protected $fillable = [
        'compra_id',
        'producto_id',
        'presentacion',
        'unidades_por_paquete',
        'cantidad_paquetes',
        'precio_paquete',
        'cantidad_unidades',
        'costo_unitario',
        'subtotal',
    ];

    protected $casts = [
        'unidades_por_paquete' => 'integer',
        'cantidad_paquetes' => 'integer',
        'cantidad_unidades' => 'integer',
        'costo_unitario' => 'decimal:4',
    ];

    public function compra()
    {
        return $this->belongsTo(Compra::class);
    }

    public function producto()
    {
        return $this->belongsTo(Producto::class);
    }
}
