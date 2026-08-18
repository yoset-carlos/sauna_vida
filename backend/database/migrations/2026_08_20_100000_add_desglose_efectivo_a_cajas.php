<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Guarda el conteo fisico de billetes y monedas con el que se cerro el turno.
     *
     * Hasta ahora `saldo_fisico` era una sola cifra tecleada a ojo: si al dia siguiente
     * el arqueo salia descuadrado no habia forma de saber si faltaba un billete de 100
     * o si se contaron mal las monedas. Aqui queda el detalle denominacion por
     * denominacion, que es lo unico que permite auditar un descuadre despues.
     *
     * Es nullable a proposito: los 71 cierres anteriores a esta version no tienen
     * conteo, y todo lo que lea esta columna debe tolerar null.
     *
     * Idempotente porque las bases de este proyecto se armaron a mano y una migracion
     * que falla con "Duplicate column" bloquea todas las posteriores.
     */
    public function up(): void
    {
        if (! Schema::hasColumn('cajas', 'desglose_efectivo')) {
            Schema::table('cajas', function (Blueprint $tabla) {
                $tabla->json('desglose_efectivo')->nullable()->after('saldo_fisico');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('cajas', 'desglose_efectivo')) {
            Schema::table('cajas', function (Blueprint $tabla) {
                $tabla->dropColumn('desglose_efectivo');
            });
        }
    }
};
