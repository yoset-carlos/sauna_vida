<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class LimpiarSesiones extends Command
{
    protected $signature = 'sesiones:limpiar';

    protected $description = 'Retira sesiones nativas caducadas sin borrar auditoría ni datos de negocio';

    public function handle(): int
    {
        $limite = now()->subMinutes((int) config('session.lifetime'))->timestamp;
        $total = DB::table('sessions')->where('last_activity', '<', $limite)->delete();
        DB::table('user_session_controls')->whereNull('revoked_at')->where('expires_at', '<=', now())
            ->orderBy('user_id')->chunkById(100, function ($controles) {
                foreach ($controles as $control) {
                    DB::transaction(function () use ($control) {
                        \App\Models\User::withTrashed()->whereKey($control->user_id)->lockForUpdate()->firstOrFail();
                        // Un login puede haber renovado después de seleccionar el lote.
                        if (DB::table('user_session_controls')->where('user_id', $control->user_id)->whereNull('revoked_at')->where('expires_at', '<=', now())->exists()) {
                            app(\App\Services\SesionSeguraService::class)->revocar($control->user_id, null, 'vencimiento');
                        }
                    });
                }
            }, 'user_id');
        $this->info('Sesiones nativas caducadas retiradas: '.$total.'. Auditoría conservada.');

        return self::SUCCESS;
    }
}
