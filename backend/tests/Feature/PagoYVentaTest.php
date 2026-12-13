<?php

namespace Tests\Feature;

use App\Models\Venta;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

/**
 * Cobro de cuentas, venta directa de barra y cierre de visita.
 */
class PagoYVentaTest extends SaunaVidaTestCase
{
    // ── Pagos ────────────────────────────────────────────────────────────────

    /** R1.2: el movimiento de un pago lleva su pago_id. Es lo que evita el doble listado. */
    public function test_un_pago_crea_su_movimiento_enlazado(): void
    {
        $visita = $this->crearVisitaDePrueba();

        $pagoId = $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 40, 'medio_pago' => 'efectivo',
        ])->assertOk()->json('pago.id');

        $movimiento = DB::table('movimientos_caja')->where('pago_id', $pagoId)->first();

        $this->assertNotNull($movimiento, 'El pago debe dejar su movimiento de caja.');
        $this->assertSame('ingreso', $movimiento->tipo);
        $this->assertEqualsWithDelta(40.0, (float) $movimiento->monto, 0.01);
        $this->assertEqualsWithDelta(40.0, (float) $movimiento->monto_efectivo, 0.01);
    }

    /**
     * PagoController crea DOS filas puras para un mixto (una efectivo, una yape) en vez
     * de una fila `mixto`. Es correcto para el calculo; queda fijado aqui porque
     * cambio-metodo-pago depende de esta forma.
     */
    public function test_un_pago_mixto_reparte_efectivo_y_yape(): void
    {
        $visita = $this->crearVisitaDePrueba();

        $pagoId = $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 100, 'medio_pago' => 'mixto',
            'monto_efectivo' => 70, 'monto_yape' => 30,
        ])->assertOk()->json('pago.id');

        $movimientos = DB::table('movimientos_caja')->where('pago_id', $pagoId)->get();

        $efectivo = $movimientos->where('medio_pago', 'efectivo')->sum('monto')
                  + $movimientos->where('medio_pago', 'mixto')->sum('monto_efectivo');
        $yape = $movimientos->where('medio_pago', 'yape')->sum('monto')
              + $movimientos->where('medio_pago', 'mixto')->sum('monto_yape');

        $this->assertEqualsWithDelta(70.0, (float) $efectivo, 0.01);
        $this->assertEqualsWithDelta(30.0, (float) $yape, 0.01);
    }

    public function test_un_pago_mixto_descuadrado_se_rechaza(): void
    {
        $visita = $this->crearVisitaDePrueba();

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 100, 'medio_pago' => 'mixto',
            'monto_efectivo' => 70, 'monto_yape' => 20,
        ])->assertStatus(422);
    }

    public function test_sin_caja_abierta_no_se_cobra(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (\App\Models\Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta.');
        }

        $cliente = \App\Models\Cliente::create(['nombre' => self::PREFIJO.' SinCaja', 'estado' => 'activo']);

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $cliente->id, 'monto_total' => 10, 'medio_pago' => 'efectivo',
        ])->assertStatus(400);
    }

    /** La descripcion lleva la llave para poder cotejar contra los tickets fisicos. */
    public function test_la_descripcion_del_pago_incluye_la_llave(): void
    {
        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $visita = $this->crearVisitaDePrueba(['llaves_ids' => [$llave->id]]);

        $pagoId = $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 10, 'medio_pago' => 'efectivo',
        ])->assertOk()->json('pago.id');

        $descripcion = DB::table('movimientos_caja')->where('pago_id', $pagoId)->value('descripcion');

        $this->assertStringContainsString("Llave(s): {$llave->numero}", $descripcion);
    }

    // ── Venta directa ────────────────────────────────────────────────────────

    /** R2.4: la venta congela el costo, o la utilidad de un periodo cerrado se moveria. */
    public function test_una_venta_directa_congela_el_costo(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 9.00, costo: 3.50, stock: 30);

        $ventaId = $this->comoAdmin()->postJson('/api/ventas/directa', [
            'items' => [['producto_id' => $producto->id, 'cantidad' => 3, 'precio_unitario' => 9.00]],
            'medio_pago' => 'efectivo',
        ])->assertOk()->json('venta.id');

        $detalle = DB::table('venta_detalles')->where('venta_id', $ventaId)->first();

        $this->assertEqualsWithDelta(3.50, (float) $detalle->costo_unitario, 0.0001);
        $this->assertEqualsWithDelta(27.00, (float) $detalle->subtotal, 0.01);
    }

    public function test_una_venta_directa_descuenta_stock_y_escribe_kardex(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 5, costo: 2, stock: 30);

        $this->comoAdmin()->postJson('/api/ventas/directa', [
            'items' => [['producto_id' => $producto->id, 'cantidad' => 4, 'precio_unitario' => 5]],
            'medio_pago' => 'efectivo',
        ])->assertOk();

        $this->assertSame(26, $this->stockDe($producto));
        $this->assertSame(1, $this->filasDeKardex($producto));
    }

    /** El total lo calcula el servidor sumando los items; no se acepta del cliente. */
    public function test_el_total_de_la_venta_lo_calcula_el_servidor(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 6, costo: 2, stock: 30);

        $this->comoAdmin()->postJson('/api/ventas/directa', [
            'items' => [
                ['producto_id' => $producto->id, 'cantidad' => 2, 'precio_unitario' => 6],
                ['producto_id' => $producto->id, 'cantidad' => 1, 'precio_unitario' => 4],
            ],
            'medio_pago' => 'efectivo',
            'monto_total' => 999,   // deberia ignorarse
        ])
            ->assertOk()
            ->assertJsonPath('venta.monto_total', 16);
    }

    /** A diferencia de PagoController, la venta crea UNA sola fila con el reparto. */
    public function test_una_venta_mixta_crea_un_solo_movimiento_con_el_reparto(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 10, costo: 4, stock: 30);

        $ventaId = $this->comoAdmin()->postJson('/api/ventas/directa', [
            'items' => [['producto_id' => $producto->id, 'cantidad' => 2, 'precio_unitario' => 10]],
            'medio_pago' => 'mixto', 'monto_efectivo' => 12, 'monto_yape' => 8,
        ])->assertOk()->json('venta.id');

        $movimientos = DB::table('movimientos_caja')->where('venta_id', $ventaId)->get();

        $this->assertCount(1, $movimientos);
        $this->assertSame('mixto', $movimientos[0]->medio_pago);
        $this->assertEqualsWithDelta(12.0, (float) $movimientos[0]->monto_efectivo, 0.01);
        $this->assertEqualsWithDelta(8.0, (float) $movimientos[0]->monto_yape, 0.01);
    }

    public function test_sin_caja_abierta_no_se_vende(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (\App\Models\Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta.');
        }

        $producto = $this->crearProductoDePrueba(stock: 10);

        $this->comoAdmin()->postJson('/api/ventas/directa', [
            'items' => [['producto_id' => $producto->id, 'cantidad' => 1, 'precio_unitario' => 5]],
            'medio_pago' => 'efectivo',
        ])->assertStatus(422);
    }

    // ── Cierre de visita ─────────────────────────────────────────────────────

    /** R4.3: no se cierra una cuenta con articulos sin devolver. */
    public function test_no_se_finaliza_una_visita_con_alquileres_pendientes(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(precio: 3, costo: 1, stock: 10, categoria: 'Alquiler');

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 1,
        ])->assertCreated();

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar")->assertStatus(422);
    }

    /**
     * A-08: finalizarVisita nunca comparo consumos contra pagos, asi que una cuenta con
     * saldo pendiente se cerraba igual y el faltante no aparecia en ningun control.
     */
    public function test_no_se_finaliza_una_visita_con_la_cuenta_impaga(): void
    {
        $visita = $this->crearVisitaDePrueba(['cantidad_adultos' => 2, 'cantidad_ninos' => 0]);

        // 2 adultos a 10 = 20 consumidos, 0 pagados
        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar")
            ->assertStatus(422)
            ->assertJsonStructure(['message', 'saldo_pendiente']);

        $this->assertSame('activo', $visita->fresh()->estado);
    }

    /** Debe existir una salida deliberada para cortesias y condonaciones. */
    public function test_se_puede_forzar_el_cierre_de_una_cuenta_impaga(): void
    {
        $visita = $this->crearVisitaDePrueba(['cantidad_adultos' => 1, 'cantidad_ninos' => 0]);

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", ['forzar' => true, 'motivo' => 'QA-TEST condonación autorizada'])
            ->assertOk();

        $this->assertSame('completado', $visita->fresh()->estado);
    }

    public function test_una_visita_pagada_se_finaliza_sin_problema(): void
    {
        $visita = $this->crearVisitaDePrueba(['cantidad_adultos' => 1, 'cantidad_ninos' => 0]);

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 10, 'medio_pago' => 'efectivo',
        ])->assertOk();

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar")->assertOk();

        $visita->refresh();
        $this->assertSame('completado', $visita->estado);
        $this->assertNotNull($visita->fecha_salida);
    }

    public function test_finalizar_libera_las_llaves(): void
    {
        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $visita = $this->crearVisitaDePrueba(['llaves_ids' => [$llave->id], 'cantidad_adultos' => 1]);

        $this->assertSame('en uso', DB::table('llaves')->where('id', $llave->id)->value('estado'));

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", ['forzar' => true, 'motivo' => 'QA-TEST condonación autorizada'])->assertOk();

        $this->assertSame('disponible', DB::table('llaves')->where('id', $llave->id)->value('estado'));
    }

    /**
     * A-09: finalizarVisita devolvia a 'disponible' incluso las llaves marcadas
     * 'perdido', por las que ya se habia cobrado multa. Recepcion se las asignaba al
     * siguiente cliente y no aparecian.
     */
    public function test_finalizar_no_libera_una_llave_reportada_como_perdida(): void
    {
        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $visita = $this->crearVisitaDePrueba(['llaves_ids' => [$llave->id], 'cantidad_adultos' => 1]);

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/llaves/{$llave->id}/perdida", [
            'precio_multa' => 20,
        ])->assertOk();

        $this->assertSame('perdido', DB::table('llaves')->where('id', $llave->id)->value('estado'));

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", ['forzar' => true, 'motivo' => 'QA-TEST condonación autorizada'])->assertOk();

        $this->assertSame(
            'perdido',
            DB::table('llaves')->where('id', $llave->id)->value('estado'),
            'Una llave perdida no vuelve sola a la bolsa de disponibles: se repone a mano.'
        );

        DB::table('llaves')->where('id', $llave->id)->update(['estado' => 'disponible']);
    }

    // ── Cancelacion ──────────────────────────────────────────────────────────

    /**
     * C-08: destroy() devolvia stock con increment() directo, sin kardex, e incluso
     * de productos que nunca se descontaron.
     */
    public function test_cancelar_una_visita_devuelve_el_stock_por_el_kardex(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(costo: 2.00, stock: 20);

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 5,
        ])->assertCreated();

        $this->assertSame(15, $this->stockDe($producto));

        $this->comoAdmin()->deleteJson("/api/visitas/{$visita->id}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertOk();

        $this->assertSame(20, $this->stockDe($producto));

        // La devolucion tiene que dejar su fila: antes se hacia con increment() directo y
        // el saldo y el kardex se separaban para siempre.
        $this->assertDatabaseHas('movimientos_inventario', [
            'producto_id' => $producto->id, 'tipo' => 'devolucion', 'cantidad' => 5,
        ]);

        // El neto del kardex debe volver a cero: salieron 5 y volvieron 5. (No es 20
        // porque el stock inicial de este producto de prueba se sembro directamente.)
        $neto = (int) DB::table('movimientos_inventario')
            ->where('producto_id', $producto->id)->sum('cantidad');

        $this->assertSame(0, $neto, 'Salida y devolucion deben cancelarse en el kardex.');
    }

    /** R2.7: un producto de preparacion nunca se descuenta, asi que tampoco se devuelve. */
    public function test_cancelar_una_visita_no_infla_el_stock_de_los_preparados(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(requierePreparacion: true, stock: 0);

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 3,
        ])->assertCreated();

        $this->comoAdmin()->deleteJson("/api/visitas/{$visita->id}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertOk();

        $this->assertSame(
            0,
            $this->stockDe($producto),
            'Devolver stock de un producto de preparacion infla el inventario.'
        );
    }

    /**
     * S05 RN04 / CA21: al cancelar un ingreso, tanto la visita (estado='cancelado')
     * como la ficha del cliente se conservan para mantener trazabilidad completa.
     */
    public function test_cancelar_una_visita_retira_la_ficha_del_cliente_sin_dni(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $clienteId = $visita->cliente_id;

        $this->assertDatabaseHas('clientes', ['id' => $clienteId]);

        $this->comoAdmin()->deleteJson("/api/visitas/{$visita->id}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertOk();

        $this->assertDatabaseHas('visitas', ['id' => $visita->id, 'estado' => 'cancelado']);
        $this->assertDatabaseHas('clientes', ['id' => $clienteId]);
    }

    /** Con DNI la ficha se conserva: el proximo ingreso la reutiliza sola. */
    public function test_cancelar_una_visita_conserva_la_ficha_si_el_cliente_tiene_dni(): void
    {
        $this->asegurarCajaAbierta();
        $dni = '99'.substr((string) time(), -6);

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' ConDni '.uniqid(),
            'dni' => $dni,
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
        ])->assertCreated();

        $visitaId = $respuesta->json('visita.id');
        $clienteId = $respuesta->json('cliente.id');

        $this->comoAdmin()->deleteJson("/api/visitas/{$visitaId}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertOk();

        $this->assertDatabaseHas('clientes', ['id' => $clienteId, 'dni' => $dni]);
    }

    /** Si al cliente le quedan otras visitas, su ficha no se toca. */
    public function test_cancelar_una_visita_conserva_la_ficha_si_quedan_otras_visitas(): void
    {
        $this->asegurarCajaAbierta();
        $dni = '88'.substr((string) time(), -6);

        $primera = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' DosVisitas '.uniqid(), 'dni' => $dni,
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
        ])->assertCreated();

        $clienteId = $primera->json('cliente.id');

        $this->comoAdmin()->postJson("/api/visitas/{$primera->json('visita.id')}/finalizar", [
            'forzar' => true, 'motivo' => 'QA-TEST condonación autorizada',
        ])->assertOk();

        $segunda = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' DosVisitas', 'dni' => $dni,
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
        ])->assertCreated();

        $this->assertSame($clienteId, $segunda->json('cliente.id'), 'Con DNI la ficha se reutiliza.');

        $this->comoAdmin()->deleteJson("/api/visitas/{$segunda->json('visita.id')}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertOk();

        $this->assertDatabaseHas('clientes', ['id' => $clienteId]);
    }

    /**
     * S05 CA21 / C-07: una visita con pagos registrados NO se puede cancelar ni borrar
     * directamente, protegiendo tanto sus movimientos como los de otras visitas del cliente.
     */
    public function test_cancelar_una_visita_no_borra_movimientos_de_otra(): void
    {
        $this->asegurarCajaAbierta();
        $nombre = self::PREFIJO.' Repetido '.uniqid();

        $primera = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => $nombre, 'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'monto_pago' => 10, 'medio_pago' => 'Efectivo',
        ])->assertCreated()->json('visita.id');

        $segunda = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => $nombre, 'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'monto_pago' => 10, 'medio_pago' => 'Efectivo',
        ])->assertCreated()->json('visita.id');

        $movimientosPrimera = DB::table('movimientos_caja')
            ->whereIn('pago_id', DB::table('pagos')->where('visita_id', $primera)->pluck('id'))
            ->count();
        $movimientosSegunda = DB::table('movimientos_caja')
            ->whereIn('pago_id', DB::table('pagos')->where('visita_id', $segunda)->pluck('id'))
            ->count();

        $this->comoAdmin()->deleteJson("/api/visitas/{$primera}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertStatus(422);

        $this->assertSame(
            $movimientosPrimera,
            DB::table('movimientos_caja')
                ->whereIn('pago_id', DB::table('pagos')->where('visita_id', $primera)->pluck('id'))
                ->count()
        );
        $this->assertSame(
            $movimientosSegunda,
            DB::table('movimientos_caja')
                ->whereIn('pago_id', DB::table('pagos')->where('visita_id', $segunda)->pluck('id'))
                ->count(),
            'Cancelar una visita no puede tocar los movimientos de otra del mismo cliente.'
        );
    }
}
