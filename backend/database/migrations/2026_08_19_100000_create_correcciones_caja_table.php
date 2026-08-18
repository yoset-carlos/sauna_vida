<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Registro de correcciones de cobros y firma de los movimientos de caja.
 *
 * Hasta ahora corregir un cobro consistía en crear un movimiento suelto con la
 * descripción "REAJUSTE: ...", borrar el consumo del cliente y dejar el pago original
 * intacto: la caja quedaba con dos o tres líneas por cliente, el documento decía un
 * importe distinto al cobrado y no había forma de saber quién lo había hecho —
 * `movimientos_caja` ni siquiera tenía usuario, así que la interfaz mostraba el nombre
 * de quien había ABIERTO el turno.
 *
 * A partir de aquí una corrección es una versión nueva del cobro: se recalcula el
 * documento, se reescribe su movimiento, y aquí queda constancia de quién lo hizo,
 * cuándo, por qué y qué cambió exactamente. Esta tabla no se edita ni se borra.
 *
 * Idempotente a propósito: el esquema real de esta base se armó a mano y no coincide
 * con las migraciones, así que todo se comprueba antes de crearlo.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('correcciones_caja')) {
            Schema::create('correcciones_caja', function (Blueprint $tabla) {
                $tabla->id();

                $tabla->foreignId('caja_id')->constrained('cajas');

                // Qué se corrigió. No es una FK polimórfica de Laravel porque los tres
                // orígenes viven en tablas distintas y aquí solo se guarda el rastro.
                $tabla->string('origen_tipo', 20);   // pago | venta
                $tabla->unsignedBigInteger('origen_id');

                // Quién firma. Es la razón de ser de la tabla.
                $tabla->foreignId('usuario_id')->nullable()->constrained('users')->nullOnDelete();

                $tabla->decimal('monto_antes', 10, 2);
                $tabla->decimal('monto_despues', 10, 2);
                $tabla->decimal('delta', 10, 2);

                // Por dónde entró o salió la diferencia. Null cuando el cambio no movió
                // dinero (se cambió un ítem por otro del mismo precio).
                $tabla->string('medio_pago_delta', 20)->nullable();

                $tabla->string('motivo', 255);

                // Las líneas exactas que se tocaron, tal como se aplicaron. Se guarda el
                // nombre y el precio además del id: si mañana el producto se renombra o
                // sube, la corrección tiene que seguir explicándose sola.
                $tabla->json('detalle');

                $tabla->timestamps();

                $tabla->index(['origen_tipo', 'origen_id']);
                $tabla->index('caja_id');
            });
        }

        // Firma de cada movimiento de dinero. Sin esto el feed atribuía todos los
        // movimientos manuales a quien abrió la caja.
        if (! Schema::hasColumn('movimientos_caja', 'usuario_id')) {
            Schema::table('movimientos_caja', function (Blueprint $tabla) {
                $tabla->foreignId('usuario_id')->nullable()->after('caja_id')
                    ->constrained('users')->nullOnDelete();
            });
        }

        // Marca el movimiento que ya fue corregido, para que la interfaz pueda mostrar
        // "corregido 2 veces" sin tener que cruzar tablas en cada fila del feed.
        if (! Schema::hasColumn('movimientos_caja', 'correcciones_count')) {
            Schema::table('movimientos_caja', function (Blueprint $tabla) {
                $tabla->unsignedSmallInteger('correcciones_count')->default(0)->after('descripcion');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('correcciones_caja');

        if (Schema::hasColumn('movimientos_caja', 'usuario_id')) {
            Schema::table('movimientos_caja', function (Blueprint $tabla) {
                $tabla->dropConstrainedForeignId('usuario_id');
            });
        }

        if (Schema::hasColumn('movimientos_caja', 'correcciones_count')) {
            Schema::table('movimientos_caja', function (Blueprint $tabla) {
                $tabla->dropColumn('correcciones_count');
            });
        }
    }
};
