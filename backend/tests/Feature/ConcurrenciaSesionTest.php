<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\SesionSeguraService;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ConcurrenciaSesionTest extends TestCase
{
    public function test_dos_conexiones_en_competencia_dejan_una_sola_autorizacion(): void
    {
        $usuario = User::create(['name' => 'QA-TEST Concurrencia sesión', 'username' => 'qa_concurrente_'.bin2hex(random_bytes(5)), 'password' => 'PruebaSesion123!', 'rol' => 'Recepcionista']);
        $procesos = [];
        try {
            DB::beginTransaction();
            User::whereKey($usuario->id)->lockForUpdate()->firstOrFail();
            // Ambos procesos anuncian estar listos mientras el padre retiene el bloqueo.
            $codigo = 'require "vendor/autoload.php"; $app=require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); echo "listo\\n"; fflush(STDOUT); app(App\\Services\\SesionSeguraService::class)->iniciar(App\\Models\\User::findOrFail((int)$argv[1]), "PruebaSesion123!", $argv[2]); echo "fin\\n";';
            foreach (['concurrente-uno', 'concurrente-dos'] as $id) {
                $proceso = proc_open([PHP_BINARY, '-r', $codigo, (string) $usuario->id, $id], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $tuberias, base_path());
                $this->assertIsResource($proceso);
                fclose($tuberias[0]);
                $procesos[] = [$proceso, $tuberias];
            }
            foreach ($procesos as [, $tuberias]) {
                stream_set_timeout($tuberias[1], 20);
                $this->assertSame("listo\n", fgets($tuberias[1]));
            }
            DB::commit();
            foreach ($procesos as [$proceso, $tuberias]) {
                $this->assertSame("fin\n", stream_get_contents($tuberias[1]));
                fclose($tuberias[1]);
                fclose($tuberias[2]);
                $this->assertSame(0, proc_close($proceso));
            }
            $procesos = [];
            $servicio = app(SesionSeguraService::class);
            $validas = (int) $servicio->vigente($usuario->id, 'concurrente-uno') + (int) $servicio->vigente($usuario->id, 'concurrente-dos');
            $this->assertSame(1, $validas);
            $this->assertSame(1, DB::table('user_session_controls')->where('user_id', $usuario->id)->count());
        } finally {
            if (DB::transactionLevel()) {
                DB::rollBack();
            }
            foreach ($procesos as [$proceso, $tuberias]) {
                @proc_terminate($proceso);
                foreach ($tuberias as $tuberia) {
                    if (is_resource($tuberia)) {
                        fclose($tuberia);
                    }
                } @proc_close($proceso);
            }
            DB::table('auth_session_events')->where('user_id', $usuario->id)->delete();
            DB::table('user_session_controls')->where('user_id', $usuario->id)->delete();
            $usuario->forceDelete();
        }
    }
}
