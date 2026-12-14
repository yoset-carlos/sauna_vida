<?php

namespace Tests\Feature;

use App\Models\Cliente;
use App\Models\MovimientoCaja;
use App\Models\Pago;
use Illuminate\Support\Str;
use Tests\SaunaVidaTestCase;

class MovimientosCajaTest extends SaunaVidaTestCase
{
    private array $pagosSinVisita = [];

    protected function tearDown(): void
    {
        try {
            if ($this->pagosSinVisita !== []) {
                MovimientoCaja::whereIn('pago_id', $this->pagosSinVisita)->delete();
                Pago::whereKey($this->pagosSinVisita)->delete();
            }
        } finally {
            parent::tearDown();
        }
    }

    public function test_movimientos_manuales_mixtos_exigen_el_total_exacto_al_centimo(): void
    {
        $this->asegurarCajaAbierta();
        $datos = [
            'monto' => '10.00', 'tipo' => 'ingreso', 'descripcion' => self::PREFIJO.' Movimiento mixto',
            'medio_pago' => 'mixto', 'monto_efectivo' => '6.00', 'monto_yape' => '4.00',
        ];
        foreach (['3.99', '4.01'] as $yape) {
            $this->comoAdmin()->postJson('/api/movimientos', array_replace($datos, ['monto_yape' => $yape]))
                ->assertUnprocessable();
        }
        $this->assertDatabaseMissing('movimientos_caja', ['descripcion' => $datos['descripcion']]);
        $this->comoAdmin()->postJson('/api/movimientos', array_replace($datos, ['monto' => '10.001', 'monto_yape' => '4.001']))
            ->assertUnprocessable()->assertJsonValidationErrors(['monto', 'monto_yape']);
        $this->comoAdmin()->postJson('/api/movimientos', array_replace($datos, ['monto' => '100000000']))
            ->assertUnprocessable()->assertJsonValidationErrors('monto');

        $id = $this->comoAdmin()->postJson('/api/movimientos', $datos)->assertCreated()->json('id');
        $this->creados['movimientos_caja'][] = $id;
        $original = MovimientoCaja::findOrFail($id)->getAttributes();
        $edicion = $datos + ['motivo' => 'Comprobante verificado'];

        $this->comoAdmin()->putJson("/api/movimientos/{$id}", array_replace($edicion, ['monto_yape' => '3.99']))
            ->assertUnprocessable();
        $this->assertSame($original, MovimientoCaja::findOrFail($id)->getAttributes());
        $this->assertDatabaseMissing('operational_audit_events', [
            'resource_type' => 'movimiento_caja', 'resource_id' => $id, 'event_type' => 'editar_manual',
        ]);

        $this->comoAdmin()->putJson("/api/movimientos/{$id}", array_replace($edicion, [
            'monto' => '0.30', 'monto_efectivo' => '0.10', 'monto_yape' => '0.20',
        ]))->assertOk();
        $this->assertDatabaseHas('movimientos_caja', [
            'id' => $id, 'monto' => '0.30', 'monto_efectivo' => '0.10', 'monto_yape' => '0.20',
        ]);
    }

    public function test_cambiar_el_medio_de_un_pago_exige_un_desglose_exacto_y_preserva_su_importe(): void
    {
        $pagoId = $this->registrarPagoSinVisita();
        $datos = [
            'origen_tipo' => 'pago', 'origen_id' => $pagoId, 'medio_pago' => 'mixto',
            'monto_efectivo' => '6.00', 'monto_yape' => '3.99', 'motivo' => 'Medio de pago revisado',
        ];
        $this->comoAdmin()->putJson('/api/movimientos/cambio-metodo-pago', $datos)
            ->assertUnprocessable()->assertJsonValidationErrors('cobro');
        $this->assertSame('efectivo', Pago::findOrFail($pagoId)->medio_pago);

        $this->comoAdmin()->putJson('/api/movimientos/cambio-metodo-pago', array_replace($datos, ['monto_yape' => '4.00']))
            ->assertOk();
        $this->assertDatabaseHas('pagos', ['id' => $pagoId, 'medio_pago' => 'mixto', 'monto_total' => '10.00']);
        $this->assertDatabaseHas('movimientos_caja', [
            'pago_id' => $pagoId, 'medio_pago' => 'mixto', 'monto' => '10.00',
            'monto_efectivo' => '6.00', 'monto_yape' => '4.00',
        ]);
    }

    public function test_un_movimiento_manual_anulado_no_permite_cambiar_el_medio(): void
    {
        $this->asegurarCajaAbierta();
        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 10, 'tipo' => 'egreso', 'descripcion' => self::PREFIJO.' Anulación de movimiento',
        ])->assertCreated()->json('id');
        $this->creados['movimientos_caja'][] = $id;
        $this->comoAdmin()->deleteJson("/api/movimientos/{$id}", ['motivo' => 'Movimiento de prueba anulado'])->assertOk();

        $this->comoAdmin()->putJson('/api/movimientos/cambio-metodo-pago', [
            'origen_tipo' => 'manual', 'origen_id' => $id, 'medio_pago' => 'yape', 'motivo' => 'Intento sobre fila anulada',
        ])->assertUnprocessable()->assertJsonValidationErrors('cobro');
        $this->assertDatabaseHas('movimientos_caja', ['id' => $id, 'monto' => 0, 'medio_pago' => 'efectivo']);
        $this->assertDatabaseMissing('operational_audit_events', [
            'resource_type' => 'manual', 'resource_id' => $id, 'event_type' => 'cambiar_metodo',
        ]);
    }

    public function test_el_detalle_de_un_pago_sin_visita_devuelve_una_lista_vacia(): void
    {
        $id = $this->registrarPagoSinVisita();

        $this->comoAdmin()->getJson("/api/movimientos/detalle-origen?tipo=pago&id={$id}")
            ->assertOk()->assertExactJson([]);
    }

    public function test_cobros_y_adelantos_mixtos_rechazan_un_centimo_de_diferencia(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $mixto = ['medio_pago' => 'mixto', 'monto_efectivo' => '6.00', 'monto_yape' => '3.99'];
        $cobro = $mixto + ['cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id, 'monto_total' => '10.00'];

        $this->comoAdmin()->postJson('/api/pagos', $cobro)->assertUnprocessable();
        $this->assertFalse($visita->pagos()->exists());
        $pago = $this->comoAdmin()->postJson('/api/pagos', array_replace($cobro, ['monto_yape' => '4.00']))
            ->assertOk()->json('pago.id');
        $this->assertEquals(10.00, (float) MovimientoCaja::where('pago_id', $pago)->sum('monto'));

        $nombre = self::PREFIJO.' Adelanto mixto al céntimo';
        $ingreso = $mixto + ['nombre' => $nombre, 'cantidad_adultos' => 1, 'cantidad_ninos' => 0, 'monto_pago' => '10.00'];
        $this->comoAdmin()->postJson('/api/ingresos', $ingreso)->assertUnprocessable();
        $this->assertDatabaseMissing('clientes', ['nombre' => $nombre]);
        $visitaId = $this->comoAdmin()->postJson('/api/ingresos', array_replace($ingreso, ['monto_yape' => '4.00']))
            ->assertCreated()->json('visita.id');
        $pagoInicial = Pago::where('visita_id', $visitaId)->sole();
        $this->assertDatabaseHas('movimientos_caja', [
            'pago_id' => $pagoInicial->id, 'medio_pago' => 'mixto', 'monto' => '10.00',
            'monto_efectivo' => '6.00', 'monto_yape' => '4.00',
        ]);
    }

    public function test_un_reenvio_de_pago_ya_registrado_conserva_la_confirmacion(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $datos = [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => '10.00', 'medio_pago' => 'efectivo', 'uuid' => (string) Str::uuid(),
        ];
        $id = $this->comoAdmin()->postJson('/api/pagos', $datos)->assertOk()->json('pago.id');
        $this->comoAdmin()->postJson('/api/pagos', array_replace($datos, ['monto_total' => '10.001']))
            ->assertOk()->assertJsonPath('duplicado', true)->assertJsonPath('pago.id', $id);
        $this->assertSame(1, MovimientoCaja::where('pago_id', $id)->count());
    }

    public function test_una_venta_mixta_descuadrada_no_descuenta_inventario_ni_registra_un_movimiento(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 10.00, stock: 5);
        $datos = [
            'items' => [['producto_id' => $producto->id, 'cantidad' => 1, 'precio_unitario' => '10.00']],
            'medio_pago' => 'mixto', 'monto_efectivo' => '6.00', 'monto_yape' => '3.99',
        ];
        $this->comoAdmin()->postJson('/api/ventas/directa', $datos)->assertUnprocessable();
        $this->assertDatabaseHas('inventario', ['producto_id' => $producto->id, 'stock_actual' => 5]);
        $this->assertDatabaseMissing('venta_detalles', ['producto_id' => $producto->id]);

        $id = $this->comoAdmin()->postJson('/api/ventas/directa', array_replace($datos, ['monto_yape' => '4.00']))
            ->assertOk()->json('venta.id');
        $this->assertDatabaseHas('movimientos_caja', [
            'venta_id' => $id, 'monto' => '10.00', 'monto_efectivo' => '6.00', 'monto_yape' => '4.00',
        ]);
    }

    private function registrarPagoSinVisita(): int
    {
        $cliente = Cliente::create(['nombre' => self::PREFIJO.' Cliente de movimientos '.uniqid()]);
        $this->asegurarCajaAbierta();
        $id = (int) $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $cliente->id, 'monto_total' => '10.00', 'medio_pago' => 'efectivo',
        ])->assertOk()->json('pago.id');
        $this->pagosSinVisita[] = $id;

        return $id;
    }
}
