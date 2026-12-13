<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Producto extends Model
{
    // Los costos internos solo se exponen mediante Resources autorizados.
    protected $hidden = ['costo_unitario'];

    use HasFactory;

    protected $fillable = [
        'activo',
        'nombre',
        'descripcion',
        'precio',
        'costo_unitario',
        'unidades_por_paquete',
        'categoria',
        'requiere_preparacion',
        'es_alquiler',
    ];

    protected $casts = [
        'requiere_preparacion' => 'boolean',
        'es_alquiler' => 'boolean',
        'costo_unitario' => 'decimal:4',
    ];

    public function inventario()
    {
        return $this->hasOne(Inventario::class);
    }

    public function movimientosInventario()
    {
        return $this->hasMany(MovimientoInventario::class);
    }

    /**
     * Un producto sin costo cargado todavia no puede reportar ganancia. Se distingue de
     * uno que cuesta cero para no inventar un margen igual al precio de venta.
     */
    public function tieneCosto(): bool
    {
        return $this->costo_unitario !== null;
    }

    /** Ganancia por unidad, o null mientras no se sepa cuanto costo. */
    public function margenUnitario(): ?float
    {
        return $this->tieneCosto()
            ? (float) $this->precio - (float) $this->costo_unitario
            : null;
    }

    /**
     * Articulo de ropero: se presta y vuelve. `es_alquiler` es la columna booleana pensada
     * para esto; `categoria` es texto libre y nullable, y strcasecmp(null, ...) esta
     * deprecado desde PHP 8.1. Se sigue mirando la categoria para los productos antiguos
     * que solo la tienen.
     *
     * Vivia duplicado como metodo privado en ConsumoController y ClienteIngresoController.
     * Que un articulo sea de ropero decide si ademas hay que devolverlo y si se valoriza
     * como venta, asi que no puede depender de en que controlador se pregunte.
     */
    public function esAlquiler(): bool
    {
        return (bool) $this->es_alquiler
            || strcasecmp((string) $this->categoria, 'Alquiler') === 0;
    }
}
