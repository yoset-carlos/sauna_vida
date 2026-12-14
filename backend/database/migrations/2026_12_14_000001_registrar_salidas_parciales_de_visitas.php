<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['adultos_salidos', 'ninos_salidos'] as $columna) {
            if (! Schema::hasColumn('visitas', $columna)) {
                Schema::table('visitas', fn (Blueprint $tabla) => $tabla->unsignedInteger($columna)->default(0));
            }
        }

        if (! Schema::hasColumn('llave_visita', 'devuelta_at')) {
            Schema::table('llave_visita', fn (Blueprint $tabla) => $tabla->timestamp('devuelta_at')->nullable());
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('llave_visita', 'devuelta_at')) {
            Schema::table('llave_visita', fn (Blueprint $tabla) => $tabla->dropColumn('devuelta_at'));
        }

        foreach (['adultos_salidos', 'ninos_salidos'] as $columna) {
            if (Schema::hasColumn('visitas', $columna)) {
                Schema::table('visitas', fn (Blueprint $tabla) => $tabla->dropColumn($columna));
            }
        }
    }
};
