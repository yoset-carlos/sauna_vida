<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('ingresos', 'pagos_separados')) {
            Schema::table('ingresos', static function (Blueprint $table): void {
                $table->boolean('pagos_separados')->default(false);
            });
        }

        if (!Schema::hasTable('ingreso_anticipos')) {
            Schema::create('ingreso_anticipos', static function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('ingreso_id')->index();
                $table->unsignedInteger('sesion_caja_id')->index();
                $table->unsignedInteger('usuario_id');
                $table->decimal('efectivo', 12, 2)->default(0);
                $table->decimal('yape', 12, 2)->default(0);
                $table->boolean('anulado')->default(false);
                $table->timestamp('created_at')->useCurrent();
            });
        }
        if (!Schema::hasTable('ingreso_acceso_detalles')) {
            Schema::create('ingreso_acceso_detalles', static function (Blueprint $table): void {
                $table->bigIncrements('id');
                $table->unsignedInteger('ingreso_id')->index();
                $table->string('descripcion');
                $table->unsignedInteger('cantidad');
                $table->decimal('precio', 12, 2);
            });
        }
    }

    public function down(): void
    {
        // Una reversión automática borraría pagos reales. Requiere migración de
        // datos y conciliación explícita antes de retirar este esquema.
        throw new RuntimeException('No se puede revertir automáticamente un registro de pagos.');
    }
};
