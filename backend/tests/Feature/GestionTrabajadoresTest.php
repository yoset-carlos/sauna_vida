<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\SesionSeguraService;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

class GestionTrabajadoresTest extends SaunaVidaTestCase
{
    protected function setUp(): void { parent::setUp(); DB::beginTransaction(); }
    protected function tearDown(): void { DB::rollBack(); parent::tearDown(); }

    private function trabajador(): User
    {
        return User::create(['name' => 'QA-TEST Trabajador', 'username' => 'QA-TEST-gestion-'.uniqid(), 'rol' => 'Recepcionista', 'password' => 'ClaveFicticia123!']);
    }

    public function test_crear_recepcionista_base_no_exige_password_admin_pero_crear_admin_si(): void
    {
        $datos = ['name' => 'QA-TEST Alta', 'username' => 'QA-TEST-alta-'.uniqid(), 'rol' => 'Recepcionista', 'password' => 'ClaveFicticia123!', 'password_confirmation' => 'ClaveFicticia123!'];
        $this->comoAdmin()->postJson('/api/users', $datos)->assertCreated();
        $datos['rol'] = 'Administrador'; $datos['username'] .= '-admin';
        $this->comoAdmin()->postJson('/api/users', $datos)->assertUnprocessable()->assertJsonValidationErrors('confirmacion_password');
        $datos['confirmacion_password'] = 'QaPrueba2026!';
        $this->comoAdmin()->postJson('/api/users', $datos)->assertCreated()->assertJsonMissingPath('user.password');
    }

    public function test_nombre_solo_conserva_sesion_y_cambio_sensible_exige_confirmacion(): void
    {
        $usuario = $this->trabajador();
        app(SesionSeguraService::class)->iniciar($usuario, 'ClaveFicticia123!', 'referencia-gestion-ficticia');
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id, ['name' => 'QA-TEST Nombre cambiado'])->assertOk();
        $this->assertTrue(app(SesionSeguraService::class)->vigente($usuario->id, 'referencia-gestion-ficticia'));
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id, ['rol' => 'Administrador'])->assertUnprocessable();
        $this->assertSame('Recepcionista', $usuario->fresh()->rol);
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id, ['rol' => 'Administrador', 'confirmacion_password' => 'QaPrueba2026!'])->assertOk();
        $this->assertFalse(app(SesionSeguraService::class)->vigente($usuario->id, 'referencia-gestion-ficticia'));
    }

    public function test_concesion_auditoria_y_revocacion_son_atomicas_y_no_admiten_privilegios_reservados(): void
    {
        $usuario = $this->trabajador();
        app(SesionSeguraService::class)->iniciar($usuario, 'ClaveFicticia123!', 'permiso-ficticio');
        $datos = ['permisos' => ['caja.abrir'], 'motivo' => 'Asignación ficticia de prueba', 'confirmacion_password' => 'incorrecta'];
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id.'/permisos', $datos)->assertUnprocessable();
        $this->assertSame(0, $usuario->permisosAdicionales()->count());
        $this->assertTrue(app(SesionSeguraService::class)->vigente($usuario->id, 'permiso-ficticio'));
        $datos['confirmacion_password'] = 'QaPrueba2026!';
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id.'/permisos', $datos)->assertOk();
        $this->assertSame(['caja.abrir'], $usuario->permisosAdicionales()->pluck('code')->all());
        $this->assertFalse(app(SesionSeguraService::class)->vigente($usuario->id, 'permiso-ficticio'));
        $datos['permisos'] = ['inventario.ver_costos'];
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id.'/permisos', $datos)->assertUnprocessable();
        $datos['permisos'] = ['desconocido.inventado'];
        $this->comoAdmin()->putJson('/api/users/'.$usuario->id.'/permisos', $datos)->assertUnprocessable();
        $auditoria = json_encode(DB::table('permission_audit_events')->where('target_user_id', $usuario->id)->get());
        foreach (['QaPrueba2026!', 'ClaveFicticia123!', 'incorrecta', 'permiso-ficticio'] as $secreto) $this->assertStringNotContainsString($secreto, $auditoria);
    }

    public function test_recepcion_no_puede_autoasignarse_permisos_ni_ver_catalogo(): void
    {
        $this->comoRecepcion()->getJson('/api/permisos/catalogo')->assertForbidden();
        $this->comoRecepcion()->putJson('/api/users/'.$this->recepcionista->id.'/permisos', ['permisos' => ['caja.abrir'], 'confirmacion_password' => 'QaPrueba2026!', 'motivo' => 'Intento ficticio'])->assertForbidden();
        $this->assertSame(0, $this->recepcionista->permisosAdicionales()->count());
    }

    public function test_baja_y_reactivacion_no_recuperan_permisos_ni_sesiones_sin_revision(): void
    {
        $usuario = $this->trabajador();
        app(SesionSeguraService::class)->iniciar($usuario, 'ClaveFicticia123!', 'baja-ficticia');
        $idPermiso = DB::table('permissions')->where('code', 'caja.abrir')->value('id');
        $usuario->permisosAdicionales()->attach($idPermiso, ['granted_by' => $this->admin->id, 'granted_at' => now()]);
        $this->comoAdmin()->deleteJson('/api/users/'.$usuario->id, ['confirmacion_password' => 'QaPrueba2026!'])->assertOk();
        $this->assertNotNull($usuario->fresh()->deleted_at);
        $this->comoAdmin()->postJson('/api/users/'.$usuario->id.'/restaurar', ['confirmacion_password' => 'QaPrueba2026!'])->assertUnprocessable();
        $this->comoAdmin()->postJson('/api/users/'.$usuario->id.'/restaurar', ['confirmacion_password' => 'QaPrueba2026!', 'permisos' => []])->assertOk();
        $this->assertNull($usuario->fresh()->deleted_at);
        $this->assertSame(0, $usuario->permisosAdicionales()->count());
        $this->assertFalse(app(SesionSeguraService::class)->vigente($usuario->id, 'baja-ficticia'));
    }

    public function test_no_se_puede_retirar_el_ultimo_administrador_dentro_del_bloqueo(): void
    {
        // Solo esta conexión ve el escenario; el rollback deja intactos los roles reales.
        DB::table('users')->where('id', '!=', $this->admin->id)->whereRaw("LOWER(TRIM(rol)) IN ('administrador','admin')")->update(['rol' => 'Recepcionista']);
        $this->comoAdmin()->putJson('/api/users/'.$this->admin->id, ['rol' => 'Recepcionista', 'confirmacion_password' => 'QaPrueba2026!'])->assertUnprocessable();
        $this->assertSame('Administrador', $this->admin->fresh()->rol);
    }
}
