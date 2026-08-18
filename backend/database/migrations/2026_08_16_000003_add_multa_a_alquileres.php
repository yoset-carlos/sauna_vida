<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * `AlquilerController::reportarPerdida()` guardaba el importe de la multa encima de
 * `alquileres.precio_unitario`, perdiendo lo que se había cobrado por el alquiler.
 * ReporteController valoriza los alquileres con SUM(precio_unitario * cantidad), así que
 * cada artículo perdido distorsionaba el resumen del turno con la penalidad en lugar del
 * precio real.
 *
 * Idempotente: el esquema de producción se armó a mano.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('alquileres') || Schema::hasColumn('alquileres', 'multa')) {
            return;
        }

        Schema::table('alquileres', function (Blueprint $table) {
            $table->decimal('multa', 10, 2)->nullable()->after('precio_unitario');
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('alquileres') || ! Schema::hasColumn('alquileres', 'multa')) {
            return;
        }

        Schema::table('alquileres', function (Blueprint $table) {
            $table->dropColumn('multa');
        });
    }
};
