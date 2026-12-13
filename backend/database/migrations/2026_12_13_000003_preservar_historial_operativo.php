<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['productos', 'servicios'] as $nombre) {
            if (!Schema::hasColumn($nombre, 'activo')) Schema::table($nombre, fn (Blueprint $tabla) => $tabla->boolean('activo')->default(true)->index());
        }
        if (!Schema::hasColumn('consumos_visitas', 'anulado_at')) Schema::table('consumos_visitas', function (Blueprint $tabla) {
            $tabla->timestamp('anulado_at')->nullable()->index();
            $tabla->string('motivo_anulacion', 500)->nullable();
        });
        if (!Schema::hasColumn('cajas', 'cerrado_por_user_id')) Schema::table('cajas', fn (Blueprint $tabla) => $tabla->foreignId('cerrado_por_user_id')->nullable()->constrained('users')->restrictOnDelete());
        if (!Schema::hasColumn('movimientos_caja', 'motivo_ajuste')) Schema::table('movimientos_caja', fn (Blueprint $tabla) => $tabla->string('motivo_ajuste', 500)->nullable());
        if (!Schema::hasTable('operational_audit_events')) Schema::create('operational_audit_events', function (Blueprint $tabla) {
            $tabla->id();
            $tabla->foreignId('actor_user_id')->constrained('users')->restrictOnDelete();
            $tabla->string('resource_type', 80);
            $tabla->unsignedBigInteger('resource_id');
            $tabla->string('event_type', 80);
            $tabla->json('before')->nullable();
            $tabla->json('after')->nullable();
            $tabla->string('reason', 500);
            $tabla->timestamp('created_at')->index();
            $tabla->index(['resource_type', 'resource_id']);
        });
        if (!Schema::hasTable('condonaciones_visita')) Schema::create('condonaciones_visita', function (Blueprint $tabla) {
            $tabla->id();
            $tabla->foreignId('visita_id')->constrained('visitas')->restrictOnDelete();
            $tabla->foreignId('usuario_id')->constrained('users')->restrictOnDelete();
            $tabla->string('tipo', 30);
            $tabla->decimal('importe', 12, 2);
            $tabla->string('motivo', 500);
            $tabla->timestamp('created_at');
            $tabla->unique(['visita_id', 'tipo']);
        });
        if (!Schema::hasTable('catalogo_conversiones')) Schema::create('catalogo_conversiones', function (Blueprint $tabla) {
            $tabla->id();
            $tabla->string('origen_tipo', 20);
            $tabla->unsignedBigInteger('origen_id');
            $tabla->string('destino_tipo', 20);
            $tabla->unsignedBigInteger('destino_id');
            $tabla->foreignId('usuario_id')->constrained('users')->restrictOnDelete();
            $tabla->timestamp('created_at');
            $tabla->unique(['origen_tipo', 'origen_id']);
        });
    }

    public function down(): void
    {
        // Mantener evidencias, identidades históricas y responsables. No perder
        // operaciones posteriores mediante una reversión destructiva del esquema.
    }
};
