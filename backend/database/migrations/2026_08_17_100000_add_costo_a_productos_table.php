<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Hasta ahora `productos` solo guardaba el precio de venta, asi que no habia forma
     * de saber cuanto se gana: el reporte de inventario inventaba un margen fijo del 40%.
     *
     * `costo_unitario` es el costo promedio ponderado vigente y lo mantiene
     * InventarioCostoService con cada entrada de mercaderia. Es NULL a proposito, no 0:
     * "todavia no se ha costeado" es distinto de "cuesta cero", y la interfaz debe mostrar
     * "sin costo" en vez de un margen inventado.
     *
     * `unidades_por_paquete` solo sirve para prellenar el formulario de compra (una caja
     * de 24 latas). No participa en ningun calculo de stock, que siempre va en unidades.
     */
    public function up(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            if (! Schema::hasColumn('productos', 'costo_unitario')) {
                $table->decimal('costo_unitario', 10, 4)->nullable()->after('precio');
            }

            if (! Schema::hasColumn('productos', 'unidades_por_paquete')) {
                $table->unsignedInteger('unidades_por_paquete')->default(1)->after('costo_unitario');
            }
        });
    }

    public function down(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->dropColumn(['costo_unitario', 'unidades_por_paquete']);
        });
    }
};
