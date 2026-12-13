<?php

namespace Tests\Feature;

use App\Authorization\CatalogoPermisos;
use App\Authorization\PermisosEfectivos;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Tests\TestCase;

class CatalogoPermisosTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        DB::beginTransaction();
    }

    protected function tearDown(): void
    {
        DB::rollBack();
        parent::tearDown();
    }

    private function trabajador(string $rol): User
    {
        return User::create(['name' => 'QA-TEST Permisos', 'username' => 'QA-TEST-permisos-'.uniqid(), 'rol' => $rol, 'password' => 'PruebaPermiso123!']);
    }

    public function test_catalogo_tiene_los_95_codigos_aprobados_y_contratos_coincidentes(): void
    {
        $catalogo = app(CatalogoPermisos::class);
        $this->assertCount(95, $catalogo->todos());
        $this->assertCount(25, $catalogo->codigos('base'));
        $this->assertCount(46, $catalogo->codigos('adicional'));
        $this->assertCount(24, $catalogo->codigos('reservado'));
        $this->assertSame($catalogo->codigos(), DB::table('permissions')->orderBy('id')->pluck('code')->all());
    }

    public function test_recepcion_hereda_solo_base_y_administrador_solo_codigos_conocidos(): void
    {
        $recepcion = $this->trabajador('Recepcionista');
        $admin = $this->trabajador('Administrador');
        foreach (app(CatalogoPermisos::class)->todos() as $codigo => $permiso) {
            $this->assertSame($permiso['tipo'] === 'base', Gate::forUser($recepcion)->allows($codigo), $codigo);
            $this->assertTrue(Gate::forUser($admin)->allows($codigo), $codigo);
        }
        $this->assertFalse(Gate::forUser($admin)->allows('capacidad.inventada'));
    }

    public function test_asignacion_base_de_datos_no_concede_reservados_ni_desconocidos(): void
    {
        $usuario = $this->trabajador('Recepcionista');
        foreach (['caja.abrir', 'inventario.ver_costos', 'capacidad.inventada'] as $codigo) {
            $id = DB::table('permissions')->where('code', $codigo)->value('id') ?? DB::table('permissions')->insertGetId(['code' => $codigo, 'name' => 'Ficticio', 'module' => 'QA', 'delegable' => true]);
            DB::table('permissions')->where('id', $id)->update(['delegable' => true]);
            DB::table('user_permissions')->insert(['user_id' => $usuario->id, 'permission_id' => $id, 'granted_at' => now()]);
        }
        $this->assertTrue(Gate::forUser($usuario)->allows('caja.abrir'));
        $this->assertFalse(Gate::forUser($usuario)->allows('inventario.ver_costos'));
        $this->assertFalse(Gate::forUser($usuario)->allows('capacidad.inventada'));
    }

    public function test_alias_admin_roles_desconocidos_y_bajas_se_resuelven_sin_escalar(): void
    {
        $servicio = app(PermisosEfectivos::class);
        $this->assertCount(95, $servicio->para($this->trabajador(' Admin ')));
        $desconocido = $this->trabajador('Superadministrador');
        $this->assertSame([], $servicio->para($desconocido));
        $admin = $this->trabajador('Administrador');
        $admin->delete();
        $this->assertSame([], $servicio->para($admin));
    }

    public function test_no_hay_una_consulta_por_cada_comprobacion_de_permiso(): void
    {
        $usuario = $this->trabajador('Recepcionista');
        DB::enableQueryLog();
        DB::flushQueryLog();
        foreach (app(CatalogoPermisos::class)->codigos() as $codigo) Gate::forUser($usuario)->allows($codigo);
        $consultas = DB::getQueryLog();
        DB::disableQueryLog();
        $this->assertCount(1, $consultas);
    }
}
