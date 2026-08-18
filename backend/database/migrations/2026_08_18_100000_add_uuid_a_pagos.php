<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Clave de idempotencia para los pagos que el frontend reenvia.
     *
     * El local tiene internet inestable: un `POST /pagos` puede llegar al servidor y
     * perderse la respuesta. Sin esta columna, el reintento de la cola offline crea un
     * segundo Pago y un segundo MovimientoCaja, y como `movimientos_caja` es la unica
     * fuente de verdad del saldo, la caja cierra con un sobrante que nadie puede explicar.
     *
     * Con el uuid, el reintento encuentra el pago ya registrado y lo devuelve tal cual.
     * Es nullable porque los pagos del mostrador con conexion no necesitan enviarlo, y
     * porque las ~miles de filas historicas no lo tienen (unique en MySQL admite varios
     * NULL).
     */
    public function up(): void
    {
        if (Schema::hasColumn('pagos', 'uuid')) {
            return;
        }

        Schema::table('pagos', function (Blueprint $table) {
            $table->uuid('uuid')->nullable()->unique()->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('pagos', function (Blueprint $table) {
            $table->dropUnique(['uuid']);
            $table->dropColumn('uuid');
        });
    }
};
