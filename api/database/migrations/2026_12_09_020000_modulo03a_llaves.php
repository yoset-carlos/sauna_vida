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
        if (! Schema::hasTable('control_llaves')) {
            Schema::create('control_llaves', function (Blueprint $t) {
                $t->unsignedTinyInteger('id')->primary();
                $t->string('modalidad', 12)->default('CANTIDAD');
                $t->unsignedInteger('version')->default(1);
                $t->boolean('penalidad_activa')->default(false);
                $t->decimal('penalidad_importe', 10, 2)->nullable();
            });
        }
        DB::table('control_llaves')->insertOrIgnore(['id' => 1]);
        if (! Schema::hasColumn('ingresos', 'modalidad_llaves')) {
            Schema::table('ingresos', fn (Blueprint $t) => $t->string('modalidad_llaves', 12)->default('CANTIDAD'));
        }
        if (! Schema::hasColumn('ingresos', 'control_llaves_version')) {
            Schema::table('ingresos', fn (Blueprint $t) => $t->unsignedInteger('control_llaves_version')->nullable());
        }
        if (! Schema::hasColumn('ingresos', 'penalidad_llaves')) {
            Schema::table('ingresos', fn (Blueprint $t) => $t->decimal('penalidad_llaves', 10, 2)->default(0));
        }
        if (! Schema::hasTable('llaves')) {
            Schema::create('llaves', function (Blueprint $t) {
                $t->bigIncrements('id');
                $t->string('codigo', 32)->unique();
                $t->string('estado_operativo', 16)->default('ACTIVA');
                $t->timestamp('created_at')->useCurrent();
            });
        }
        if (! Schema::hasTable('llave_asignaciones')) {
            Schema::create('llave_asignaciones', function (Blueprint $t) {
                $t->bigIncrements('id');
                $t->unsignedBigInteger('llave_id');
                $t->integer('ingreso_id');
                $t->string('codigo', 32);
                $t->integer('entregada_por');
                $t->timestamp('entregada_at')->useCurrent();
                $t->integer('resuelta_por')->nullable();
                $t->timestamp('resuelta_at')->nullable();
                $t->string('resolucion', 12)->nullable();
                $t->unsignedBigInteger('llave_activa')->nullable()->storedAs('CASE WHEN resuelta_at IS NULL THEN llave_id ELSE NULL END');
                $t->unique('llave_activa');
                $t->index(['ingreso_id', 'resuelta_at']);
                $t->index(['llave_id', 'id']);
                $t->foreign('llave_id')->references('id')->on('llaves')->restrictOnDelete();
                $t->foreign('ingreso_id')->references('id')->on('ingresos')->restrictOnDelete();
                $t->foreign('entregada_por')->references('id')->on('usuarios')->restrictOnDelete();
                $t->foreign('resuelta_por')->references('id')->on('usuarios')->restrictOnDelete();
            });
        }
        if (! Schema::hasTable('llave_eventos')) {
            Schema::create('llave_eventos', function (Blueprint $t) {
                $t->bigIncrements('id');
                $t->unsignedBigInteger('llave_id')->nullable();
                $t->unsignedBigInteger('asignacion_id')->nullable();
                $t->integer('ingreso_id')->nullable();
                $t->integer('cliente_id')->nullable();
                $t->integer('usuario_id');
                $t->string('tipo', 24);
                $t->text('observaciones')->nullable();
                $t->decimal('penalidad', 10, 2)->nullable();
                $t->boolean('cobro_bloqueado')->default(false);
                $t->timestamp('created_at')->useCurrent();
                $t->index(['llave_id', 'id']);
                $t->index(['ingreso_id', 'id']);
                foreach (['llave_id' => 'llaves', 'asignacion_id' => 'llave_asignaciones', 'ingreso_id' => 'ingresos', 'cliente_id' => 'clientes', 'usuario_id' => 'usuarios'] as $col => $table) {
                    $t->foreign($col)->references('id')->on($table)->restrictOnDelete();
                }
            });
        }
        if (! Schema::hasTable('llave_permisos')) {
            Schema::create('llave_permisos', function (Blueprint $t) {
                $t->integer('usuario_id');
                $t->string('permiso', 24);
                $t->primary(['usuario_id', 'permiso']);
                $t->foreign('usuario_id')->references('id')->on('usuarios')->restrictOnDelete();
            });
        }
        foreach (['usuario_id', 'solicitud_hash', 'respuesta'] as $col) {
            if (! Schema::hasColumn('ingreso_operaciones', $col)) {
                Schema::table('ingreso_operaciones', function (Blueprint $t) use ($col) {
                    if ($col === 'usuario_id') {
                        $t->integer($col)->nullable();
                    } elseif ($col === 'solicitud_hash') {
                        $t->string($col, 64)->nullable();
                    } else {
                        $t->json($col)->nullable();
                    }
                });
            }
        }
    }

    public function down(): void
    {
        throw new RuntimeException('No se elimina historial operativo. Para revertir, deshabilite la interfaz y conserve las tablas; consulte docs/16.');
    }
};
