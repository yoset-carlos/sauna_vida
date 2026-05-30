<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Producto extends Model
{
    use HasFactory;

    protected $fillable = [
        'nombre',
        'descripcion',
        'precio',
        'categoria',
        'requiere_preparacion',
        'es_alquiler',
    ];

    protected $casts = [
        'requiere_preparacion' => 'boolean',
        'es_alquiler' => 'boolean',
    ];

    public function inventario()
    {
        return $this->hasOne(Inventario::class);
    }
}
