<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Registro de compras a proveedor. Antes la unica entrada de mercaderia era
     * POST /inventario/{id}/stock, que solo recibia una cantidad: no quedaba ni el precio
     * pagado ni quien lo registro, y por eso el costo era inrastreable.
     *
     * La compra se captura en la presentacion real del proveedor (2 cajas de 24 a S/60) y
     * el sistema deriva las unidades y el costo unitario. Se guardan las dos cosas: la
     * presentacion tal como la dicto el proveedor, para poder auditar la factura, y el
     * resultado en unidades, que es lo unico que entiende el inventario.
     */
    public function up(): void
    {
        Schema::create('proveedores', function (Blueprint $table) {
            $table->id();
            $table->string('nombre');
            $table->string('ruc')->nullable();
            $table->string('telefono')->nullable();
            $table->boolean('activo')->default(true);
            $table->timestamps();
        });

        Schema::create('compras', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proveedor_id')->nullable()->constrained('proveedores')->nullOnDelete();
            $table->foreignId('usuario_id')->constrained('users');
            $table->date('fecha');
            // Numero de factura, boleta o guia. Texto libre porque el proveedor informal
            // del mercado a veces no entrega ningun documento.
            $table->string('documento')->nullable();
            $table->decimal('total', 10, 2);
            $table->boolean('pagado_de_caja')->default(false);
            $table->text('observacion')->nullable();
            // Las compras no se borran: anularlas deja el rastro y revierte el stock.
            $table->timestamp('anulada_en')->nullable();
            $table->timestamps();

            $table->index('fecha');
        });

        Schema::create('compra_detalles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('compra_id')->constrained('compras')->cascadeOnDelete();
            $table->foreignId('producto_id')->constrained('productos');
            $table->string('presentacion')->default('unidad'); // unidad | paquete | caja
            $table->unsignedInteger('unidades_por_paquete')->default(1);
            $table->unsignedInteger('cantidad_paquetes');
            $table->decimal('precio_paquete', 10, 2);
            // Derivados de los tres campos anteriores, guardados para que el historico no
            // dependa de volver a calcularlos igual en el futuro.
            $table->unsignedInteger('cantidad_unidades');
            $table->decimal('costo_unitario', 10, 4);
            $table->decimal('subtotal', 10, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('compra_detalles');
        Schema::dropIfExists('compras');
        Schema::dropIfExists('proveedores');
    }
};
