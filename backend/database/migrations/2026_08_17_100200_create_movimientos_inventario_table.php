<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Kardex. `inventario.stock_actual` era un saldo mutable que se pisaba con
     * increment/decrement desde cuatro controladores distintos, sin dejar rastro: si el
     * stock no cuadraba con el conteo fisico no habia manera de averiguar por que.
     *
     * Esta tabla es a las existencias lo que `movimientos_caja` es al dinero: cada entrada
     * y cada salida escribe una fila, con el costo vigente en ese momento y el stock que
     * quedo. De aqui salen las mermas valorizadas del reporte de ganancias, que antes eran
     * un array de ejemplo escrito a mano en ReporteController.
     *
     * `cantidad` va con signo (+ entrada, - salida) para que sumar la columna de un
     * producto reconstruya su stock sin ramificar por tipo.
     */
    public function up(): void
    {
        Schema::create('movimientos_inventario', function (Blueprint $table) {
            $table->id();
            $table->foreignId('producto_id')->constrained('productos')->cascadeOnDelete();
            // compra | venta | consumo | merma | ajuste | devolucion | inicial
            $table->string('tipo');
            $table->integer('cantidad');
            $table->decimal('costo_unitario', 10, 4)->nullable();
            $table->integer('stock_resultante');
            // Referencia suelta (no polimorfica de Eloquent) al documento que lo origino:
            // compra_detalle, venta_detalle o consumo_visita. Sigue el mismo estilo manual
            // que ya usa historial_precios con target_type/target_id.
            $table->string('referencia_tipo')->nullable();
            $table->unsignedBigInteger('referencia_id')->nullable();
            $table->foreignId('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('motivo')->nullable();
            $table->timestamps();

            $table->index(['producto_id', 'created_at']);
            $table->index(['tipo', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('movimientos_inventario');
    }
};
