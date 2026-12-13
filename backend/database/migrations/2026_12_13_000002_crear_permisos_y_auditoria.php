<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('permissions')) {
            Schema::create('permissions', function (Blueprint $tabla) {
                $tabla->id();
                $tabla->string('code', 100)->unique();
                $tabla->string('name');
                $tabla->string('module', 100);
                $tabla->boolean('delegable')->default(false);
            });
        }
        if (!Schema::hasTable('user_permissions')) {
            Schema::create('user_permissions', function (Blueprint $tabla) {
                $tabla->foreignId('user_id')->constrained('users')->restrictOnDelete();
                $tabla->foreignId('permission_id')->constrained('permissions')->restrictOnDelete();
                $tabla->foreignId('granted_by')->nullable()->constrained('users')->restrictOnDelete();
                $tabla->timestamp('granted_at');
                $tabla->unique(['user_id', 'permission_id']);
            });
        }
        if (!Schema::hasTable('permission_audit_events')) {
            Schema::create('permission_audit_events', function (Blueprint $tabla) {
                $tabla->id();
                $tabla->foreignId('actor_user_id')->nullable()->constrained('users')->restrictOnDelete();
                $tabla->foreignId('target_user_id')->nullable()->constrained('users')->restrictOnDelete();
                $tabla->string('event_type', 80)->index();
                $tabla->json('before')->nullable();
                $tabla->json('after')->nullable();
                $tabla->string('reason', 500);
                $tabla->string('result', 30)->default('confirmado');
                $tabla->timestamp('created_at')->index();
            });
        }
        // Mutex transaccional común: la protección del último administrador no
        // puede depender de bloquear solo el trabajador que se está modificando.
        if (!Schema::hasTable('authorization_locks')) {
            Schema::create('authorization_locks', fn (Blueprint $tabla) => $tabla->string('name', 80)->primary());
        }
        DB::table('authorization_locks')->insertOrIgnore(['name' => 'administradores']);
        foreach (config('permisos') as $codigo => $permiso) {
            DB::table('permissions')->updateOrInsert(['code' => $codigo], [
                'name' => $permiso['nombre'], 'module' => $permiso['modulo'],
                'delegable' => $permiso['tipo'] === 'adicional',
            ]);
        }
    }

    public function down(): void
    {
        // Concesiones y auditoría se conservan: una recuperación no puede borrar
        // evidencias ni reactivar una autorización revocada.
    }
};
