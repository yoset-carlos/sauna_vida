<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VentaDetalle extends Model
{
    // Los costos internos solo se exponen mediante Resources autorizados.
    protected $hidden = ['costo_unitario'];

    use HasFactory;

    protected $fillable = [
        'venta_id',
        'producto_id',
        'cantidad',
        'precio_unitario',
        // Costo congelado al momento de vender: si se recalculara con el costo vigente,
        // la utilidad de un periodo ya cerrado cambiaria al subir el proveedor.
        'costo_unitario',
        'subtotal',
    ];

    public function venta()
    {
        return $this->belongsTo(Venta::class);
    }

    public function producto()
    {
        return $this->belongsTo(Producto::class);
    }
}
