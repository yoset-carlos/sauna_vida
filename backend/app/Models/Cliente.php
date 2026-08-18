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

    /**
     * ClienteController la usa en withCount('visitas'), with(['visitas.pagos']) y
     * whereHas('visitas'). Faltaba desde el primer commit, asi que GET /clientes y
     * GET /clientes/{id} respondian 500 con "Call to undefined method visitas()".
     */
    public function visitas()
    {
        return $this->hasMany(Visita::class);
    }

    public function pagos()
    {
        return $this->hasMany(Pago::class);
    }

    public function alquileres()
    {
        return $this->hasMany(Alquiler::class);
    }
}
