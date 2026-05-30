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
        Schema::dropIfExists('reserva_servicio');
        Schema::dropIfExists('reservas');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // No reverse possible for dropping tables in this context
    }
};
