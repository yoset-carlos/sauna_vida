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
        Schema::table('consumos_visitas', function (Blueprint $table) {
            $table->timestamp('inicio_tiempo')->nullable()->after('estado');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('consumos_visitas', function (Blueprint $table) {
            $table->dropColumn('inicio_tiempo');
        });
    }
};
