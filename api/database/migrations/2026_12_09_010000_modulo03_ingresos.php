<?php

declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $db = DB::connection();
        if ($db->selectOne("SELECT cliente_id FROM ingresos WHERE estado='ACTIVO' AND cliente_id IS NOT NULL GROUP BY cliente_id HAVING COUNT(*)>1 LIMIT 1")) {
            throw new RuntimeException('Existen cuentas ACTIVAS duplicadas; conciliar antes de migrar.');
        }
        if (! Schema::hasColumn('ingresos', 'tarifas_normalizadas')) {
            Schema::table('ingresos', static function (Blueprint $t): void {
                $t->boolean('tarifas_normalizadas')->default(false);
                $t->unsignedInteger('personas_detalle')->nullable();
                $t->integer('cliente_activo')->nullable()->storedAs("CASE WHEN estado = 'ACTIVO' THEN cliente_id ELSE NULL END");
                $t->unique('cliente_activo', 'uq_ingreso_cliente_activo');
            });
        }
        if (! Schema::hasTable('ingreso_detalles_tarifas')) {
            Schema::create('ingreso_detalles_tarifas', static function (Blueprint $t): void {
                $t->bigIncrements('id');
                $t->integer('ingreso_id');
                $t->integer('tarifa_id')->nullable();
                $t->string('descripcion', 255);
                $t->unsignedInteger('cantidad');
                $t->decimal('precio_unitario', 10, 2);
                $t->index(['ingreso_id', 'tarifa_id']);
                $t->foreign('ingreso_id')->references('id')->on('ingresos')->restrictOnDelete();
                $t->foreign('tarifa_id')->references('id')->on('tarifas')->restrictOnDelete();
            });
        }
        if (! Schema::hasTable('tarifa_claves_legacy')) {
            Schema::create('tarifa_claves_legacy', static function (Blueprint $t): void {
                $t->integer('tarifa_id')->primary();
                $t->string('columna', 100);
                $t->foreign('tarifa_id')->references('id')->on('tarifas')->restrictOnDelete();
            });
            foreach ($db->select('SELECT id,categoria FROM tarifas') as $tarifa) {
                $db->insert('INSERT INTO tarifa_claves_legacy (tarifa_id,columna) VALUES (?,?)', [
                    $tarifa->id, \App\Support\TarifaColumnas::paraCategoria($tarifa->categoria),
                ]);
            }
        }

        if (! Schema::hasTable('ingreso_identidades')) {
            Schema::create('ingreso_identidades', static function (Blueprint $t): void {
                $t->string('clave', 64)->primary();
            });
        }
        if (! Schema::hasTable('ingreso_operaciones')) {
            Schema::create('ingreso_operaciones', static function (Blueprint $t): void {
                $t->bigIncrements('id');
                $t->integer('ingreso_id');
                $t->string('clave', 64);
                $t->string('tipo', 20);
                $t->unsignedInteger('cantidad');
                $t->unsignedInteger('resultado');
                $t->timestamp('created_at')->useCurrent();
                $t->unique(['ingreso_id', 'clave']);
            });
        }
        if (! Schema::hasTable('ingreso_correlativos')) {
            Schema::create('ingreso_correlativos', static function (Blueprint $t): void {
                $t->string('serie', 8);
                $t->unsignedSmallInteger('anio');
                $t->unsignedBigInteger('ultimo')->default(0);
                $t->primary(['serie', 'anio']);
            });
            $db->statement("INSERT INTO ingreso_correlativos (serie,anio,ultimo)
                SELECT 'ING', CAST(SUBSTRING(codigo,5,4) AS UNSIGNED), MAX(CAST(SUBSTRING_INDEX(codigo,'-',-1) AS UNSIGNED))
                FROM ingresos WHERE codigo REGEXP '^ING-[0-9]{4}-[0-9]+$' GROUP BY SUBSTRING(codigo,5,4)");
        }
    }

    public function down(): void
    {
        throw new RuntimeException('Se conservan los datos. Revertir requiere exportar y conciliar las cuentas nuevas; usar el procedimiento documentado.');
    }
};
