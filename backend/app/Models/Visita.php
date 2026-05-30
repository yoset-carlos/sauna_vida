<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Visita extends Model
{
    use HasFactory;

    protected $fillable = [
        'cliente_id',
        'caja_id',
        'fecha_entrada',
        'fecha_salida',
        'estado',
        'cantidad_adultos',
        'cantidad_ninos',
        'is_invitado',
    ];

    protected $appends = ['total_personas'];

    protected $casts = [
        'cantidad_adultos' => 'integer',
        'cantidad_ninos' => 'integer',
        'is_invitado' => 'boolean',
    ];

    public function cliente()
    {
        return $this->belongsTo(Cliente::class);
    }

    public function llaves()
    {
        return $this->belongsToMany(Llave::class, 'llave_visita')->withTimestamps();
    }

    public function caja()
    {
        return $this->belongsTo(Caja::class);
    }

    public function pagos()
    {
        return $this->hasMany(Pago::class);
    }

    public function alquileres()
    {
        return $this->hasMany(Alquiler::class);
    }

    public function consumos()
    {
        return $this->hasMany(ConsumoVisita::class);
    }

    public function getTotalPersonasAttribute()
    {
        return ($this->cantidad_adultos ?? 0) + ($this->cantidad_ninos ?? 0);
    }
}
