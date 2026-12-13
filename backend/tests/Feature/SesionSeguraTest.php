<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\SesionSeguraService;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SesionSeguraTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        DB::beginTransaction();
    }

    protected function tearDown(): void
    {
        $this->travelBack();
        DB::rollBack();
        parent::tearDown();
    }

    private function usuario(): User
    {
        return User::create(['name' => 'QA-TEST Sesión', 'username' => 'qa_sesion_'.bin2hex(random_bytes(6)), 'password' => 'PruebaSesion123!', 'rol' => 'Recepcionista']);
    }

    public function test_nuevo_inicio_invalida_el_anterior_y_respeta_vencimiento_absoluto(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'sesion-ficticia-uno');
        $this->assertTrue($servicio->vigente($usuario->id, 'sesion-ficticia-uno'));
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'sesion-ficticia-dos');
        $this->assertFalse($servicio->vigente($usuario->id, 'sesion-ficticia-uno'));
        $this->assertTrue($servicio->vigente($usuario->id, 'sesion-ficticia-dos'));
        $this->travel(721)->minutes();
        $this->assertFalse($servicio->vigente($usuario->id, 'sesion-ficticia-dos'));
    }

    public function test_cierre_antiguo_no_revoca_sesion_nueva(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'sesion-nueva');
        $this->assertFalse($servicio->revocar($usuario->id, $usuario->id, 'prueba', 'sesion-vieja'));
        $this->assertTrue($servicio->vigente($usuario->id, 'sesion-nueva'));
        $this->assertTrue($servicio->revocar($usuario->id, $usuario->id, 'prueba'));
        $this->assertFalse($servicio->vigente($usuario->id, 'sesion-nueva'));
    }

    public function test_login_no_devuelve_bearer(): void
    {
        $usuario = $this->usuario();
        $this->postJson('/api/login', ['username' => $usuario->username, 'password' => 'PruebaSesion123!'])
            ->assertOk()->assertJsonMissingPath('access_token')->assertJsonStructure(['user', 'sesion' => ['vence_en', 'aviso_minutos']]);
    }

    public function test_bearer_legado_no_autentica_la_spa(): void
    {
        $usuario = $this->usuario();
        $token = $usuario->createToken('prueba')->plainTextToken;
        $this->withToken($token)->getJson('/api/user')->assertUnauthorized();
    }

    public function test_cambiar_solo_nombre_mantiene_y_cambiar_username_revoca(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'prueba-cambios');
        $usuario->update(['name' => 'QA-TEST Otro nombre']);
        $this->assertTrue($servicio->vigente($usuario->id, 'prueba-cambios'));
        $usuario->update(['username' => $usuario->username.'_nuevo']);
        $this->assertFalse($servicio->vigente($usuario->id, 'prueba-cambios'));
    }

    public function test_renovacion_exige_sesion_vigente_y_clave_correcta(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'anterior');
        $servicio->renovar($usuario, 'PruebaSesion123!', 'anterior', 'nueva');
        $this->assertFalse($servicio->vigente($usuario->id, 'anterior'));
        $this->assertTrue($servicio->vigente($usuario->id, 'nueva'));
        try {
            $servicio->iniciar($usuario, 'incorrecta', 'otra');
            $this->fail('Debió rechazar la contraseña');
        } catch (\Illuminate\Validation\ValidationException $e) {
            $this->assertTrue($servicio->vigente($usuario->id, 'nueva'));
        }
    }

    public function test_configuracion_invalida_falla_segura(): void
    {
        config(['sesiones.duracion' => '1.5']);
        $this->expectException(\RuntimeException::class);
        app(SesionSeguraService::class)->duracion();
    }

    public function test_baja_y_reactivacion_no_restauran_autorizacion(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'antes-de-baja');
        $usuario->delete();
        $this->assertFalse($servicio->vigente($usuario->id, 'antes-de-baja'));
        $usuario->restore();
        $this->assertFalse($servicio->vigente($usuario->id, 'antes-de-baja'));
    }

    public function test_cambios_de_rol_y_contrasena_revocan_y_auditan_sin_credenciales(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'antes-del-rol');
        $usuario->update(['rol' => 'Administrador']);
        $this->assertFalse($servicio->vigente($usuario->id, 'antes-del-rol'));
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'antes-de-clave');
        $usuario->update(['password' => 'OtraClaveFicticia123!']);
        $this->assertFalse($servicio->vigente($usuario->id, 'antes-de-clave'));
        $auditoria = json_encode(DB::table('auth_session_events')->where('user_id', $usuario->id)->get());
        foreach (['PruebaSesion123!', 'OtraClaveFicticia123!', 'antes-del-rol', 'antes-de-clave'] as $dato) {
            $this->assertStringNotContainsString($dato, $auditoria);
        }
    }

    public function test_limpieza_no_es_necesaria_para_rechazar_vencimiento(): void
    {
        $usuario = $this->usuario();
        $servicio = app(SesionSeguraService::class);
        $servicio->iniciar($usuario, 'PruebaSesion123!', 'sesion-caducada');
        DB::table('sessions')->insert(['id' => 'sesion-caducada', 'user_id' => $usuario->id, 'payload' => '', 'last_activity' => now()->subDays(2)->timestamp]);
        $this->travel(721)->minutes();
        $this->assertFalse($servicio->vigente($usuario->id, 'sesion-caducada'));
        $eventos = DB::table('auth_session_events')->where('user_id', $usuario->id)->count();
        $this->artisan('sesiones:limpiar')->assertSuccessful();
        $this->assertFalse(DB::table('sessions')->where('id', 'sesion-caducada')->exists());
        $this->assertSame($eventos + 1, DB::table('auth_session_events')->where('user_id', $usuario->id)->count());
    }

    public function test_csrf_no_se_omite_por_sec_fetch_site_same_origin_en_laravel_13(): void
    {
        $middleware = new class(app(), app('encrypter')) extends \App\Http\Middleware\VerifyCsrfToken
        {
            protected function runningUnitTests(): bool
            {
                return false;
            }
        };

        $crearSolicitud = function (?string $csrfHeader = null): \Illuminate\Http\Request {
            $req = \Illuminate\Http\Request::create('/api/pagos', 'POST');
            $sesion = app('session')->driver('array');
            $sesion->start();
            $req->setLaravelSession($sesion);
            $req->headers->set('Sec-Fetch-Site', 'same-origin');
            if ($csrfHeader !== null) {
                $req->headers->set('X-CSRF-TOKEN', $csrfHeader);
            }

            return $req;
        };

        // 1. Sin token CSRF pero con Sec-Fetch-Site: same-origin -> debe rechazarse (419).
        try {
            $middleware->handle($crearSolicitud(null), fn () => response()->json(['ok' => true]));
            $this->fail('Debió rechazar la mutación sin token CSRF aunque lleve Sec-Fetch-Site: same-origin.');
        } catch (\Illuminate\Session\TokenMismatchException) {
            $this->assertTrue(true);
        }

        // 2. Con token CSRF inválido y Sec-Fetch-Site: same-origin -> debe rechazarse (419).
        try {
            $middleware->handle($crearSolicitud('token-invalido'), fn () => response()->json(['ok' => true]));
            $this->fail('Debió rechazar la mutación con token CSRF inválido.');
        } catch (\Illuminate\Session\TokenMismatchException) {
            $this->assertTrue(true);
        }

        // 3. Con token CSRF válido de la sesión -> se autoriza.
        $reqValida = $crearSolicitud(null);
        $reqValida->headers->set('X-CSRF-TOKEN', $reqValida->session()->token());
        $respuesta = $middleware->handle($reqValida, fn () => response()->json(['ok' => true]));
        $this->assertSame(200, $respuesta->getStatusCode());
    }
}
