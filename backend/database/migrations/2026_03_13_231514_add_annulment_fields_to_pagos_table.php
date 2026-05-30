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
        Schema::table('pagos', function (Blueprint $table) {
            $table->string('motivo_anulacion')->nullable()->after('estado');
            $table->foreignId('usuario_anulador_id')->nullable()->after('motivo_anulacion')->constrained('users');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pagos', function (Blueprint $table) {
            $table->dropForeign(['usuario_anulador_id']);
            $table->dropColumn(['motivo_anulacion', 'usuario_anulador_id']);
        });
    }
};
