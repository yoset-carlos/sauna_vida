<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Servicio extends Model
{
    use HasFactory;

    protected $fillable = [
        'activo',
        'nombre',
        'descripcion',
        'precio',
        'control_tiempo',
        'duracion_minutos',
    ];
}
