<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ConsumoVisita extends Model
{
    // Los costos internos solo se exponen mediante Resources autorizados.
    protected $hidden = ['costo_unitario'];

    use HasFactory;

    protected $table = 'consumos_visitas';

    protected $fillable = [
        'visita_id',
        'producto_id',
        'servicio_id',
        'cantidad',
        'precio_unitario',
        // Costo congelado al cargarlo a la cuenta, igual que en VentaDetalle.
        'costo_unitario',
        'subtotal',
        'descripcion',
        'estado',
        'inicio_tiempo',
    ];

    protected $casts = [
        'inicio_tiempo' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope('vigentes', fn ($consulta) => $consulta->whereNull('consumos_visitas.anulado_at'));
    }

    public function visita()
    {
        return $this->belongsTo(Visita::class);
    }

    public function producto()
    {
        return $this->belongsTo(Producto::class);
    }

    public function servicio()
    {
        return $this->belongsTo(Servicio::class);
    }
}
