<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Cliente extends Model
{
    use HasFactory;

    protected $fillable = [
        'nombre',
        'dni',
        'telefono',
        'estado',
    ];

    public function pagos()
    {
        return $this->hasMany(Pago::class);
    }

    public function alquileres()
    {
        return $this->hasMany(Alquiler::class);
    }

}
