<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->boolean('es_alquiler')->default(false)->after('categoria');
        });

        Schema::table('servicios', function (Blueprint $table) {
            $table->boolean('control_tiempo')->default(false)->after('precio');
            $table->integer('duracion_minutos')->nullable()->after('control_tiempo');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->dropColumn('es_alquiler');
        });

        Schema::table('servicios', function (Blueprint $table) {
            $table->dropColumn(['control_tiempo', 'duracion_minutos']);
        });
    }
};
