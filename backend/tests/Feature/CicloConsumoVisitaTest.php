<?php

namespace Tests\Feature;

use App\Models\ConsumoVisita;
use App\Models\Servicio;
use Tests\SaunaVidaTestCase;

class CicloConsumoVisitaTest extends SaunaVidaTestCase
{
    public function test_una_visita_finalizada_no_admite_iniciar_servicios_ni_modificar_pedidos(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $servicio = $this->crearServicioConTemporizador();
        $producto = $this->crearProductoDePrueba(precio: 6, requierePreparacion: true);
        $servicioId = $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'servicio_id' => $servicio->id, 'cantidad' => 1,
        ])->assertCreated()->json('consumo.id');
        $pedidoId = $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 1,
        ])->assertCreated()->json('consumo.id');

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", [
            'forzar' => true, 'motivo' => 'QA-TEST cerrar visita para validar consumos',
        ])->assertOk();
        $this->comoAdmin()->postJson("/api/consumos/{$servicioId}/iniciar")->assertUnprocessable();
        $this->comoAdmin()->patchJson("/api/consumos/{$pedidoId}/entregar")->assertUnprocessable();
        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'servicio_id' => $servicio->id, 'cantidad' => 1,
        ])->assertUnprocessable();
        $this->comoAdmin()->postJson('/api/consumos/multa', [
            'visita_id' => $visita->id, 'monto' => 15, 'descripcion' => 'QA-TEST Cargo tardío',
        ])->assertUnprocessable();

        $this->assertNull(ConsumoVisita::findOrFail($servicioId)->inicio_tiempo);
        $this->assertSame('pendiente', ConsumoVisita::findOrFail($pedidoId)->estado);
        $this->assertSame(3, $visita->consumos()->count());
    }

    public function test_el_temporizador_conserva_su_inicio_cuando_se_repite_la_solicitud(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $servicio = $this->crearServicioConTemporizador();
        $consumoId = $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'servicio_id' => $servicio->id, 'cantidad' => 1,
        ])->assertCreated()->json('consumo.id');

        $this->comoAdmin()->postJson("/api/consumos/{$consumoId}/iniciar")
            ->assertOk()->assertJsonStructure(['inicio_tiempo']);
        $inicio = ConsumoVisita::findOrFail($consumoId)->getRawOriginal('inicio_tiempo');
        $this->assertNotNull($inicio);
        $this->travel(1)->minutes();
        try {
            $this->comoAdmin()->postJson("/api/consumos/{$consumoId}/iniciar")->assertUnprocessable();
            $this->assertSame($inicio, ConsumoVisita::findOrFail($consumoId)->getRawOriginal('inicio_tiempo'));
        } finally {
            $this->travelBack();
        }
    }

    public function test_un_consumo_posterior_al_adelanto_se_cobra_en_la_misma_visita(): void
    {
        $visita = $this->crearVisitaDePrueba(['monto_pago' => 10, 'medio_pago' => 'efectivo']);
        $producto = $this->crearProductoDePrueba(precio: 6);

        $this->assertSame('activo', $visita->estado);
        $this->assertEquals(10, $visita->pagos()->sum('monto_total'));
        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 1,
        ])->assertCreated();
        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar")
            ->assertUnprocessable()->assertJsonPath('saldo_pendiente', 6);

        $this->comoAdmin()->postJson('/api/pagos', [
            'visita_id' => $visita->id, 'cliente_id' => $visita->cliente_id,
            'monto_total' => 6, 'medio_pago' => 'efectivo',
        ])->assertOk();
        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar")->assertOk();

        $this->assertSame('completado', $visita->fresh()->estado);
        $this->assertSame(2, $visita->pagos()->count());
        $this->assertEquals(16, $visita->pagos()->sum('monto_total'));
    }

    private function crearServicioConTemporizador(): Servicio
    {
        return Servicio::create([
            'nombre' => self::PREFIJO.' Servicio con temporizador '.uniqid(),
            'precio' => 5, 'activo' => true, 'control_tiempo' => true, 'duracion_minutos' => 20,
        ]);
    }
}
