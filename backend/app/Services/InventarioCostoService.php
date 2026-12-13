<?php

namespace App\Services;

use App\Models\Inventario;
use App\Models\MovimientoInventario;
use App\Models\Producto;
use Illuminate\Support\Facades\DB;

/**
 * Unica via para mover existencias y mantener el costo.
 *
 * Es a las existencias lo que CajaService es al dinero. Antes el stock se tocaba con
 * increment/decrement sueltos desde VentaController, ConsumoController, InventarioController
 * y AlquilerController: no quedaba rastro de nada y no habia forma de saber cuanto costaba
 * lo que se vendia. Ahora todo pasa por aqui, y cada movimiento escribe su fila de kardex.
 *
 * Tres reglas que sostienen el calculo de la ganancia. Estan escritas porque romper
 * cualquiera de las tres produce un margen equivocado que no salta a la vista:
 *
 *  1. El costo promedio SOLO lo mueven las entradas. Una venta consume stock al costo
 *     vigente pero no lo recalcula.
 *  2. Toda salida devuelve el costo vigente para que el llamador lo congele en su linea
 *     (venta_detalles.costo_unitario / consumos_visitas.costo_unitario). El reporte lee
 *     ese valor congelado, nunca el actual del producto.
 *  3. Una devolucion repone al costo con el que salio, no al vigente. Reponer al vigente
 *     ensuciaria el promedio con un precio que nunca se pago.
 */
class InventarioCostoService
{
    /**
     * Entrada de mercaderia. Recalcula el costo promedio ponderado:
     *
     *     nuevoCosto = (stock * costoActual + unidades * costoEntrada) / (stock + unidades)
     *
     * Si no habia stock (o no habia costo cargado todavia) el promedio no tiene con que
     * mezclarse y el costo de esta entrada pasa a ser el vigente.
     */
    public function registrarEntrada(
        Producto $producto,
        int $unidades,
        ?float $costoUnitario,
        string $tipo,
        ?string $referenciaTipo = null,
        ?int $referenciaId = null,
        ?string $motivo = null
    ): MovimientoInventario {
        if ($unidades <= 0) {
            throw new \InvalidArgumentException('La cantidad de una entrada debe ser mayor a cero.');
        }

        return DB::transaction(function () use ($producto, $unidades, $costoUnitario, $tipo, $referenciaTipo, $referenciaId, $motivo) {
            $inventario = $this->inventarioBloqueado($producto);
            $productoBloqueado = Producto::whereKey($producto->id)->lockForUpdate()->firstOrFail();

            $stockPrevio = (int) $inventario->stock_actual;
            $costoPrevio = $productoBloqueado->costo_unitario !== null
                ? (float) $productoBloqueado->costo_unitario
                : null;

            $costoResultante = $costoPrevio;

            if ($costoUnitario !== null) {
                $costoResultante = ($stockPrevio > 0 && $costoPrevio !== null)
                    ? (($stockPrevio * $costoPrevio) + ($unidades * $costoUnitario)) / ($stockPrevio + $unidades)
                    : $costoUnitario;

                $productoBloqueado->update(['costo_unitario' => round($costoResultante, 4)]);
            }

            $inventario->increment('stock_actual', $unidades);
            $producto->refresh();

            return MovimientoInventario::create([
                'producto_id' => $producto->id,
                'tipo' => $tipo,
                'cantidad' => $unidades,
                'costo_unitario' => $costoUnitario,
                'stock_resultante' => $stockPrevio + $unidades,
                'referencia_tipo' => $referenciaTipo,
                'referencia_id' => $referenciaId,
                'usuario_id' => auth('web')->id() ?? auth()->id(),
                'motivo' => $motivo,
            ]);
        });
    }

    /**
     * Salida de existencias. Devuelve el movimiento con el costo vigente ya copiado en
     * `costo_unitario` para que el llamador lo congele en su propia linea.
     *
     * `$validarStock` se apaga solo en las salidas que registran un hecho consumado (una
     * toalla que ya se perdio): el stock puede quedar en negativo porque la realidad ya lo
     * dejo asi, y forzarlo a cero escondería el descuadre.
     */
    public function registrarSalida(
        Producto $producto,
        int $unidades,
        string $tipo,
        ?string $referenciaTipo = null,
        ?int $referenciaId = null,
        ?string $motivo = null,
        bool $validarStock = true
    ): MovimientoInventario {
        if ($unidades <= 0) {
            throw new \InvalidArgumentException('La cantidad de una salida debe ser mayor a cero.');
        }

        return DB::transaction(function () use ($producto, $unidades, $tipo, $referenciaTipo, $referenciaId, $motivo, $validarStock) {
            $inventario = $this->inventarioBloqueado($producto);
            $stockPrevio = (int) $inventario->stock_actual;

            if ($validarStock && $stockPrevio < $unidades) {
                throw new \Exception('Stock insuficiente para el producto: '.$producto->nombre);
            }

            $inventario->update(['stock_actual' => $stockPrevio - $unidades]);

            return MovimientoInventario::create([
                'producto_id' => $producto->id,
                'tipo' => $tipo,
                'cantidad' => -$unidades,
                'costo_unitario' => $producto->costo_unitario,
                'stock_resultante' => $stockPrevio - $unidades,
                'referencia_tipo' => $referenciaTipo,
                'referencia_id' => $referenciaId,
                'usuario_id' => auth('web')->id() ?? auth()->id(),
                'motivo' => $motivo,
            ]);
        });
    }

    /**
     * Deshacer una salida (se anulo un consumo, se devolvio un producto).
     *
     * Repone al costo con el que salio, tomado del movimiento original. Por eso no llama a
     * registrarEntrada con el costo vigente: si el producto subio de precio entre medias,
     * mezclar ese costo nuevo inflaria el promedio con dinero que nadie pago.
     */
    public function revertirSalida(MovimientoInventario $salida, ?string $motivo = null): MovimientoInventario
    {
        return $this->revertirUnidades($salida, abs($salida->cantidad), $motivo);
    }

    /**
     * Deshacer PARTE de una salida: el cliente consumió 3 gaseosas pero se le cargaron 5.
     *
     * Existe porque una corrección de cuenta casi nunca anula la línea entera, y revertir
     * la salida completa devolvía al stock unidades que el cliente sí se llevó. Repone al
     * mismo costo congelado de la salida, por la misma razón que revertirSalida.
     */
    public function revertirUnidades(MovimientoInventario $salida, int $unidades, ?string $motivo = null): MovimientoInventario
    {
        if ($unidades <= 0) {
            throw new \InvalidArgumentException('Las unidades a devolver deben ser mayores a cero.');
        }

        if ($unidades > abs($salida->cantidad)) {
            throw new \InvalidArgumentException('No se pueden devolver más unidades de las que salieron.');
        }

        return DB::transaction(function () use ($salida, $unidades, $motivo) {
            $producto = Producto::findOrFail($salida->producto_id);
            $inventario = $this->inventarioBloqueado($producto);
            $stockPrevio = (int) $inventario->stock_actual;

            $inventario->increment('stock_actual', $unidades);

            return MovimientoInventario::create([
                'producto_id' => $producto->id,
                'tipo' => 'devolucion',
                'cantidad' => $unidades,
                'costo_unitario' => $salida->costo_unitario,
                'stock_resultante' => $stockPrevio + $unidades,
                'referencia_tipo' => 'movimiento_inventario',
                'referencia_id' => $salida->id,
                'usuario_id' => auth('web')->id() ?? auth()->id(),
                'motivo' => $motivo ?? 'Reversion de '.$salida->tipo,
            ]);
        });
    }

    /**
     * Busca la salida que registro una venta o un consumo, para poder revertirla.
     * Devuelve null si el movimiento es anterior a la puesta en marcha del kardex, caso en
     * el que el llamador debe conformarse con reponer el stock sin costo.
     */
    public function buscarSalida(string $referenciaTipo, int $referenciaId): ?MovimientoInventario
    {
        return MovimientoInventario::where('referencia_tipo', $referenciaTipo)
            ->where('referencia_id', $referenciaId)
            ->whereIn('tipo', MovimientoInventario::TIPOS_SALIDA)
            ->latest('id')
            ->first();
    }

    /**
     * Deshace el efecto de una compra sobre el costo promedio, quitando su aporte de la
     * mezcla en lugar de recalcular todo el historico:
     *
     *     costoRestante = (stock * costoActual - unidades * costoCompra) / (stock - unidades)
     *
     * Es exacto mientras la compra siga integra en el stock, que es justamente la condicion
     * que CompraController exige para permitir la anulacion.
     */
    public function descontarDelPromedio(Producto $producto, int $unidades, float $costoCompra): void
    {
        DB::transaction(function () use ($producto, $unidades, $costoCompra) {
            $inventario = $this->inventarioBloqueado($producto);
            $productoBloqueado = Producto::whereKey($producto->id)->lockForUpdate()->firstOrFail();

            $stock = (int) $inventario->stock_actual;
            $costoActual = (float) ($productoBloqueado->costo_unitario ?? 0);
            $stockRestante = $stock - $unidades;

            // Sin stock remanente no queda mezcla que describir: el costo se deja como
            // estaba para no perder la referencia de cuanto valia la ultima unidad.
            if ($stockRestante <= 0) {
                return;
            }

            $valorRestante = ($stock * $costoActual) - ($unidades * $costoCompra);
            $productoBloqueado->update([
                'costo_unitario' => round(max($valorRestante / $stockRestante, 0), 4),
            ]);
        });
    }

    /**
     * Los productos de preparacion (un cafe que se arma al momento) no llevan existencias,
     * asi que tampoco generan kardex ni consumen costo.
     */
    public function llevaStock(Producto $producto): bool
    {
        return ! $producto->requiere_preparacion;
    }

    private function inventarioBloqueado(Producto $producto): Inventario
    {
        $inventario = Inventario::where('producto_id', $producto->id)->lockForUpdate()->first();

        // Los productos creados antes de que existiera la fila de inventario (o los que la
        // perdieron en alguna conversion) arrancan en cero en vez de reventar la venta.
        return $inventario ?? Inventario::create([
            'producto_id' => $producto->id,
            'stock_actual' => 0,
            'stock_minimo' => 5,
        ]);
    }
}
