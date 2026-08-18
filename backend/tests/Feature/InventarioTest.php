<?php

namespace Tests\Feature;

use App\Models\Inventario;
use App\Models\Producto;
use App\Services\InventarioCostoService;
use App\Support\RoperoDelCatalogo;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

/**
 * Existencias, kardex y costo promedio ponderado.
 *
 * La regla que sostiene todo esto es R2.1: InventarioCostoService es la UNICA via para
 * mover existencias. La prueba que mas importa de este archivo es
 * test_el_kardex_reconstruye_el_stock: si el saldo no es la suma de los movimientos,
 * alguien esta tocando `inventario` por su cuenta.
 */
class InventarioTest extends SaunaVidaTestCase
{
    // ── Costo promedio ponderado ─────────────────────────────────────────────

    /**
     * R2.2: nuevoCosto = (stock*costoActual + unidades*costoEntrada) / (stock + unidades)
     *
     *   10 unidades a 2.00 + 24 unidades a 2.50
     *   = (10*2.00 + 24*2.50) / 34 = 80/34 = 2.3529
     */
    public function test_una_entrada_recalcula_el_costo_promedio_ponderado(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 5, costo: 2.00, stock: 10);
        $servicio = app(InventarioCostoService::class);

        $servicio->registrarEntrada($producto, 24, 2.50, 'compra', null, null, self::PREFIJO.' entrada');

        $this->assertEqualsWithDelta(2.3529, (float) $producto->fresh()->costo_unitario, 0.0001);
        $this->assertSame(34, $this->stockDe($producto));
    }

    /** Sin stock previo el promedio no tiene con que mezclarse: manda el costo de la entrada. */
    public function test_sin_stock_previo_el_costo_de_la_entrada_pasa_a_ser_el_vigente(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 0);
        $servicio = app(InventarioCostoService::class);

        $servicio->registrarEntrada($producto, 12, 3.75, 'compra');

        $this->assertEqualsWithDelta(3.75, (float) $producto->fresh()->costo_unitario, 0.0001);
    }

    /** R2.2: una salida consume al costo vigente pero NO lo recalcula. */
    public function test_una_salida_no_mueve_el_costo_promedio(): void
    {
        $producto = $this->crearProductoDePrueba(costo: 4.00, stock: 20);
        $servicio = app(InventarioCostoService::class);

        $servicio->registrarSalida($producto, 5, 'venta', null, null, self::PREFIJO.' salida');

        $this->assertEqualsWithDelta(4.00, (float) $producto->fresh()->costo_unitario, 0.0001);
        $this->assertSame(15, $this->stockDe($producto));
    }

    /** R2.6: NULL significa "sin costear", no "costo cero". */
    public function test_un_producto_sin_costo_se_guarda_como_null_no_como_cero(): void
    {
        $respuesta = $this->comoAdmin()->postJson('/api/inventario', [
            'tipo' => 'venta',
            'nombre' => self::PREFIJO.' Sin costo '.uniqid(),
            'precio' => 9.00,
            'stock_inicial' => 6,
        ])->assertCreated();

        $id = $respuesta->json('data.id');
        $this->creados['productos'][] = $id;

        $this->assertNull(Producto::find($id)->costo_unitario);
    }

    public function test_los_productos_sin_costo_aparecen_en_costos_pendientes(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 10);

        $pendientes = $this->comoAdmin()->getJson('/api/inventario/costos-pendientes')
            ->assertOk()->json();

        $this->assertContains(
            $producto->id,
            collect($pendientes)->pluck('id')->all(),
            'Un producto sin costo debe listarse en el asistente de costos pendientes.'
        );
    }

    /** La carga inicial deja su rastro en el kardex para que el costo no aparezca de la nada. */
    public function test_la_carga_inicial_de_costo_escribe_una_fila_de_kardex(): void
    {
        $producto = $this->crearProductoDePrueba(costo: null, stock: 10);
        $filasAntes = $this->filasDeKardex($producto);

        $this->comoAdmin()->postJson('/api/inventario/costos-pendientes', [
            'costos' => [['producto_id' => $producto->id, 'costo_unitario' => 1.80]],
        ])->assertOk();

        $this->assertEqualsWithDelta(1.80, (float) $producto->fresh()->costo_unitario, 0.0001);
        $this->assertSame($filasAntes + 1, $this->filasDeKardex($producto));

        $this->assertDatabaseHas('movimientos_inventario', [
            'producto_id' => $producto->id, 'tipo' => 'inicial', 'cantidad' => 0,
        ]);
    }

    // ── Kardex ───────────────────────────────────────────────────────────────

    /**
     * LA prueba central del inventario: el saldo debe ser exactamente la suma de los
     * movimientos. Si falla, alguien movio stock sin pasar por el servicio.
     */
    public function test_el_kardex_reconstruye_el_stock(): void
    {
        $producto = $this->crearProductoDePrueba(costo: 3.00, stock: 0);
        $servicio = app(InventarioCostoService::class);

        $servicio->registrarEntrada($producto, 40, 3.00, 'compra');
        $servicio->registrarSalida($producto, 7, 'venta');
        $servicio->registrarSalida($producto, 3, 'consumo');
        $servicio->registrarEntrada($producto, 10, 3.20, 'compra');

        $sumaKardex = (int) DB::table('movimientos_inventario')
            ->where('producto_id', $producto->id)->sum('cantidad');

        $this->assertSame(40, $sumaKardex);
        $this->assertSame(40, $this->stockDe($producto));
    }

    public function test_las_salidas_se_guardan_con_signo_negativo(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 10);

        app(InventarioCostoService::class)->registrarSalida($producto, 4, 'venta');

        $movimiento = DB::table('movimientos_inventario')
            ->where('producto_id', $producto->id)->orderByDesc('id')->first();

        $this->assertSame(-4, (int) $movimiento->cantidad);
        $this->assertSame(6, (int) $movimiento->stock_resultante);
    }

    /** R2.5: una devolucion repone al costo con el que salio, no al vigente. */
    public function test_una_devolucion_repone_al_costo_original(): void
    {
        $producto = $this->crearProductoDePrueba(costo: 2.00, stock: 20);
        $servicio = app(InventarioCostoService::class);

        $salida = $servicio->registrarSalida($producto, 5, 'consumo', 'consumo_visita', 999);

        // El proveedor sube de precio entre medias.
        $servicio->registrarEntrada($producto, 30, 5.00, 'compra');
        $costoNuevo = (float) $producto->fresh()->costo_unitario;

        $devolucion = $servicio->revertirSalida($salida, self::PREFIJO.' devolucion');

        $this->assertEqualsWithDelta(
            2.00,
            (float) $devolucion->costo_unitario,
            0.0001,
            'La devolucion debe llevar el costo del movimiento original, no el vigente.'
        );

        $this->assertEqualsWithDelta(
            $costoNuevo,
            (float) $producto->fresh()->costo_unitario,
            0.0001,
            'Una devolucion no puede mover el costo promedio.'
        );
    }

    public function test_buscar_salida_encuentra_el_movimiento_por_su_referencia(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 10);
        $servicio = app(InventarioCostoService::class);

        $salida = $servicio->registrarSalida($producto, 2, 'consumo', 'consumo_visita', 4242);

        $this->assertSame($salida->id, $servicio->buscarSalida('consumo_visita', 4242)?->id);
        $this->assertNull($servicio->buscarSalida('consumo_visita', 999999));
    }

    // ── Ajustes y mermas ─────────────────────────────────────────────────────

    public function test_un_ajuste_exige_motivo(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 10);

        $this->comoAdmin()->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 3, 'tipo' => 'decrement',
        ])->assertStatus(422)->assertJsonValidationErrors('motivo');
    }

    /** R2.3: un ajuste no sabe cuanto costo lo que entra, asi que nunca toca el promedio. */
    public function test_un_ajuste_no_recalcula_el_costo_promedio(): void
    {
        $producto = $this->crearProductoDePrueba(costo: 4.00, stock: 10);

        $this->comoAdmin()->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 20, 'tipo' => 'increment', 'motivo' => self::PREFIJO.' conteo',
        ])->assertOk();

        $this->assertEqualsWithDelta(4.00, (float) $producto->fresh()->costo_unitario, 0.0001);
        $this->assertSame(30, $this->stockDe($producto));
    }

    /** `set` se traduce a la diferencia para que el kardex registre el movimiento real. */
    public function test_el_conteo_fisico_se_traduce_a_la_diferencia(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 30);

        $this->comoAdmin()->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 22, 'tipo' => 'set', 'motivo' => self::PREFIJO.' conteo fisico',
        ])->assertOk();

        $this->assertSame(22, $this->stockDe($producto));

        $movimiento = DB::table('movimientos_inventario')
            ->where('producto_id', $producto->id)->orderByDesc('id')->first();

        $this->assertSame(-8, (int) $movimiento->cantidad, 'Debe registrar la diferencia, no un salto.');
    }

    public function test_un_conteo_que_no_cambia_nada_no_escribe_kardex(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 15);
        $filasAntes = $this->filasDeKardex($producto);

        $this->comoAdmin()->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 15, 'tipo' => 'set', 'motivo' => self::PREFIJO.' sin cambios',
        ])->assertOk();

        $this->assertSame($filasAntes, $this->filasDeKardex($producto));
    }

    /**
     * R2.8: una merma registra un hecho consumado. El stock puede quedar negativo porque
     * la realidad ya lo dejo asi; forzarlo a cero escondería el descuadre.
     */
    public function test_una_merma_puede_dejar_el_stock_en_negativo(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 3);

        $this->comoAdmin()->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 8, 'tipo' => 'decrement',
            'motivo' => self::PREFIJO.' rotura en almacen', 'es_merma' => true,
        ])->assertOk();

        $this->assertSame(-5, $this->stockDe($producto));

        $this->assertDatabaseHas('movimientos_inventario', [
            'producto_id' => $producto->id, 'tipo' => 'merma',
        ]);
    }

    /** Una venta si valida el stock: no se vende lo que no hay. */
    public function test_una_salida_de_venta_no_puede_dejar_el_stock_en_negativo(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 2);

        $this->expectException(\Exception::class);

        app(InventarioCostoService::class)->registrarSalida($producto, 5, 'venta');
    }

    // ── Alta de producto ─────────────────────────────────────────────────────

    /** El stock inicial entra por el kardex para que el saldo sea la suma de sus movimientos. */
    public function test_el_stock_inicial_entra_por_el_kardex(): void
    {
        $respuesta = $this->comoAdmin()->postJson('/api/inventario', [
            'tipo' => 'venta',
            'nombre' => self::PREFIJO.' Alta '.uniqid(),
            'precio' => 12.00, 'costo_unitario' => 5.00, 'stock_inicial' => 24,
        ])->assertCreated();

        $id = $respuesta->json('data.id');
        $this->creados['productos'][] = $id;

        $producto = Producto::findOrFail($id);

        $this->assertSame(24, $this->stockDe($producto));

        $this->assertDatabaseHas('movimientos_inventario', [
            'producto_id' => $id, 'tipo' => 'inicial', 'cantidad' => 24,
        ]);

        $suma = (int) DB::table('movimientos_inventario')->where('producto_id', $id)->sum('cantidad');
        $this->assertSame(24, $suma);
    }

    /** R2.7: los productos de preparacion no llevan existencias. */
    public function test_un_producto_de_preparacion_no_lleva_stock(): void
    {
        $producto = $this->crearProductoDePrueba(requierePreparacion: true, stock: 0);

        $this->assertFalse(app(InventarioCostoService::class)->llevaStock($producto));
    }

    /** El costo no se edita a mano desde la ficha: lo mueve el promedio con cada compra. */
    public function test_editar_el_producto_no_permite_reescribir_el_costo(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 10, costo: 4.00, stock: 10);

        $this->comoAdmin()->putJson("/api/inventario/{$producto->id}", [
            'tipo' => 'venta', 'nombre' => $producto->nombre, 'precio' => 14.00,
            'costo_unitario' => 99.00,
        ])->assertOk();

        $this->assertEqualsWithDelta(4.00, (float) $producto->fresh()->costo_unitario, 0.0001);
        $this->assertEqualsWithDelta(14.00, (float) $producto->fresh()->precio, 0.01);
    }

    public function test_cambiar_el_precio_deja_rastro_en_el_historial(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 10, stock: 5);

        $this->comoAdmin()->putJson("/api/inventario/{$producto->id}", [
            'tipo' => 'venta', 'nombre' => $producto->nombre, 'precio' => 13.50,
        ])->assertOk();

        $this->assertDatabaseHas('historial_precios', [
            'target_type' => 'producto', 'target_id' => $producto->id,
            'precio_anterior' => 10.00, 'precio_nuevo' => 13.50,
        ]);
    }

    // ── KPIs ─────────────────────────────────────────────────────────────────

    public function test_las_estadisticas_informan_las_dos_caras_del_valor(): void
    {
        $this->comoAdmin()->getJson('/api/inventario/stats')
            ->assertOk()
            ->assertJsonStructure([
                'valor_total', 'valor_venta', 'ganancia_potencial',
                'valor_stock_venta', 'valor_venta_costeado',
                'productos_venta', 'productos_venta_costeados', 'unidades_venta_sin_costo',
                'valor_ropero', 'unidades_ropero', 'productos_alquiler', 'productos_alquiler_costeados',
                'productos_sin_costo', 'en_alquiler', 'bajas_mes',
                'stock_bajo', 'agotados', 'fecha',
            ]);
    }

    /** Los KPIs se miden por delta: la suite corre contra la base real, con 75 productos. */
    private function statsDeInventario(): array
    {
        return $this->comoAdmin()->getJson('/api/inventario/stats')->assertOk()->json();
    }

    /**
     * El corazon del arreglo. `costo_unitario ?? 0` convertia cada producto sin costear en
     * margen del 100 %: con 71 de 75 productos sin costo, el KPI reportaba S/ 14 013.50 de
     * ganancia sobre un almacen con S/ 75.50 de costo conocido (R2.6).
     */
    public function test_un_producto_sin_costo_no_aporta_ganancia_potencial(): void
    {
        $antes = $this->statsDeInventario();

        $this->crearProductoDePrueba(precio: 100, costo: null, stock: 10);

        $despues = $this->statsDeInventario();

        // El precio de lista si sube: es un hecho verificable, no hace falta inventar nada.
        $this->assertEqualsWithDelta(
            1000.00,
            $despues['valor_venta'] - $antes['valor_venta'],
            0.01,
            'El precio de lista del stock de venta debe subir aunque falte el costo.'
        );

        $this->assertEqualsWithDelta(
            0.00,
            $despues['ganancia_potencial'] - $antes['ganancia_potencial'],
            0.01,
            'Contar S/ 1000 de margen sobre un producto sin costear es inventar la ganancia.'
        );

        $this->assertSame(1, $despues['productos_sin_costo'] - $antes['productos_sin_costo']);
        $this->assertSame(0, $despues['productos_venta_costeados'] - $antes['productos_venta_costeados']);
        $this->assertSame(10, $despues['unidades_venta_sin_costo'] - $antes['unidades_venta_sin_costo']);
    }

    /** La contraparte: un getStats() que devolviera siempre cero pasaria el test anterior. */
    public function test_un_producto_costeado_aporta_su_margen_completo(): void
    {
        $antes = $this->statsDeInventario();

        $this->crearProductoDePrueba(precio: 10, costo: 4, stock: 10);

        $despues = $this->statsDeInventario();

        $this->assertEqualsWithDelta(60.00, $despues['ganancia_potencial'] - $antes['ganancia_potencial'], 0.01);
        $this->assertEqualsWithDelta(100.00, $despues['valor_venta_costeado'] - $antes['valor_venta_costeado'], 0.01);
        $this->assertEqualsWithDelta(40.00, $despues['valor_stock_venta'] - $antes['valor_stock_venta'], 0.01);
        $this->assertSame(1, $despues['productos_venta_costeados'] - $antes['productos_venta_costeados']);

        // La franja muestra las tres cifras juntas: tienen que cuadrar entre si.
        $this->assertEqualsWithDelta(
            $despues['ganancia_potencial'],
            $despues['valor_venta_costeado'] - $despues['valor_stock_venta'],
            0.01,
            'ganancia_potencial debe ser exactamente valor_venta_costeado menos valor_stock_venta.'
        );
    }

    /**
     * Un alquiler se presta y vuelve, y el stock no se repone al devolver
     * (docs/flujos/05-llaves-y-alquileres.md), asi que precio x unidades describiria una
     * venta que nunca ocurre: 500 toallas de S/ 3 no son S/ 1500 por cobrar.
     */
    public function test_un_articulo_de_alquiler_no_entra_en_la_ganancia_sino_en_el_ropero(): void
    {
        $antes = $this->statsDeInventario();

        $this->crearProductoDePrueba(precio: 2, costo: 1, stock: 100, categoria: 'Alquiler');

        $despues = $this->statsDeInventario();

        $this->assertEqualsWithDelta(
            0.00,
            $despues['valor_venta'] - $antes['valor_venta'],
            0.01,
            'El ropero no se vende: no puede sumar al precio de lista del stock de venta.'
        );
        $this->assertEqualsWithDelta(0.00, $despues['ganancia_potencial'] - $antes['ganancia_potencial'], 0.01);
        $this->assertEqualsWithDelta(100.00, $despues['valor_ropero'] - $antes['valor_ropero'], 0.01);
        $this->assertSame(100, $despues['unidades_ropero'] - $antes['unidades_ropero']);
        $this->assertSame(1, $despues['productos_alquiler'] - $antes['productos_alquiler']);
    }

    /** Un insumo que se arma al momento no lleva existencias: no hay nada que valorizar. */
    public function test_los_insumos_de_preparacion_no_suman_al_valor_del_inventario(): void
    {
        $antes = $this->statsDeInventario();

        $this->crearProductoDePrueba(precio: 8, costo: 3, stock: 5, requierePreparacion: true);

        $despues = $this->statsDeInventario();

        foreach (['valor_total', 'valor_venta', 'ganancia_potencial', 'valor_ropero'] as $cifra) {
            $this->assertEqualsWithDelta(
                0.00,
                $despues[$cifra] - $antes[$cifra],
                0.01,
                "Un insumo de preparacion no debe mover {$cifra}."
            );
        }

        $this->assertSame(0, $despues['productos_sin_costo'] - $antes['productos_sin_costo']);
        $this->assertSame(0, $despues['productos_venta'] - $antes['productos_venta']);
    }

    /**
     * Los productos antiguos que solo llevan `categoria = 'Alquiler'` ya contaban como
     * ropero al cargar un consumo. El catalogo y los KPIs miraban solo el flag, asi que
     * decian otra cosa que el resto del sistema.
     */
    public function test_el_detector_de_alquiler_mira_la_categoria_ademas_del_flag(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 2, costo: 1, stock: 50, categoria: 'Alquiler');
        $producto->update(['es_alquiler' => false]);   // producto antiguo: solo la categoria

        $this->assertTrue($producto->fresh()->esAlquiler());

        $fila = collect($this->comoAdmin()->getJson('/api/inventario')->assertOk()->json())
            ->firstWhere('id', $producto->id);

        $this->assertSame('alquiler', $fila['tipo']);
    }

    /** Recepcion no ve costos ni margenes: el backend los omite, no solo la interfaz. */
    public function test_las_cifras_de_costo_no_se_sirven_a_recepcion(): void
    {
        $datos = $this->comoRecepcion()->getJson('/api/inventario/stats')->assertOk()->json();

        foreach (['valor_total', 'ganancia_potencial', 'valor_stock_venta', 'valor_venta_costeado', 'valor_ropero'] as $cifra) {
            $this->assertArrayNotHasKey($cifra, $datos, "Recepcion no debe recibir {$cifra}.");
        }

        // Lo que no es dinero si sigue llegando: la franja tiene que poder pintarse.
        $this->assertArrayHasKey('stock_bajo', $datos);
        $this->assertArrayHasKey('agotados', $datos);
    }

    /**
     * Guardian de la migracion del ropero: si alguien vuelve a crear estas prendas como
     * producto de venta, el KPI vuelve a inflarse en unos S/ 7 500 sin avisar.
     */
    public function test_los_articulos_de_ropero_del_catalogo_estan_marcados_como_alquiler(): void
    {
        // La migracion se aplica cuando recepcion este avisada, porque cambia su flujo:
        // estas prendas pasan a exigir devolucion antes de cerrar la cuenta. Hasta
        // entonces el guardian no tiene nada que vigilar y se salta en vez de fallar.
        $aplicada = DB::table('migrations')
            ->where('migration', 'like', '%marcar_ropero_como_alquiler')
            ->exists();

        if (! $aplicada) {
            $this->markTestSkipped('La migracion del ropero todavia no se ha aplicado en esta base.');
        }

        $revisados = 0;

        foreach (RoperoDelCatalogo::NOMBRES as $nombre) {
            $producto = Producto::where('nombre', $nombre)->first();

            if (! $producto) {
                continue;   // catalogo distinto: base recien sembrada u otro local
            }

            $revisados++;
            $this->assertTrue(
                $producto->esAlquiler(),
                "El articulo de ropero '{$nombre}' debe estar marcado como alquiler."
            );
        }

        if ($revisados === 0) {
            $this->markTestSkipped('El catalogo de esta base no tiene los articulos de ropero.');
        }
    }

    /**
     * A-14: DashboardController usaba `<` y InventarioController `<=`, asi que un
     * producto justo en el minimo (el caso mas frecuente, porque el minimo por defecto
     * es 5) salia en una pantalla y no en la otra.
     *
     * Las dos cifras no son identicas por diseno: Inventario separa "stock bajo" de
     * "agotados", y el aviso del panel los junta. Lo que tiene que cuadrar es la suma.
     */
    public function test_el_dashboard_y_el_inventario_cuentan_igual_el_stock_bajo(): void
    {
        $producto = $this->crearProductoDePrueba(stock: 5);   // stock_minimo por defecto: 5

        $inventario = $this->comoAdmin()->getJson('/api/inventario/stats')->assertOk();

        $delInventario = (int) $inventario->json('stock_bajo') + (int) $inventario->json('agotados');

        $delDashboard = (int) $this->comoAdmin()->getJson('/api/dashboard/stats')
            ->assertOk()->json('alertas_stock');

        $this->assertSame(
            $delInventario,
            $delDashboard,
            'stock_bajo + agotados del inventario debe coincidir con las alertas del panel.'
        );
    }
}
