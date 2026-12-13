<?php

namespace Tests\Feature;

use App\Models\Cliente;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\SaunaVidaTestCase;

/**
 * Los endpoints que devolvian 500 en la auditoria del 16/08/2026.
 *
 * Cada prueba afirma el comportamiento CORRECTO, no el observado: mientras el defecto
 * siga vivo la prueba falla, y al corregirlo pasa a verde. Ese es el punto.
 */
class EndpointsRotosTest extends SaunaVidaTestCase
{
    /**
     * C-01: el modelo Cliente nunca tuvo la relacion visitas(), y ClienteController la
     * usa en withCount, with y whereHas. Toda la API de clientes devolvia 500.
     */
    public function test_listado_de_clientes_responde(): void
    {
        $this->comoAdmin()->getJson('/api/clientes')
            ->assertOk()
            ->assertJsonStructure(['data', 'current_page', 'last_page', 'per_page', 'total']);
    }

    /**
     * M-09: devolvia los 1607 clientes de golpe, cada uno con su ultima visita. La
     * pantalla de busqueda de clientes prevista habria nacido lenta.
     */
    public function test_el_listado_de_clientes_viene_paginado(): void
    {
        $respuesta = $this->comoAdmin()->getJson('/api/clientes')->assertOk();

        $this->assertLessThanOrEqual(
            50,
            count($respuesta->json('data')),
            'Sin paginar, esta respuesta trae las 1607 filas.'
        );

        $this->assertGreaterThan(1, (int) $respuesta->json('last_page'));
    }

    public function test_se_puede_pedir_una_pagina_concreta(): void
    {
        $primera = $this->comoAdmin()->getJson('/api/clientes?per_page=10&page=1')->assertOk();
        $segunda = $this->comoAdmin()->getJson('/api/clientes?per_page=10&page=2')->assertOk();

        $this->assertCount(10, $primera->json('data'));
        $this->assertSame(2, (int) $segunda->json('current_page'));

        // El orden tiene que ser estable: ningun cliente puede salir en las dos paginas.
        $idsPrimera = array_column($primera->json('data'), 'id');
        $idsSegunda = array_column($segunda->json('data'), 'id');

        $this->assertEmpty(
            array_intersect($idsPrimera, $idsSegunda),
            'Un cliente aparece en dos paginas: al orden le falta un desempate estable.'
        );
    }

    public function test_busqueda_de_clientes_responde(): void
    {
        $this->comoAdmin()->getJson('/api/clientes?search=a')
            ->assertOk()
            ->assertJsonStructure(['data', 'total']);
    }

    public function test_la_busqueda_encuentra_por_nombre(): void
    {
        $cliente = Cliente::create([
            'nombre' => self::PREFIJO.' Buscable Zutano', 'estado' => 'activo',
        ]);

        $ids = array_column(
            $this->comoAdmin()->getJson('/api/clientes?search=Buscable+Zutano')
                ->assertOk()->json('data'),
            'id'
        );

        $this->assertContains($cliente->id, $ids);
    }

    #[DataProvider('filtrosDeClientes')]
    public function test_los_filtros_de_clientes_responden(string $consulta): void
    {
        $this->comoAdmin()->getJson("/api/clientes?{$consulta}")
            ->assertOk()
            ->assertJsonStructure(['data', 'total']);
    }

    public static function filtrosDeClientes(): array
    {
        return [
            'vip por frecuencia' => ['tipo=vip&sort=frecuentes'],
            'estandar' => ['tipo=std'],
            'todos, recientes' => ['tipo=all&sort=recientes'],
            'busqueda con filtro' => ['search=a&tipo=vip&per_page=5'],
        ];
    }

    /** `vip` son los de mas de 5 visitas; el filtro tiene que respetarlo al paginar. */
    public function test_el_filtro_vip_solo_trae_clientes_frecuentes(): void
    {
        $data = $this->comoAdmin()->getJson('/api/clientes?tipo=vip&per_page=25')
            ->assertOk()->json('data');

        foreach ($data as $cliente) {
            $this->assertGreaterThan(5, (int) $cliente['visitas_count']);
        }
    }

    public function test_el_filtro_estandar_solo_trae_los_de_pocas_visitas(): void
    {
        $data = $this->comoAdmin()->getJson('/api/clientes?tipo=std&per_page=25')
            ->assertOk()->json('data');

        foreach ($data as $cliente) {
            $this->assertLessThanOrEqual(5, (int) $cliente['visitas_count']);
        }
    }

    public function test_ficha_de_cliente_responde(): void
    {
        $cliente = Cliente::create(['nombre' => self::PREFIJO.' Ficha', 'estado' => 'activo']);

        $this->comoAdmin()->getJson("/api/clientes/{$cliente->id}")
            ->assertOk()
            ->assertJsonStructure(['cliente', 'stats' => ['total_visitas', 'total_gastado', 'ultima_visita']]);
    }

    /**
     * A-07: total_gastado sumaba pagos.monto, columna que no existe (es monto_total),
     * asi que siempre daba 0.
     */
    public function test_total_gastado_del_cliente_suma_los_pagos_completados(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $clienteId = $visita->cliente_id;

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $clienteId,
            'visita_id' => $visita->id,
            'monto_total' => 37.50,
            'medio_pago' => 'efectivo',
        ])->assertOk();

        $respuesta = $this->comoAdmin()->getJson("/api/clientes/{$clienteId}")->assertOk();

        $this->assertEqualsWithDelta(
            37.50,
            (float) $respuesta->json('stats.total_gastado'),
            0.01,
            'total_gastado debe sumar pagos.monto_total, no una columna inexistente.'
        );
    }

    /**
     * C-04: VentaDetalle no define relacion servicio() y venta_detalles no tiene
     * servicio_id — una venta de barra es siempre de productos.
     */
    public function test_detalle_de_origen_de_una_venta_responde(): void
    {
        $ventaId = DB::table('ventas')->orderByDesc('id')->value('id');

        if (! $ventaId) {
            $this->markTestSkipped('No hay ventas en la base para probar el detalle.');
        }

        $this->comoAdmin()->getJson("/api/movimientos/detalle-origen?tipo=venta&id={$ventaId}")
            ->assertOk()
            ->assertJsonIsArray();
    }

    public function test_detalle_de_origen_de_un_pago_responde(): void
    {
        $pagoId = DB::table('pagos')->whereNotNull('visita_id')->orderByDesc('id')->value('id');

        if (! $pagoId) {
            $this->markTestSkipped('No hay pagos con visita en la base.');
        }

        $this->comoAdmin()->getJson("/api/movimientos/detalle-origen?tipo=pago&id={$pagoId}")
            ->assertOk();
    }

    /**
     * M-06: detalle-origen anadia las entradas Adulto/Nino a mano con precio 10/5, pero
     * esas entradas YA venian en visita->consumos. Salian dos veces, la segunda con un
     * precio que puede no ser el cobrado.
     */
    public function test_el_detalle_de_un_pago_no_duplica_las_entradas(): void
    {
        $visita = $this->crearVisitaDePrueba(['cantidad_adultos' => 2, 'cantidad_ninos' => 1]);

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id,
            'visita_id' => $visita->id,
            'monto_total' => 25,
            'medio_pago' => 'efectivo',
        ])->assertOk();

        $pagoId = DB::table('pagos')->where('visita_id', $visita->id)->orderByDesc('id')->value('id');

        $items = $this->comoAdmin()
            ->getJson("/api/movimientos/detalle-origen?tipo=pago&id={$pagoId}")
            ->assertOk()
            ->json();

        $entradasAdulto = collect($items)->filter(
            fn ($i) => str_contains(mb_strtolower($i['nombre'] ?? ''), 'entrada adulto')
        );

        $this->assertCount(
            1,
            $entradasAdulto,
            'La entrada de adulto debe aparecer una sola vez: ya viene en los consumos de la visita.'
        );
    }

    /**
     * C-03 y su continuacion. `POST /movimientos` acepto durante un tiempo un campo
     * `items_reajuste` que anulaba consumos y devolvia stock. Se retiro: era un
     * movimiento suelto que dejaba el pago con su importe viejo, borraba el consumo sin
     * rastro y solo funcionaba al descontar. Ese endpoint vuelve a ser lo que dice su
     * nombre —ingresos y gastos manuales— y las correcciones van por POST /correcciones,
     * cubierto en CorreccionCajaTest.
     *
     * Se conserva esta prueba para que el campo no reaparezca por la puerta de atras:
     * si alguien lo vuelve a aceptar, el consumo se anularia sin quedar firmado.
     */
    public function test_movimientos_ya_no_anula_consumos_por_su_cuenta(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 12, costo: 5, stock: 30);
        $visita = $this->crearVisitaDePrueba();

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id,
            'producto_id' => $producto->id,
            'cantidad' => 3,
        ])->assertCreated();

        $this->assertSame(27, $this->stockDe($producto), 'El consumo debe descontar 3 unidades.');

        $consumoId = DB::table('consumos_visitas')
            ->where('visita_id', $visita->id)->where('producto_id', $producto->id)
            ->orderByDesc('id')->value('id');

        $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 36,
            'tipo' => 'egreso',
            'descripcion' => self::PREFIJO.' intento de reajuste con items',
            'medio_pago' => 'efectivo',
            'items_reajuste' => [
                ['tipo' => 'consumo', 'id' => $consumoId, 'cantidad' => 3],
            ],
        ])->assertSuccessful();

        $this->assertSame(27, $this->stockDe($producto), 'El gasto manual no debe tocar el stock.');
        $this->assertDatabaseHas('consumos_visitas', ['id' => $consumoId, 'estado' => 'entregado']);
    }

    /**
     * C-09: la validacion aceptaba 'transferencia', que no esta en el enum
     * enum('efectivo','yape','mixto') — MySQL responde "Data truncated" y sale un 500.
     */
    public function test_un_medio_de_pago_fuera_del_enum_se_rechaza_con_422(): void
    {
        $caja = $this->asegurarCajaAbierta();

        $movimientoId = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 15, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' movimiento base', 'medio_pago' => 'efectivo',
        ])->assertSuccessful()->json('id');

        $this->creados['movimientos_caja'][] = $movimientoId;

        $this->comoAdmin()->putJson("/api/movimientos/{$movimientoId}", [
            'monto' => 15, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' con transferencia', 'medio_pago' => 'transferencia',
        ])->assertStatus(422);
    }

    /** A-04: sin `min`, un ingreso negativo resta del saldo sin parecerlo. */
    public function test_no_se_admite_un_movimiento_con_monto_negativo(): void
    {
        $this->asegurarCajaAbierta();

        $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => -500, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' monto negativo', 'medio_pago' => 'efectivo',
        ])->assertStatus(422);
    }

    /** A-04: sin `in`, un medio_pago libre puede guardarse como cadena vacia — dinero invisible. */
    public function test_no_se_admite_un_medio_de_pago_inventado_al_crear(): void
    {
        $this->asegurarCajaAbierta();

        $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 10, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' medio raro', 'medio_pago' => 'criptomoneda',
        ])->assertStatus(422);
    }

    /**
     * A-03: la apertura entra en el saldo esperado a proposito (es dinero fisico).
     * Borrarla resta el fondo fijo y el arqueo marca un sobrante falso.
     *
     * La prueba corre contra la base real, asi que copia la fila antes y la repone si el
     * endpoint llega a borrarla. Sin esa red, ejecutar esta prueba con el defecto vivo
     * borra la apertura de la caja del turno en curso: paso una vez durante la auditoria.
     */
    public function test_no_se_puede_borrar_el_movimiento_de_apertura(): void
    {
        $caja = $this->asegurarCajaAbierta();

        $apertura = DB::table('movimientos_caja')
            ->where('caja_id', $caja->id)
            ->where('descripcion', 'Apertura de caja')
            ->first();

        if (! $apertura) {
            $this->markTestSkipped('La caja abierta no tiene movimiento de apertura.');
        }

        try {
            $this->comoAdmin()->deleteJson("/api/movimientos/{$apertura->id}")->assertStatus(422);

            $this->assertDatabaseHas('movimientos_caja', ['id' => $apertura->id]);
        } finally {
            if (! DB::table('movimientos_caja')->where('id', $apertura->id)->exists()) {
                DB::table('movimientos_caja')->insert((array) $apertura);
                fwrite(STDERR, "\n[A-03] La apertura se borro y se repuso: la guarda no esta activa.\n");
            }
        }
    }

    /** A-03: un movimiento con pago_id pertenece a un documento; se anula el documento, no el movimiento. */
    public function test_no_se_puede_borrar_el_movimiento_de_un_pago(): void
    {
        $visita = $this->crearVisitaDePrueba();

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 20, 'medio_pago' => 'efectivo',
        ])->assertOk();

        $movimientoId = DB::table('movimientos_caja')->whereNotNull('pago_id')
            ->orderByDesc('id')->value('id');

        $this->comoAdmin()->deleteJson("/api/movimientos/{$movimientoId}")->assertStatus(422);
    }
}
