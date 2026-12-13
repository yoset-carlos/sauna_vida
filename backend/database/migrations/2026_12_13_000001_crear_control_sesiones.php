<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('sessions')) {
            Schema::create('sessions', function (Blueprint $tabla) {
                $tabla->string('id')->primary();
                $tabla->foreignId('user_id')->nullable()->index();
                $tabla->string('ip_address', 45)->nullable();
                $tabla->text('user_agent')->nullable();
                $tabla->longText('payload');
                $tabla->integer('last_activity')->index();
            });
        }

        if (! Schema::hasTable('user_session_controls')) {
            Schema::create('user_session_controls', function (Blueprint $tabla) {
                $tabla->foreignId('user_id')->primary()->constrained('users');
                $tabla->char('session_reference_hash', 64);
                $tabla->timestamp('started_at');
                $tabla->timestamp('expires_at')->index();
                $tabla->timestamp('revoked_at')->nullable();
                $tabla->string('revocation_reason')->nullable();
                $tabla->timestamps();
            });
        }

        if (! Schema::hasTable('auth_session_events')) {
            Schema::create('auth_session_events', function (Blueprint $tabla) {
                $tabla->id();
                $tabla->foreignId('user_id')->constrained('users');
                $tabla->foreignId('actor_user_id')->nullable()->constrained('users');
                $tabla->string('event_type', 64);
                $tabla->string('reason')->nullable();
                $tabla->timestamp('created_at')->useCurrent()->index();
            });
        }
    }

    public function down(): void
    {
        // No se eliminan sesiones ni auditorías automáticamente al revertir código.
    }
};
