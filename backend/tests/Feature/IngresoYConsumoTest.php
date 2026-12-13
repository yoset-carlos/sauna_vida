<?php

namespace Tests\Feature;

use App\Models\Visita;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

/**
 * Ingreso de visita y carga de consumos.
 *
 * El nucleo de este archivo es la comparacion lado a lado de las dos vias que cargan un
 * producto a una cuenta: POST /ingresos (paso 6) y POST /consumos. Deben producir
 * exactamente el mismo efecto. En la auditoria no lo hacian: la primera cobraba sin
 * descontar stock ni congelar costo (C-02).
 */
class IngresoYConsumoTest extends SaunaVidaTestCase
{
    // ── Ingreso ──────────────────────────────────────────────────────────────

    public function test_las_llaves_disponibles_se_ordenan_por_numero_visible(): void
    {
        $respuesta = $this->comoAdmin()->getJson('/api/llaves/disponibles')->assertOk();

        $numeros = array_map('intval', array_column($respuesta->json(), 'numero'));
        $numerosOrdenados = $numeros;
        sort($numerosOrdenados, SORT_NUMERIC);

        $this->assertSame(
            $numerosOrdenados,
            $numeros,
            'Las llaves recreadas con un id alto no deben terminar al final del tablero.'
        );
    }

    public function test_un_ingreso_crea_cliente_visita_y_cargos_de_entrada(): void
    {
        $this->asegurarCajaAbierta();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Entrada '.uniqid(),
            'cantidad_adultos' => 2,
            'cantidad_ninos' => 1,
        ])->assertCreated();

        $visita = Visita::findOrFail($respuesta->json('visita.id'));

        $this->assertSame('activo', $visita->estado);
        $this->assertSame(2, $visita->cantidad_adultos);
        $this->assertSame(1, $visita->cantidad_ninos);
        $this->assertSame(3, $visita->total_personas);

        // Entradas: 2 adultos a 10 + 1 nino a 5 = 25
        $total = (float) DB::table('consumos_visitas')->where('visita_id', $visita->id)->sum('subtotal');
        $this->assertEqualsWithDelta(25.00, $total, 0.01);
    }

    /** is_invitado pone las entradas a cero: es una cortesia, no un descuento. */
    public function test_una_visita_de_cortesia_no_cobra_las_entradas(): void
    {
        $this->asegurarCajaAbierta();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Invitado '.uniqid(),
            'cantidad_adultos' => 2, 'cantidad_ninos' => 0,
            'is_invitado' => true,
            'motivo_cortesia' => 'QA-TEST cortesía autorizada por gerencia',
        ])->assertCreated();

        $total = (float) DB::table('consumos_visitas')
            ->where('visita_id', $respuesta->json('visita.id'))->sum('subtotal');

        $this->assertEqualsWithDelta(0.00, $total, 0.01);
    }

    public function test_is_solo_ducha_no_crea_cargos_de_entrada(): void
    {
        $this->asegurarCajaAbierta();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' SoloDucha '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'is_solo_ducha' => true,
        ])->assertCreated();

        $this->assertSame(
            0,
            DB::table('consumos_visitas')->where('visita_id', $respuesta->json('visita.id'))->count()
        );
    }

    /** R1.6: sin caja abierta no se registra un ingreso. */
    public function test_sin_caja_abierta_no_se_registra_un_ingreso(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (\App\Models\Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta.');
        }

        $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Sin caja', 'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
        ])->assertStatus(422);
    }

    /** Una llave asignada queda bloqueada mientras la visita este activa. */
    public function test_asignar_una_llave_la_pone_en_uso(): void
    {
        $this->asegurarCajaAbierta();

        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' ConLlave '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'llaves_ids' => [$llave->id],
        ])->assertCreated();

        $this->assertSame('en uso', DB::table('llaves')->where('id', $llave->id)->value('estado'));
    }

    /** Una llave ya tomada no se puede volver a asignar; debe salir un 4xx legible, no un 500. */
    public function test_no_se_puede_asignar_una_llave_ya_ocupada(): void
    {
        $this->asegurarCajaAbierta();

        $llave = DB::table('llaves')->where('estado', 'disponible')->first();
        if (! $llave) {
            $this->markTestSkipped('No hay llaves disponibles.');
        }

        $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Primero '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0, 'llaves_ids' => [$llave->id],
        ])->assertCreated();

        $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Segundo '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0, 'llaves_ids' => [$llave->id],
        ])->assertStatus(422);
    }

    // ── C-02: las dos vias deben comportarse igual ───────────────────────────

    /**
     * C-02: el paso 6 de ClienteIngresoController creaba el ConsumoVisita a secas, sin
     * registrarSalida() ni costo congelado. Verificado en la auditoria: el stock pasaba
     * de 24 a 24 por esta via y de 24 a 22 por POST /consumos.
     */
    public function test_un_consumo_cargado_en_el_ingreso_descuenta_stock(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 6.00, costo: 2.50, stock: 40);

        $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' ConConsumo '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'consumos' => [
                ['id' => $producto->id, 'tipo' => 'producto', 'cantidad' => 3, 'precio' => 6.00],
            ],
        ])->assertCreated();

        $this->assertSame(
            37,
            $this->stockDe($producto),
            'Cargar un producto en el ingreso debe descontarlo del stock, igual que POST /consumos.'
        );
    }

    /** R2.4: toda salida congela el costo en su linea, o el reporte de ganancias miente. */
    public function test_un_consumo_cargado_en_el_ingreso_congela_el_costo(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 6.00, costo: 2.50, stock: 40);

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Costo '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'consumos' => [
                ['id' => $producto->id, 'tipo' => 'producto', 'cantidad' => 2, 'precio' => 6.00],
            ],
        ])->assertCreated();

        $consumo = DB::table('consumos_visitas')
            ->where('visita_id', $respuesta->json('visita.id'))
            ->where('producto_id', $producto->id)
            ->first();

        $this->assertNotNull($consumo);
        $this->assertEqualsWithDelta(
            2.50,
            (float) $consumo->costo_unitario,
            0.0001,
            'costo_unitario NULL hace que GananciaController le asigne costo cero.'
        );
    }

    public function test_un_consumo_cargado_en_el_ingreso_escribe_kardex(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(stock: 25);

        $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Kardex '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'consumos' => [
                ['id' => $producto->id, 'tipo' => 'producto', 'cantidad' => 4, 'precio' => 10],
            ],
        ])->assertCreated();

        $this->assertSame(1, $this->filasDeKardex($producto));
    }

    /** La comprobacion definitiva: las dos vias, mismo producto, mismo efecto. */
    public function test_las_dos_vias_de_cargar_un_consumo_hacen_lo_mismo(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 8.00, costo: 3.00, stock: 100);

        // Via A: dentro del ingreso
        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' ViaA '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'consumos' => [['id' => $producto->id, 'tipo' => 'producto', 'cantidad' => 5, 'precio' => 8.00]],
        ])->assertCreated();

        $visitaId = $respuesta->json('visita.id');
        $stockTrasA = $this->stockDe($producto);
        $kardexTrasA = $this->filasDeKardex($producto);

        // Via B: sobre la misma visita
        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visitaId, 'producto_id' => $producto->id, 'cantidad' => 5,
        ])->assertCreated();

        $this->assertSame($stockTrasA - 5, $this->stockDe($producto));
        $this->assertSame($kardexTrasA + 1, $this->filasDeKardex($producto));

        $costos = DB::table('consumos_visitas')
            ->where('visita_id', $visitaId)->where('producto_id', $producto->id)
            ->pluck('costo_unitario');

        $this->assertCount(2, $costos);
        foreach ($costos as $costo) {
            $this->assertNotNull($costo, 'Las dos vias deben congelar el costo.');
            $this->assertEqualsWithDelta(3.00, (float) $costo, 0.0001);
        }
    }

    // ── POST /consumos ───────────────────────────────────────────────────────

    public function test_un_consumo_toma_el_precio_del_catalogo(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(precio: 7.50, costo: 2.00, stock: 20);

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 2,
        ])
            ->assertCreated()
            ->assertJsonPath('consumo.precio_unitario', '7.50')
            ->assertJsonPath('consumo.subtotal', 15);
    }

    /** R4.2: no se modifica una visita que ya no esta activa. */
    public function test_no_se_carga_un_consumo_a_una_visita_finalizada(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(stock: 10);

        // `forzar` porque la visita tiene la entrada sin cobrar y finalizar ya lo bloquea.
        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", ['forzar' => true, 'motivo' => 'QA-TEST condonación autorizada'])
            ->assertOk();

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 1,
        ])->assertStatus(422);
    }

    /** Si no alcanza el stock, la excepcion revierte toda la transaccion. */
    public function test_un_consumo_sin_stock_suficiente_no_deja_rastro(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(stock: 2);

        $consumosAntes = DB::table('consumos_visitas')->where('visita_id', $visita->id)->count();

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 10,
        ])->assertStatus(500);

        $this->assertSame(
            $consumosAntes,
            DB::table('consumos_visitas')->where('visita_id', $visita->id)->count(),
            'La transaccion debe revertir el consumo si no alcanza el stock.'
        );
        $this->assertSame(2, $this->stockDe($producto));
    }

    /** Un producto de preparacion nace pendiente y no consume existencias. */
    public function test_un_producto_de_preparacion_nace_pendiente_y_no_toca_el_stock(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(requierePreparacion: true, stock: 0);

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 1,
        ])
            ->assertCreated()
            ->assertJsonPath('consumo.estado', 'pendiente');

        $this->assertSame(0, $this->filasDeKardex($producto));
    }

    /** R2.5: borrar un consumo repone al costo con el que salio. */
    public function test_borrar_un_consumo_devuelve_el_stock_por_el_kardex(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $producto = $this->crearProductoDePrueba(costo: 3.00, stock: 20);

        $consumoId = $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id, 'producto_id' => $producto->id, 'cantidad' => 4,
        ])->assertCreated()->json('consumo.id');

        $this->assertSame(16, $this->stockDe($producto));

        $this->comoAdmin()->deleteJson("/api/consumos/{$consumoId}", ['motivo' => 'QA-TEST corrección autorizada', 'reposicion_fisica' => true])->assertOk();

        $this->assertSame(20, $this->stockDe($producto));

        $this->assertDatabaseHas('movimientos_inventario', [
            'producto_id' => $producto->id, 'tipo' => 'devolucion', 'cantidad' => 4,
        ]);
    }

    // ── Multas y personas ────────────────────────────────────────────────────

    /** La multa de rotura no lleva producto ni servicio: solo cuenta como "otros ingresos". */
    public function test_una_multa_de_rotura_no_lleva_producto_ni_servicio(): void
    {
        $visita = $this->crearVisitaDePrueba();

        $consumoId = $this->comoAdmin()->postJson('/api/consumos/multa', [
            'visita_id' => $visita->id, 'monto' => 35, 'descripcion' => 'vaso roto',
        ])->assertCreated()->json('consumo.id');

        $consumo = DB::table('consumos_visitas')->where('id', $consumoId)->first();

        $this->assertNull($consumo->producto_id);
        $this->assertNull($consumo->servicio_id);
        $this->assertStringStartsWith('MULTA/ROTURA:', $consumo->descripcion);
    }

    /**
     * M-04: agregarPersona cobraba 10/5 sin mirar is_invitado, asi que anadir a alguien
     * a una visita de cortesia le cobraba tarifa completa.
     */
    public function test_agregar_una_persona_a_una_visita_de_cortesia_no_cobra(): void
    {
        $this->asegurarCajaAbierta();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Cortesia '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'is_invitado' => true,
            'motivo_cortesia' => 'QA-TEST cortesía autorizada por gerencia',
        ])->assertCreated();

        $visitaId = $respuesta->json('visita.id');

        $this->comoAdmin()->postJson("/api/visitas/{$visitaId}/personas", ['tipo' => 'adulto'])
            ->assertOk();

        $total = (float) DB::table('consumos_visitas')->where('visita_id', $visitaId)->sum('subtotal');

        $this->assertEqualsWithDelta(
            0.00,
            $total,
            0.01,
            'Una visita de cortesia no puede empezar a cobrar al anadir personas.'
        );
    }

    public function test_agregar_y_quitar_una_persona_deja_la_cuenta_como_estaba(): void
    {
        $visita = $this->crearVisitaDePrueba(['cantidad_adultos' => 1, 'cantidad_ninos' => 0]);

        $totalAntes = (float) DB::table('consumos_visitas')->where('visita_id', $visita->id)->sum('subtotal');

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/personas", ['tipo' => 'adulto'])->assertOk();
        $this->assertSame(2, $visita->fresh()->cantidad_adultos);

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/personas/quitar", ['tipo' => 'adulto'])->assertOk();
        $this->assertSame(1, $visita->fresh()->cantidad_adultos);

        $totalDespues = (float) DB::table('consumos_visitas')->where('visita_id', $visita->id)->sum('subtotal');

        $this->assertEqualsWithDelta($totalAntes, $totalDespues, 0.01);
    }
}
