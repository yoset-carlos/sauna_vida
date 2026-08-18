<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Una corrección aplicada a un cobro ya registrado.
 *
 * Es un asiento de auditoría: se escribe una vez y no se toca más. No hay endpoint de
 * edición ni de borrado a propósito — si una corrección estuvo mal, se corrige otra vez
 * y quedan las dos, igual que en el kardex.
 */
class CorreccionCaja extends Model
{
    use HasFactory;

    protected $table = 'correcciones_caja';

    protected $fillable = [
        'caja_id',
        'origen_tipo',
        'origen_id',
        'usuario_id',
        'monto_antes',
        'monto_despues',
        'delta',
        'medio_pago_delta',
        'motivo',
        'detalle',
    ];

    protected $casts = [
        'detalle' => 'array',
        'monto_antes' => 'decimal:2',
        'monto_despues' => 'decimal:2',
        'delta' => 'decimal:2',
    ];

    public function caja()
    {
        return $this->belongsTo(Caja::class);
    }

    public function usuario()
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }
}
