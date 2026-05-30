<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class MovimientoCaja extends Model
{
    use HasFactory;

    protected $table = 'movimientos_caja';

    protected $fillable = [
        'caja_id',
        'pago_id',
        'venta_id',
        'monto',
        'tipo',
        'descripcion',
        'medio_pago',
        'monto_efectivo',
        'monto_yape',
    ];

    public function caja()
    {
        return $this->belongsTo(Caja::class);
    }
}
