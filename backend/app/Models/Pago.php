<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Pago extends Model
{
    use HasFactory;

    protected $fillable = [
        'uuid',
        'cliente_id',
        'caja_id',
        'visita_id',
        'monto_total',
        'monto_efectivo',
        'monto_yape',
        'medio_pago',
        'estado',
        'motivo_anulacion',
        'usuario_anulador_id',
    ];

    public function cliente()
    {
        return $this->belongsTo(Cliente::class);
    }

    public function caja()
    {
        return $this->belongsTo(Caja::class);
    }

    public function visita()
    {
        return $this->belongsTo(Visita::class);
    }

    public function usuarioAnulador()
    {
        return $this->belongsTo(User::class, 'usuario_anulador_id');
    }
}
