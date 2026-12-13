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
        // Quien registro el movimiento. Antes no existia y la interfaz atribuia todos los
        // movimientos manuales al usuario que habia ABIERTO el turno, asi que un reajuste
        // hecho por otra persona aparecia firmado por quien abrio la caja.
        'usuario_id',
        'correcciones_count',
        'pago_id',
        'venta_id',
        // Marca los egresos que son compra de mercaderia. El reporte de ganancias los
        // excluye de los gastos operativos: ese dinero se convirtio en inventario y se
        // reconoce como costo recien cuando el producto se vende, no al pagarlo.
        'compra_id',
        'monto',
        'tipo',
        'descripcion',
        'medio_pago',
        'monto_efectivo',
        'monto_yape',
        'motivo_ajuste',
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
