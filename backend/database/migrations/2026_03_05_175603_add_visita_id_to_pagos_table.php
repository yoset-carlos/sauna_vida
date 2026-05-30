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
            if (!Schema::hasColumn('pagos', 'visita_id')) {
                $table->foreignId('visita_id')->nullable()->after('caja_id')->constrained('visitas');
            }
            if (!Schema::hasColumn('pagos', 'monto_efectivo')) {
                $table->decimal('monto_efectivo', 10, 2)->nullable()->after('monto_total');
            }
            if (!Schema::hasColumn('pagos', 'monto_yape')) {
                $table->decimal('monto_yape', 10, 2)->nullable()->after('monto_efectivo');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('pagos', function (Blueprint $table) {
            $table->dropForeign(['visita_id']);
            $table->dropColumn(['visita_id', 'monto_efectivo', 'monto_yape']);
        });
    }
};
