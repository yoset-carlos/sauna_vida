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
        \App\Models\Servicio::where('nombre', 'like', '%Ducha%')
            ->update([
                'control_tiempo' => true,
                'duracion_minutos' => 15
            ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        \App\Models\Servicio::where('nombre', 'like', '%Ducha%')
            ->update([
                'control_tiempo' => false,
                'duracion_minutos' => null
            ]);
    }
};
