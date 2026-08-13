<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Caja extends Model
{
    use HasFactory;

    protected $fillable = [
        'monto_inicial',
        'monto_final',
        'estado',
        'fecha_apertura',
        'fecha_cierre',
        'user_id',
        'saldo_fisico',
        'diferencia',
        'observaciones',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function movimientos()
    {
        return $this->hasMany(MovimientoCaja::class);
    }

    public function pagos()
    {
        return $this->hasMany(Pago::class);
    }
}
