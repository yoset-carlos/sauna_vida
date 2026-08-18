<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Compra extends Model
{
    use HasFactory;

    protected $fillable = [
        'proveedor_id',
        'usuario_id',
        'fecha',
        'documento',
        'total',
        'pagado_de_caja',
        'observacion',
        'anulada_en',
    ];

    protected $casts = [
        'fecha' => 'date',
        'pagado_de_caja' => 'boolean',
        'anulada_en' => 'datetime',
    ];

    public function proveedor()
    {
        return $this->belongsTo(Proveedor::class);
    }

    public function usuario()
    {
        return $this->belongsTo(User::class, 'usuario_id')->withTrashed();
    }

    public function detalles()
    {
        return $this->hasMany(CompraDetalle::class);
    }

    /** El egreso de caja existe solo si se marco "pagado de caja" al registrarla. */
    public function movimientoCaja()
    {
        return $this->hasOne(MovimientoCaja::class);
    }

    public function estaAnulada(): bool
    {
        return $this->anulada_en !== null;
    }
}
