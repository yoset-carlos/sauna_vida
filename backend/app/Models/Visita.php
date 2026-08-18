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
        // Quién registró el ingreso. La columna la añade
        // add_usuario_id_a_visitas; sin ella no había forma de atribuir una visita.
        'usuario_id',
        'fecha_entrada',
        'fecha_salida',
        'estado',
        'cantidad_adultos',
        'cantidad_ninos',
        'is_invitado',
    ];

    protected $appends = ['total_personas'];

    /**
     * `fecha_entrada` y `fecha_salida` se castean para poder compararlas como fechas.
     * CajaService distingue el pago inicial del pago de cuenta con
     * `abs($pago->created_at - $visita->fecha_entrada) < 60`, y sin el cast eso
     * comparaba una cadena contra un Carbon.
     */
    protected $casts = [
        'fecha_entrada' => 'datetime',
        'fecha_salida' => 'datetime',
        'cantidad_adultos' => 'integer',
        'cantidad_ninos' => 'integer',
        'is_invitado' => 'boolean',
    ];

    public function cliente()
    {
        return $this->belongsTo(Cliente::class);
    }

    /** El trabajador que registró el ingreso. */
    public function usuario()
    {
        return $this->belongsTo(User::class, 'usuario_id');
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
