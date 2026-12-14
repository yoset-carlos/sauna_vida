<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\CajaController;
use App\Http\Controllers\Api\MovimientoCajaController;
use App\Models\Caja;
use App\Models\User;
use App\Services\CajaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CierreConcurrenteCajaTest extends TestCase
{
    private ?Caja $caja = null;

    private ?Caja $siguiente = null;

    private ?User $usuario = null;

    protected function setUp(): void
    {
        parent::setUp();
        if (! in_array(DB::getDatabaseName(), ['saunavida_ci', 'saunavida_ll01_test'], true)
            || app(CajaService::class)->getCajaActiva()) {
            $this->markTestSkipped('La prueba necesita un turno propio en una base efímera.');
        }

        $this->usuario = User::create([
            'username' => 'qa_cierre_'.uniqid(),
            'name' => 'QA-TEST Cierre concurrente',
            'rol' => 'Administrador',
            'password' => 'PruebaSoloCaja!2026',
        ]);
        $this->caja = app(CajaService::class)->abrirCaja($this->usuario->id, 100);
        auth('web')->setUser($this->usuario);
    }

    protected function tearDown(): void
    {
        while (DB::transactionLevel() > 0) {
            DB::rollBack();
        }
        foreach ([$this->siguiente, $this->caja] as $turno) {
            $turno?->movimientos()->delete();
            $turno?->delete();
        }
        $this->usuario?->forceDelete();

        parent::tearDown();
    }

    public function test_un_movimiento_que_espera_al_cierre_no_entra_en_el_turno_cerrado(): void
    {
        DB::beginTransaction();
        Caja::whereKey($this->caja->id)->lockForUpdate()->firstOrFail();

        $estado = $this->ejecutarEnOtraConexion('registrar', function () {
            $respuesta = app(CajaController::class)->cerrar($this->peticion([
                'saldo_fisico' => 100, 'desglose_efectivo' => [10000 => 1],
            ]));
            $this->assertSame(200, $respuesta->getStatusCode());
            $this->siguiente = app(CajaService::class)->abrirCaja($this->usuario->id, 50);
            DB::commit();
        });

        $this->assertSame(400, $estado);
        $this->assertSame(1, $this->caja->movimientos()->count());
        $this->assertEquals(100, $this->caja->fresh()->monto_final);
        $this->assertSame(1, $this->siguiente->movimientos()->count());
    }

    public function test_el_cierre_incluye_un_movimiento_confirmado_mientras_esperaba_el_turno(): void
    {
        DB::beginTransaction();
        Caja::whereKey($this->caja->id)->lockForUpdate()->firstOrFail();
        app(MovimientoCajaController::class)->store($this->peticion([
            'monto' => 20, 'tipo' => 'ingreso', 'descripcion' => 'QA-TEST Registrado antes del cierre',
        ]));

        $estado = $this->ejecutarEnOtraConexion('cerrar', function () {
            // Dar a la otra conexión tiempo para llegar al punto de espera del bloqueo.
            usleep(300000);
            DB::commit();
        });

        $this->assertSame(200, $estado);
        $this->assertSame('cerrada', $this->caja->fresh()->estado);
        $this->assertEquals(120, $this->caja->fresh()->monto_final);
        $this->assertEquals(0, $this->caja->fresh()->diferencia);
        $this->assertSame($this->usuario->id, $this->caja->fresh()->cerrado_por_user_id);
    }

    private function peticion(array $datos): Request
    {
        $request = Request::create('/', 'POST', $datos);
        $request->setUserResolver(fn () => $this->usuario);

        return $request;
    }

    private function ejecutarEnOtraConexion(string $accion, callable $alLeerTurno): int
    {
        $codigo = <<<'PHP'
            require 'vendor/autoload.php';
            $app = require 'bootstrap/app.php';
            $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
            $usuario = App\Models\User::findOrFail($argv[2]);
            auth('web')->setUser($usuario);
            Illuminate\Support\Facades\DB::listen(static function ($consulta) {
                static $notificado = false;
                if (!$notificado && str_starts_with($consulta->sql, 'select')
                    && str_contains($consulta->sql, 'from `cajas`')
                    && str_contains($consulta->sql, '`estado`')) {
                    $notificado = true;
                    echo "turno\n";
                    fflush(STDOUT);
                }
            });
            $cerrar = $argv[1] === 'cerrar';
            $request = Illuminate\Http\Request::create('/', 'POST', $cerrar
                ? ['saldo_fisico' => 120, 'desglose_efectivo' => [10000 => 1, 2000 => 1]]
                : ['monto' => 20, 'tipo' => 'ingreso', 'descripcion' => 'QA-TEST Movimiento que espera']);
            $request->setUserResolver(fn () => $usuario);
            $respuesta = $cerrar
                ? app(App\Http\Controllers\Api\CajaController::class)->cerrar($request)
                : app(App\Http\Controllers\Api\MovimientoCajaController::class)->store($request);
            echo ($respuesta instanceof App\Models\MovimientoCaja ? 201 : $respuesta->getStatusCode())."\n";
            PHP;
        $proceso = proc_open(
            [PHP_BINARY, '-r', $codigo, $accion, (string) $this->usuario->id],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $tuberias,
            base_path(),
        );
        $this->assertIsResource($proceso);
        fclose($tuberias[0]);
        stream_set_timeout($tuberias[1], 20);
        try {
            $this->assertSame("turno\n", fgets($tuberias[1]));
            $alLeerTurno();
            $salida = trim(stream_get_contents($tuberias[1]));
            $this->assertTrue(ctype_digit($salida), $salida);

            return (int) $salida;
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            proc_terminate($proceso);
            fclose($tuberias[1]);
            fclose($tuberias[2]);
            proc_close($proceso);
        }
    }
}
