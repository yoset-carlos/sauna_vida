<?php

namespace Tests\Feature;

use App\Models\MovimientoCaja;
use Illuminate\Support\Str;
use Tests\SaunaVidaTestCase;

class ContinuidadSesionTest extends SaunaVidaTestCase
{
    public function test_comprobacion_y_reintento_explicito_del_mismo_uuid_no_duplican_cobro(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $uuid = (string) Str::uuid();
        $this->comoAdmin()->getJson('/api/sesion/operacion?uuid='.$uuid)->assertOk()->assertJsonPath('registrado', false);
        $datos = ['uuid' => $uuid, 'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id, 'monto_total' => 10, 'medio_pago' => 'efectivo'];
        $pago = $this->comoAdmin()->postJson('/api/pagos', $datos)->assertOk()->json('pago.id');
        $this->comoAdmin()->getJson('/api/sesion/operacion?uuid='.$uuid)->assertOk()->assertJsonPath('registrado', true)->assertJsonPath('pago.id', $pago);
        $this->comoAdmin()->postJson('/api/pagos', $datos)->assertOk()->assertJsonPath('duplicado', true)->assertJsonPath('pago.id', $pago);
        $this->assertSame(1, MovimientoCaja::where('pago_id', $pago)->count());
    }

    public function test_cambiar_trabajador_conserva_la_misma_caja(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $this->comoAdmin()->postJson('/api/logout')->assertOk();
        $this->comoRecepcion()->getJson('/api/caja/estado')->assertOk()->assertJsonPath('caja.id', $caja->id)->assertJsonPath('abierta', true);
        $this->assertSame('abierta', $caja->fresh()->estado);
    }

    public function test_csrf_invalido_rechaza_un_cobro_sin_movimientos(): void
    {
        $this->comoAdmin();
        $antes = MovimientoCaja::count();
        $this->app->detectEnvironment(fn () => 'local');
        try {
            $this->withHeader('X-CSRF-TOKEN', 'csrf-ficticio-incorrecto')->postJson('/api/pagos', ['cliente_id' => 0, 'monto_total' => 10, 'medio_pago' => 'efectivo'])->assertStatus(419);
            $this->assertSame($antes, MovimientoCaja::count());
        } finally {
            $this->app->detectEnvironment(fn () => 'testing');
        }
    }
}
