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
        'desglose_efectivo',
        'diferencia',
        'observaciones',
    ];

    /**
     * Solo se castea el desglose del conteo, a proposito.
     *
     * Este modelo no tenia $casts en absoluto: ReporteController serializa
     * `fecha_apertura` como cadena cruda y el frontend hace `new Date(...)` y
     * `parseFloat(monto_inicial)` sobre lo que recibe. Castear fechas o decimales
     * aqui cambiaria ese formato y con el lo que imprimen las actas.
     */
    protected $casts = [
        'desglose_efectivo' => 'array',
    ];

    /**
     * withTrashed: si el cajero fue dado de baja, su nombre debe seguir apareciendo
     * en los cierres y reportes históricos de esta caja.
     */
    public function user()
    {
        return $this->belongsTo(User::class)->withTrashed();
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
