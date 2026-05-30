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
        Schema::create('llave_visita', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visita_id')->constrained('visitas')->onDelete('cascade');
            $table->foreignId('llave_id')->constrained('llaves')->onDelete('cascade');
            $table->timestamps();
        });

        Schema::table('visitas', function (Blueprint $table) {
            $table->dropForeign(['llave_id']);
            $table->dropColumn('llave_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('visitas', function (Blueprint $table) {
            $table->foreignId('llave_id')->nullable()->constrained('llaves');
        });
        
        Schema::dropIfExists('llave_visita');
    }
};
