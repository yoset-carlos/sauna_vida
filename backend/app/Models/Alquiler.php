<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Alquiler extends Model
{
    use HasFactory;

    protected $table = 'alquileres';

    protected $fillable = [
        'cliente_id',
        'visita_id',
        'producto_id',
        'cantidad',
        'precio_unitario',
        // Lo que se cobra si el artículo se pierde. Va aparte de `precio_unitario` para
        // no borrar lo que se cobró por el alquiler.
        'multa',
        'estado',
    ];

    public function cliente()
    {
        return $this->belongsTo(Cliente::class);
    }

    public function visita()
    {
        return $this->belongsTo(Visita::class);
    }
    public function producto()
    {
        return $this->belongsTo(Producto::class);
    }
}
