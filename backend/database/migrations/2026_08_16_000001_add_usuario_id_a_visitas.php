<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * `ClienteIngresoController::store()` escribía 'usuario_id' en Visita::create() desde
 * siempre, pero la columna no existía y tampoco estaba en $fillable, así que Eloquent la
 * descartaba en silencio: ninguna de las 1392 visitas registradas es atribuible a un
 * usuario concreto. Para un sistema de caja con turnos y arqueos, eso es un vacío de
 * auditoría.
 *
 * Idempotente a propósito: el esquema de producción se armó a mano y no coincide con
 * database/migrations/. La migración add_pago_id_to_movimientos_caja estuvo bloqueada
 * meses porque sus columnas ya existían y su "Duplicate column" frenaba todo lo posterior.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('visitas') || Schema::hasColumn('visitas', 'usuario_id')) {
            return;
        }

        Schema::table('visitas', function (Blueprint $table) {
            // Nullable porque las visitas históricas no tienen a quién atribuirse, y
            // nullOnDelete para que dar de baja a un trabajador no borre sus visitas.
            $table->foreignId('usuario_id')
                ->nullable()
                ->after('caja_id')
                ->constrained('users')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('visitas') || ! Schema::hasColumn('visitas', 'usuario_id')) {
            return;
        }

        Schema::table('visitas', function (Blueprint $table) {
            $table->dropForeign(['usuario_id']);
            $table->dropColumn('usuario_id');
        });
    }
};
