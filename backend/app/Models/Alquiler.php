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
