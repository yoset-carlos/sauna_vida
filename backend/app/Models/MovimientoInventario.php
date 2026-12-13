<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Kardex: una fila por cada entrada o salida de existencias.
 *
 * `cantidad` lleva signo (+ entrada, - salida), asi que SUM(cantidad) de un producto
 * reconstruye su stock. Solo lo escribe InventarioCostoService; ningun controlador debe
 * crear filas aqui por su cuenta, porque el saldo y el costo promedio se actualizan en el
 * mismo bloqueo.
 */
class MovimientoInventario extends Model
{
    // Los costos internos solo se exponen mediante Resources autorizados.
    protected $hidden = ['costo_unitario'];

    use HasFactory;

    protected $table = 'movimientos_inventario';

    /** Entradas de mercaderia: son las unicas que mueven el costo promedio. */
    public const TIPOS_ENTRADA = ['compra', 'devolucion', 'inicial'];

    /** Salidas: consumen stock al costo vigente, sin alterar el promedio. */
    public const TIPOS_SALIDA = ['venta', 'consumo', 'merma'];

    protected $fillable = [
        'producto_id',
        'tipo',
        'cantidad',
        'costo_unitario',
        'stock_resultante',
        'referencia_tipo',
        'referencia_id',
        'usuario_id',
        'motivo',
    ];

    protected $casts = [
        'cantidad' => 'integer',
        'stock_resultante' => 'integer',
        'costo_unitario' => 'decimal:4',
    ];

    public function producto()
    {
        return $this->belongsTo(Producto::class);
    }

    public function usuario()
    {
        return $this->belongsTo(User::class, 'usuario_id')->withTrashed();
    }

    /** Valor del movimiento al costo con el que se registro. */
    public function valorizado(): float
    {
        return abs($this->cantidad) * (float) ($this->costo_unitario ?? 0);
    }
}
