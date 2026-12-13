<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\RateLimiter;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\SaunaVidaTestCase;

/**
 * Autenticacion, tokens y control de rol.
 *
 * Las cinco rutas protegidas por el middleware `rol:Administrador` son el unico control
 * de rol real del backend; el resto de la API queda abierta a cualquier usuario
 * autenticado. Estas pruebas fijan esa frontera para que no se mueva por accidente.
 */
class AuthTest extends SaunaVidaTestCase
{
    public function test_login_con_credenciales_validas_devuelve_token(): void
    {
        $this->postJson('/api/login', [
            'username' => 'qa_admin',
            'password' => 'QaPrueba2026!',
        ])
            ->assertOk()
            ->assertJsonStructure(['sesion' => ['vence_en', 'aviso_minutos'], 'user' => ['id', 'username', 'rol']])
            ->assertJsonPath('user.rol', 'Administrador');
    }

    /** El hash nunca debe salir por la API: User::$hidden lo oculta. */
    public function test_login_no_expone_el_hash_de_la_contrasena(): void
    {
        $respuesta = $this->postJson('/api/login', [
            'username' => 'qa_admin',
            'password' => 'QaPrueba2026!',
        ])->assertOk();

        $this->assertArrayNotHasKey('password', $respuesta->json('user'));
        $this->assertArrayNotHasKey('remember_token', $respuesta->json('user'));
    }

    public function test_login_con_contrasena_incorrecta_falla(): void
    {
        $this->postJson('/api/login', [
            'username' => 'qa_admin',
            'password' => 'no-es-esta',
        ])->assertStatus(422)->assertJsonValidationErrors('username');
    }

    /** SoftDeletes: dar de baja a alguien tiene que cerrarle la puerta. */
    public function test_un_usuario_dado_de_baja_no_puede_entrar(): void
    {
        $usuario = User::create([
            'name' => self::PREFIJO.' Baja',
            'username' => 'qa_baja_'.uniqid(),
            'password' => 'QaPrueba2026!',
            'rol' => 'Recepcionista',
        ]);

        $this->postJson('/api/login', ['username' => $usuario->username, 'password' => 'QaPrueba2026!'])
            ->assertOk();

        $usuario->delete();

        $this->postJson('/api/login', ['username' => $usuario->username, 'password' => 'QaPrueba2026!'])
            ->assertStatus(422);

        \Illuminate\Support\Facades\DB::table('auth_session_events')->where('user_id', $usuario->id)->delete();
        \Illuminate\Support\Facades\DB::table('user_session_controls')->where('user_id', $usuario->id)->delete();
        User::withTrashed()->where('id', $usuario->id)->forceDelete();
    }

    /**
     * A-10: el freno a la fuerza bruta cuenta SOLO los intentos fallidos. Un throttle de
     * ruta contaria tambien los correctos, y en produccion todas las terminales del local
     * salen por la misma IP: una tarde con movimiento dejaria a recepcion fuera.
     */
    public function test_entrar_bien_muchas_veces_seguidas_nunca_bloquea(): void
    {
        RateLimiter::clear('login:qa_admin|127.0.0.1');

        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/login', [
                'username' => 'qa_admin', 'password' => 'QaPrueba2026!',
            ])->assertOk();
        }
    }

    public function test_los_intentos_fallidos_acaban_bloqueando(): void
    {
        $usuario = User::create([
            'name' => self::PREFIJO.' Bloqueo',
            'username' => 'qa_bloq_'.uniqid(),
            'password' => 'QaPrueba2026!',
            'rol' => 'Recepcionista',
        ]);

        for ($i = 0; $i < 6; $i++) {
            $this->postJson('/api/login', [
                'username' => $usuario->username, 'password' => 'clave-mala',
            ])->assertStatus(422);
        }

        $this->postJson('/api/login', [
            'username' => $usuario->username, 'password' => 'clave-mala',
        ])->assertStatus(429);

        // Ni siquiera la clave correcta pasa mientras dura el bloqueo.
        $this->postJson('/api/login', [
            'username' => $usuario->username, 'password' => 'QaPrueba2026!',
        ])->assertStatus(429);

        RateLimiter::clear('login:'.strtolower($usuario->username).'|127.0.0.1');
        \Illuminate\Support\Facades\DB::table('auth_session_events')->where('user_id', $usuario->id)->delete();
        \Illuminate\Support\Facades\DB::table('user_session_controls')->where('user_id', $usuario->id)->delete();
        User::withTrashed()->where('id', $usuario->id)->forceDelete();
    }

    /** El bloqueo es por usuario, no por IP a secas: no puede arrastrar a los demas. */
    public function test_bloquear_a_un_usuario_no_afecta_a_los_demas(): void
    {
        $victima = 'qa_otro_'.uniqid();

        for ($i = 0; $i < 8; $i++) {
            $this->postJson('/api/login', ['username' => $victima, 'password' => 'x']);
        }

        $this->postJson('/api/login', [
            'username' => 'qa_admin', 'password' => 'QaPrueba2026!',
        ])->assertOk();

        RateLimiter::clear('login:'.$victima.'|127.0.0.1');
    }

    public function test_sin_token_las_rutas_protegidas_devuelven_401(): void
    {
        $this->withHeader('Accept', 'application/json')
            ->getJson('/api/caja/estado')
            ->assertStatus(401);
    }

    /**
     * A-12: sin `Accept: application/json`, Authenticate::redirectTo intenta route('login'),
     * que no existe porque el proyecto no usa routes/web.php. Debe seguir siendo 401.
     */
    public function test_sin_cabecera_accept_tambien_devuelve_401_y_no_500(): void
    {
        $this->get('/api/user')->assertStatus(401);
    }

    // ── Control de rol ───────────────────────────────────────────────────────

    #[DataProvider('rutasSoloDeAdministrador')]
    public function test_recepcion_no_alcanza_las_rutas_de_administrador(string $ruta): void
    {
        $this->comoRecepcion()->getJson($ruta)->assertStatus(403);
    }

    #[DataProvider('rutasSoloDeAdministrador')]
    public function test_administrador_si_alcanza_esas_rutas(string $ruta): void
    {
        $this->comoAdmin()->getJson($ruta)->assertOk();
    }

    public static function rutasSoloDeAdministrador(): array
    {
        return [
            'compras' => ['/api/compras'],
            'proveedores' => ['/api/proveedores'],
            'costos pendientes' => ['/api/inventario/costos-pendientes'],
            'ganancias' => ['/api/reportes/ganancias'],
        ];
    }

    /**
     * A-01: UserController::index era el unico metodo sin soloAdministrador(), asi que
     * recepcion obtenia la nomina completa con roles.
     */
    public function test_recepcion_no_puede_listar_usuarios(): void
    {
        $this->comoRecepcion()->getJson('/api/users')->assertStatus(403);
    }

    public function test_administrador_si_puede_listar_usuarios(): void
    {
        $this->comoAdmin()->getJson('/api/users')->assertOk();
    }

    public function test_recepcion_no_puede_crear_usuarios(): void
    {
        $this->comoRecepcion()->postJson('/api/users', [
            'name' => self::PREFIJO.' Intruso',
            'username' => 'qa_intruso_'.uniqid(),
            'password' => 'QaPrueba2026!',
            'password_confirmation' => 'QaPrueba2026!',
            'rol' => 'Administrador',
        ])->assertStatus(403);
    }

    /**
     * VerificarRol acepta 'Admin' como alias porque las bases armadas a mano usan ese
     * valor. UserController::soloAdministrador debe aceptarlo igual, o el mismo usuario
     * entra a /compras y queda fuera de /users.
     */
    public function test_el_alias_admin_vale_igual_que_administrador(): void
    {
        $usuario = User::create([
            'name' => self::PREFIJO.' Alias',
            'username' => 'qa_alias_'.uniqid(),
            'password' => 'QaPrueba2026!',
            'rol' => 'Admin',
        ]);

        $this->withHeader('Accept', 'application/json')->autorizarSesion($usuario)
            ->getJson('/api/compras')->assertOk();

        $this->withHeader('Accept', 'application/json')->autorizarSesion($usuario)
            ->getJson('/api/users')->assertOk();

        \Illuminate\Support\Facades\DB::table('auth_session_events')->where('user_id', $usuario->id)->delete();
        \Illuminate\Support\Facades\DB::table('user_session_controls')->where('user_id', $usuario->id)->delete();
        User::withTrashed()->where('id', $usuario->id)->forceDelete();
    }

    // ── Ruta abierta que no deberia existir ──────────────────────────────────

    /**
     * A-02: GET /fix-caja esta fuera del grupo auth:sanctum y ejecuta un DELETE sobre
     * movimientos_caja. Cualquiera con la URL puede borrar datos financieros.
     */
    public function test_no_existe_una_ruta_publica_que_borre_movimientos(): void
    {
        $this->withHeader('Accept', 'application/json')
            ->get('/api/fix-caja')
            ->assertStatus(404);
    }
}
