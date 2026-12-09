<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Usuario;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class IdentificacionIngresoTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        DB::statement('CREATE TABLE roles (id INTEGER PRIMARY KEY,nombre TEXT,activo INTEGER)');
        DB::statement('CREATE TABLE usuario_roles (usuario_id INTEGER,rol_id INTEGER)');
        DB::statement('CREATE TABLE clientes (id INTEGER PRIMARY KEY,dni TEXT,nombre_completo TEXT,es_academia INTEGER,telefono TEXT)');
        DB::statement('CREATE TABLE ingresos (id INTEGER PRIMARY KEY,cliente_activo INTEGER,codigo TEXT,fecha_ingreso TEXT)');
        DB::insert("INSERT INTO roles VALUES(1,'RECEPCIONISTA',1),(2,'COCINA',1)");
        DB::insert('INSERT INTO usuario_roles VALUES(9701,1),(9702,2)');
        DB::insert("INSERT INTO clientes VALUES(1,'91919191','Cliente QA',0,'privado')");
        Http::preventStrayRequests();
    }

    private function usuario(int $id): void
    {
        $u = new Usuario;
        $u->id = $id;
        $this->actingAs($u, 'api');
    }

    public function test_identificar_exige_sesion_y_rol_de_recepcion(): void
    {
        $this->getJson('/ingresos/identificar?dni=91919191')->assertStatus(401);
        $this->usuario(9702);
        $this->getJson('/ingresos/identificar?dni=91919191')->assertStatus(403);
        $this->getJson('/productos/ingreso')->assertStatus(403);
        Http::assertNothingSent();
    }

    public function test_una_respuesta_local_entrega_cliente_y_cuenta_sin_proveedor_externo(): void
    {
        $this->usuario(9701);
        DB::insert("INSERT INTO ingresos VALUES(8,1,'ING-2026-00008','2026-12-09 00:00:00')");
        $res = $this->getJson('/ingresos/identificar?dni=91919191')->assertOk()->assertJsonPath('data.ingreso.id', 8);
        $this->assertSame(['id', 'dni', 'nombre_completo', 'es_academia'], array_keys($res->json('data.cliente')));
        $this->assertArrayNotHasKey('telefono', $res->json('data.cliente'));
        Http::assertNothingSent();
    }

    public function test_cliente_sin_cuenta_y_dni_desconocido(): void
    {
        $this->usuario(9701);
        $this->getJson('/ingresos/identificar?dni=91919191')->assertOk()->assertJsonPath('data.ingreso', null)->assertJsonPath('data.cliente.id', 1);
        $this->getJson('/ingresos/identificar?dni=91919192')->assertOk()->assertJsonPath('data.cliente', null);
        Http::assertNothingSent();
    }

    public function test_rechaza_dni_invalido(): void
    {
        $this->usuario(9701);
        $this->getJson('/ingresos/identificar?dni=abc')->assertStatus(422);
        Http::assertNothingSent();
    }
}
