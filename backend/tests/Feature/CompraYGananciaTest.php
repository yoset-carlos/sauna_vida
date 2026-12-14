<?php

namespace Tests\Feature;

use App\Models\Caja;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

/**
 * Compras a proveedor y reporte de utilidad.
 *
 * CompraController es el unico punto que conoce el precio pagado y por lo tanto el unico
 * que puede mover el costo promedio ponderado. GananciaController es quien lee ese costo
 * congelado para calcular el margen.
 */
class CompraYGananciaTest extends SaunaVidaTestCase
{
    /** @var int[] */
    private array $comprasCreadas = [];

    protected function tearDown(): void
    {
        foreach ($this->comprasCreadas as $id) {
            DB::table('movimientos_caja')->where('compra_id', $id)->delete();
            DB::table('compra_detalles')->where('compra_id', $id)->delete();
            DB::table('compras')->where('id', $id)->delete();
        }
        $this->comprasCreadas = [];

        parent::tearDown();
    }

    private function registrarCompra(array $datos): int
    {
        $id = $this->comoAdmin()->postJson('/api/compras', $datos)
            ->assertCreated()->json('compra.id');

        $this->comprasCreadas[] = $id;

        return $id;
    }

    // ── Derivacion de la presentacion ────────────────────────────────────────

    /**
     * El proveedor factura en cajas; el inventario cuenta unidades.
     *
     *   2 cajas x 24 latas = 48 unidades
     *   60 / 24            = 2.50 por unidad
     *   2 x 60             = 120 de subtotal
     */
    public function test_la_compra_deriva_unidades_y_costo_unitario(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 5, costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'caja',
                'unidades_por_paquete' => 24, 'cantidad_paquetes' => 2, 'precio_paquete' => 60,
            ]],
        ]);

        $detalle = DB::table('compra_detalles')->where('compra_id', $compraId)->first();

        $this->assertSame(48, (int) $detalle->cantidad_unidades);
        $this->assertEqualsWithDelta(2.50, (float) $detalle->costo_unitario, 0.0001);
        $this->assertEqualsWithDelta(120.00, (float) $detalle->subtotal, 0.01);

        $this->assertSame(48, $this->stockDe($producto));
        $this->assertEqualsWithDelta(2.50, (float) $producto->fresh()->costo_unitario, 0.0001);
    }

    /** R2.2: la compra mezcla su costo con el que ya habia. */
    public function test_una_segunda_compra_mezcla_el_costo_promedio(): void
    {
        $producto = $this->crearProductoDePrueba(costo: 2.00, stock: 10);

        // 10 a 2.00 + 24 a 2.50 = (20 + 60) / 34 = 2.3529
        $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'caja',
                'unidades_por_paquete' => 24, 'cantidad_paquetes' => 1, 'precio_paquete' => 60,
            ]],
        ]);

        $this->assertEqualsWithDelta(2.3529, (float) $producto->fresh()->costo_unitario, 0.0001);
    }

    public function test_la_compra_recuerda_la_presentacion_para_la_proxima(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'caja',
                'unidades_por_paquete' => 12, 'cantidad_paquetes' => 1, 'precio_paquete' => 30,
            ]],
        ]);

        $this->assertSame(12, (int) $producto->fresh()->unidades_por_paquete);
    }

    public function test_la_compra_escribe_su_fila_de_kardex(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 15, 'precio_paquete' => 3,
            ]],
        ]);

        $this->assertDatabaseHas('movimientos_inventario', [
            'producto_id' => $producto->id, 'tipo' => 'compra', 'cantidad' => 15,
            'referencia_tipo' => 'compra_detalle',
        ]);
    }

    // ── compra_id y el doble conteo ──────────────────────────────────────────

    /**
     * R3.1: una compra pagada de caja sale del efectivo pero NO es gasto del periodo.
     * `compra_id` es la marca que impide restar el costo dos veces.
     */
    public function test_la_compra_pagada_de_caja_marca_su_egreso_con_compra_id(): void
    {
        $this->asegurarCajaAbierta(500);
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 10, 'precio_paquete' => 4,
            ]],
            'pagado_de_caja' => true, 'medio_pago' => 'efectivo',
        ]);

        $movimiento = DB::table('movimientos_caja')
            ->where('compra_id', $compraId)->where('tipo', 'egreso')->first();

        $this->assertNotNull($movimiento);
        $this->assertEqualsWithDelta(40.0, (float) $movimiento->monto, 0.01);
        $resumen = $this->comoAdmin()->getJson('/api/caja/resumen')->assertOk()->json('movimientos_recientes');
        $movimientoEnCaja = collect($resumen)->firstWhere('id', 'm_'.$movimiento->id);
        $this->assertNotNull($movimientoEnCaja);
        $this->assertFalse($movimientoEnCaja['editable']);
    }

    public function test_una_compra_mixta_descuadrada_no_registra_ni_mercaderia_ni_egreso(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);
        $datos = [
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 1, 'precio_paquete' => '10.00',
            ]],
            'pagado_de_caja' => true, 'medio_pago' => 'mixto',
            'monto_efectivo' => '6.00', 'monto_yape' => '4.01',
        ];
        $this->comoAdmin()->postJson('/api/compras', $datos)->assertUnprocessable();
        $this->assertDatabaseHas('inventario', ['producto_id' => $producto->id, 'stock_actual' => 0]);
        $this->assertDatabaseMissing('compra_detalles', ['producto_id' => $producto->id]);

        $compraId = $this->registrarCompra(array_replace($datos, ['monto_yape' => '4.00']));
        $this->assertDatabaseHas('movimientos_caja', [
            'compra_id' => $compraId, 'monto' => '10.00', 'monto_efectivo' => '6.00', 'monto_yape' => '4.00',
        ]);
    }

    public function test_el_egreso_de_una_compra_no_cuenta_como_gasto_operativo(): void
    {
        $this->asegurarCajaAbierta(500);
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $desde = now()->toDateString();

        $gastosAntes = (float) $this->comoAdmin()
            ->getJson("/api/reportes/ganancias?desde={$desde}&hasta={$desde}")
            ->assertOk()->json('resumen.gastos_operativos');

        $this->registrarCompra([
            'fecha' => $desde,
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 10, 'precio_paquete' => 7,
            ]],
            'pagado_de_caja' => true, 'medio_pago' => 'efectivo',
        ]);

        $gastosDespues = (float) $this->comoAdmin()
            ->getJson("/api/reportes/ganancias?desde={$desde}&hasta={$desde}")
            ->assertOk()->json('resumen.gastos_operativos');

        $this->assertEqualsWithDelta(
            $gastosAntes,
            $gastosDespues,
            0.01,
            'El dinero de una compra no se gasto: se convirtio en inventario.'
        );
    }

    /** Sin caja abierta no se puede pagar de caja. */
    public function test_no_se_paga_de_caja_sin_caja_abierta(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta.');
        }

        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $this->comoAdmin()->postJson('/api/compras', [
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 5, 'precio_paquete' => 2,
            ]],
            'pagado_de_caja' => true, 'medio_pago' => 'efectivo',
        ])->assertStatus(422);
    }

    // ── Anulacion ────────────────────────────────────────────────────────────

    public function test_anular_una_compra_revierte_stock_y_costo(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 20, 'precio_paquete' => 3,
            ]],
        ]);

        $this->assertSame(20, $this->stockDe($producto));

        $this->comoAdmin()->deleteJson("/api/compras/{$compraId}")->assertOk();

        $this->assertSame(0, $this->stockDe($producto));
        $this->assertNotNull(DB::table('compras')->where('id', $compraId)->value('anulada_en'));
    }

    /** No se anula si ya se vendio parte: dejaria el stock en negativo. */
    public function test_no_se_anula_una_compra_cuyo_stock_ya_se_vendio(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 10, costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 10, 'precio_paquete' => 3,
            ]],
        ]);

        $this->comoAdmin()->postJson('/api/ventas/directa', [
            'items' => [['producto_id' => $producto->id, 'cantidad' => 4, 'precio_unitario' => 10]],
            'medio_pago' => 'efectivo',
        ])->assertOk();

        $this->comoAdmin()->deleteJson("/api/compras/{$compraId}")->assertStatus(422);

        $this->assertNull(DB::table('compras')->where('id', $compraId)->value('anulada_en'));
    }

    public function test_no_se_anula_dos_veces(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 5, 'precio_paquete' => 2,
            ]],
        ]);

        $this->comoAdmin()->deleteJson("/api/compras/{$compraId}")->assertOk();
        $this->comoAdmin()->deleteJson("/api/compras/{$compraId}")->assertStatus(422);
    }

    /** Anular con caja abierta devuelve el dinero con un ingreso, no borrando el egreso. */
    public function test_anular_una_compra_pagada_devuelve_el_dinero_a_caja(): void
    {
        $this->asegurarCajaAbierta(500);
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 10, 'precio_paquete' => 5,
            ]],
            'pagado_de_caja' => true, 'medio_pago' => 'efectivo',
        ]);

        $this->comoAdmin()->deleteJson("/api/compras/{$compraId}")->assertOk();

        $this->assertDatabaseHas('movimientos_caja', [
            'compra_id' => $compraId, 'tipo' => 'ingreso',
        ]);

        // El egreso original sigue ahi: el arqueo del turno debe poder explicarse.
        $this->assertDatabaseHas('movimientos_caja', [
            'compra_id' => $compraId, 'tipo' => 'egreso',
        ]);
    }

    /**
     * C-12: sin caja abierta, la devolucion se saltaba en silencio y la compra se
     * anulaba igual. El dinero salia del arqueo y no volvia nunca.
     */
    public function test_no_se_anula_una_compra_pagada_si_no_hay_donde_devolver(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta; esta prueba necesita que no la haya.');
        }

        // Se abre una caja solo para poder registrar la compra pagada, y se cierra.
        $caja = $this->asegurarCajaAbierta(500);
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);

        $compraId = $this->registrarCompra([
            'fecha' => now()->toDateString(),
            'items' => [[
                'producto_id' => $producto->id, 'presentacion' => 'unidad',
                'unidades_por_paquete' => 1, 'cantidad_paquetes' => 5, 'precio_paquete' => 6,
            ]],
            'pagado_de_caja' => true, 'medio_pago' => 'efectivo',
        ]);

        $this->comoAdmin()->postJson('/api/caja/cerrar', ['saldo_fisico' => 470, 'desglose_efectivo' => [20000 => 2, 5000 => 1, 2000 => 1]])->assertOk();

        $this->comoAdmin()->deleteJson("/api/compras/{$compraId}")->assertStatus(422);

        $this->assertNull(
            DB::table('compras')->where('id', $compraId)->value('anulada_en'),
            'Sin caja abierta la anulacion debe rechazarse, no confirmarse a medias.'
        );
    }

    // ── Reporte de ganancias ─────────────────────────────────────────────────

    public function test_el_reporte_de_ganancias_devuelve_la_estructura_completa(): void
    {
        $this->comoAdmin()->getJson('/api/reportes/ganancias')
            ->assertOk()
            ->assertJsonStructure([
                'rango' => ['desde', 'hasta'],
                'resumen' => [
                    'ingresos_productos', 'costo_productos', 'utilidad_bruta', 'margen_pct',
                    'ingresos_servicios', 'otros_ingresos', 'mermas_valorizadas',
                    'gastos_operativos', 'utilidad_neta',
                    'productos_sin_costo', 'unidades_sin_costo',
                ],
                'por_producto', 'por_categoria', 'serie_diaria', 'mermas',
            ]);
    }

    /**
     * C-11: la multa por llave perdida lleva servicio_id (del servicio "Multa Llave
     * Perdida") Y descripcion con MULTA/PERDIDA, asi que entraba en ingresos_servicios
     * Y en otros_ingresos. Cada llave perdida inflaba la utilidad por el doble.
     */
    public function test_la_multa_de_llave_perdida_se_cuenta_una_sola_vez(): void
    {
        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $hoy = now()->toDateString();
        $visita = $this->crearVisitaDePrueba(['llaves_ids' => [$llave->id], 'cantidad_adultos' => 1]);

        $antes = $this->comoAdmin()->getJson("/api/reportes/ganancias?desde={$hoy}&hasta={$hoy}")
            ->assertOk()->json('resumen');

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/llaves/{$llave->id}/perdida", [
            'precio_multa' => 20,
        ])->assertOk();

        $despues = $this->comoAdmin()->getJson("/api/reportes/ganancias?desde={$hoy}&hasta={$hoy}")
            ->assertOk()->json('resumen');

        $incremento = ((float) $despues['ingresos_servicios'] + (float) $despues['otros_ingresos'])
                    - ((float) $antes['ingresos_servicios'] + (float) $antes['otros_ingresos']);

        $this->assertEqualsWithDelta(
            20.0,
            $incremento,
            0.01,
            'Una multa de S/20 no puede sumar S/40: las tres categorias deben ser excluyentes.'
        );

        DB::table('llaves')->where('id', $llave->id)->update(['estado' => 'disponible']);
    }

    /**
     * R3.2: la multa lleva `servicio_id` a proposito —enlaza con el item del catalogo y
     * permite mostrarlo en la interfaz—, asi que la exclusividad se resuelve en la
     * CLASIFICACION, no quitandole la columna. Lo que no puede pasar es que el mismo
     * importe entre en dos categorias del reporte.
     */
    public function test_la_multa_no_entra_en_los_ingresos_de_servicio(): void
    {
        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $hoy = now()->toDateString();
        $visita = $this->crearVisitaDePrueba(['llaves_ids' => [$llave->id], 'cantidad_adultos' => 1]);

        $antes = $this->comoAdmin()->getJson("/api/reportes/ganancias?desde={$hoy}&hasta={$hoy}")
            ->assertOk()->json('resumen');

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/llaves/{$llave->id}/perdida", [
            'precio_multa' => 20,
        ])->assertOk();

        $despues = $this->comoAdmin()->getJson("/api/reportes/ganancias?desde={$hoy}&hasta={$hoy}")
            ->assertOk()->json('resumen');

        $this->assertEqualsWithDelta(
            (float) $antes['ingresos_servicios'],
            (float) $despues['ingresos_servicios'],
            0.01,
            'La multa es "otros ingresos": no puede sumar tambien a ingresos_servicios.'
        );

        $this->assertEqualsWithDelta(
            (float) $antes['otros_ingresos'] + 20.0,
            (float) $despues['otros_ingresos'],
            0.01,
            'La multa tiene que aparecer en otros_ingresos.'
        );

        DB::table('llaves')->where('id', $llave->id)->update(['estado' => 'disponible']);
    }

    /**
     * M-10: lineasDeProducto() excluye las multas y serieDiaria() no, asi que el grafico
     * y la tabla del mismo panel no cuadraban.
     */
    public function test_la_serie_diaria_cuadra_con_los_ingresos_de_producto(): void
    {
        $desde = now()->startOfMonth()->toDateString();
        $hasta = now()->toDateString();

        $reporte = $this->comoAdmin()->getJson("/api/reportes/ganancias?desde={$desde}&hasta={$hasta}")
            ->assertOk()->json();

        $sumaSerie = collect($reporte['serie_diaria'])->sum('ingresos');

        $this->assertEqualsWithDelta(
            (float) $reporte['resumen']['ingresos_productos'],
            (float) $sumaSerie,
            0.02,
            'La suma de la serie diaria debe coincidir con ingresos_productos del resumen.'
        );
    }

    /** R2.6: mientras haya productos sin costear, el reporte tiene que advertirlo. */
    public function test_el_reporte_avisa_de_los_productos_sin_costo(): void
    {
        $this->crearProductoDePrueba(costo: null, stock: 5);

        $sinCosto = (int) $this->comoAdmin()->getJson('/api/reportes/ganancias')
            ->assertOk()->json('resumen.productos_sin_costo');

        $this->assertGreaterThan(
            0,
            $sinCosto,
            'Con productos sin costear, el reporte debe decirlo en vez de dar el numero por cerrado.'
        );
    }
}
