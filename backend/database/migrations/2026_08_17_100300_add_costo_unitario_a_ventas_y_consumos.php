<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Congela el costo en la linea de venta, igual que ya se congela `precio_unitario`.
     *
     * Si el reporte de ganancias calculara con `productos.costo_unitario` vigente, la
     * utilidad de marzo cambiaria sola cada vez que el proveedor sube el precio. Con el
     * costo copiado en la linea, un periodo cerrado ya no se mueve.
     *
     * `movimientos_caja.compra_id` existe para no restar el costo dos veces: una compra
     * pagada de caja sale del efectivo, pero no es un gasto del periodo (el dinero se
     * convirtio en inventario y se reconoce como costo recien cuando el producto se vende).
     * El reporte excluye estos egresos de los gastos operativos.
     */
    public function up(): void
    {
        foreach (['venta_detalles', 'consumos_visitas'] as $tabla) {
            if (Schema::hasColumn($tabla, 'costo_unitario')) {
                continue;
            }

            Schema::table($tabla, function (Blueprint $table) {
                $table->decimal('costo_unitario', 10, 4)->nullable()->after('precio_unitario');
            });
        }

        if (! Schema::hasColumn('movimientos_caja', 'compra_id')) {
            Schema::table('movimientos_caja', function (Blueprint $table) {
                $table->foreignId('compra_id')->nullable()->after('venta_id')
                    ->constrained('compras')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::table('movimientos_caja', function (Blueprint $table) {
            $table->dropConstrainedForeignId('compra_id');
        });

        Schema::table('consumos_visitas', function (Blueprint $table) {
            $table->dropColumn('costo_unitario');
        });

        Schema::table('venta_detalles', function (Blueprint $table) {
            $table->dropColumn('costo_unitario');
        });
    }
};
