<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Estas dos columnas ya existen en las bases que se armaron a mano (local y
     * produccion), asi que la migracion quedaba pendiente para siempre: al correrla
     * fallaba con "Duplicate column" y bloqueaba cualquier migracion posterior.
     * Se comprueba antes de agregar para que pueda aplicarse sobre una base ya parchada
     * sin romperla.
     */
    public function up(): void
    {
        Schema::table('movimientos_caja', function (Blueprint $table) {
            if (! Schema::hasColumn('movimientos_caja', 'pago_id')) {
                $table->unsignedBigInteger('pago_id')->nullable()->after('caja_id');
            }

            if (! Schema::hasColumn('movimientos_caja', 'venta_id')) {
                $table->unsignedBigInteger('venta_id')->nullable()->after('pago_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('movimientos_caja', function (Blueprint $table) {
            $table->dropColumn(['pago_id', 'venta_id']);
        });
    }
};
