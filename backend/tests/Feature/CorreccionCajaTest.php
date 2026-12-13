<?php

namespace Tests\Feature;

use App\Models\Caja;
use App\Models\ConsumoVisita;
use App\Models\CorreccionCaja;
use App\Models\MovimientoCaja;
use App\Models\Pago;
use App\Models\Producto;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

/**
 * Correccion de un cobro ya registrado (POST /correcciones).
 *
 * Lo que se comprueba aqui es justo lo que el "reajuste" viejo hacia mal: que el
 * documento y la caja terminen diciendo lo mismo, que el stock se mueva, que quede
 * firmado y que un turno cerrado no se pueda tocar.
 */
class CorreccionCajaTest extends SaunaVidaTestCase
{
    /**
     * Deja una visita cobrada por completo y devuelve [visita, pago, consumo del producto].
     */
    private function visitaCobrada(Producto $producto, int $cantidad = 3, string $medio = 'efectivo'): array
    {
        $visita = $this->crearVisitaDePrueba();

        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visita->id,
            'producto_id' => $producto->id,
            'cantidad' => $cantidad,
        ])->assertCreated();

        $consumo = ConsumoVisita::where('visita_id', $visita->id)
            ->where('producto_id', $producto->id)
            ->firstOrFail();

        $total = (float) ConsumoVisita::where('visita_id', $visita->id)->sum('subtotal');

        $respuesta = $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id,
            'visita_id' => $visita->id,
            'monto_total' => $total,
            'medio_pago' => $medio,
        ])->assertOk();

        return [$visita, Pago::findOrFail($respuesta->json('pago.id')), $consumo];
    }

    public function test_quitar_un_item_baja_el_cobro_devuelve_stock_y_queda_firmado(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 8.00, costo: 3.00, stock: 20);
        [, $pago, $consumo] = $this->visitaCobrada($producto, cantidad: 2);

        $totalAntes = (float) $pago->monto_total;
        $stockAntes = $this->stockDe($producto);

        $permiso = DB::table('permissions')->where('code', 'cobros.corregir')->value('id');
        $this->recepcionista->permisosAdicionales()->sync([$permiso => ['granted_by' => $this->admin->id, 'granted_at' => now()]]);
        $this->recepcionista->unsetRelation('permisosAdicionales');
        $respuesta = $this->comoRecepcion()->postJson('/api/correcciones', [
            'origen_tipo' => 'pago',
            'origen_id' => $pago->id,
            'motivo' => self::PREFIJO.' se cargo a la mesa equivocada',
            'medio_pago_delta' => 'efectivo',
            'lineas' => [
                ['accion' => 'anular', 'id' => $consumo->id, 'cantidad' => 0],
            ],
        ]);

        $respuesta->assertCreated();

        // El documento baja: 2 unidades x 8.00 = 16.00 menos.
        $pago->refresh();
        $this->assertEqualsWithDelta($totalAntes - 16.00, (float) $pago->monto_total, 0.01);

        // Y su movimiento de caja dice lo mismo. Esto es lo que el reajuste viejo no hacia:
        // dejaba el pago en su importe original y sumaba un egreso aparte.
        $movimientos = MovimientoCaja::where('pago_id', $pago->id)->get();
        $this->assertCount(1, $movimientos, 'Una correccion no debe crear movimientos nuevos.');
        $this->assertEqualsWithDelta((float) $pago->monto_total, (float) $movimientos->first()->monto, 0.01);

        // Las unidades vuelven al almacen.
        $this->assertSame($stockAntes + 2, $this->stockDe($producto));

        // El consumo no se borra: queda anulado y sin importe, para conservar el rastro.
        $consumo->refresh();
        $this->assertSame('anulado', $consumo->estado);
        $this->assertEqualsWithDelta(0.0, (float) $consumo->subtotal, 0.01);

        // Y la firma, que es la razon de ser de todo esto.
        $correccion = CorreccionCaja::where('origen_tipo', 'pago')->where('origen_id', $pago->id)->firstOrFail();
        $this->assertSame($this->recepcionista->id, $correccion->usuario_id);
        $this->assertEqualsWithDelta(-16.00, (float) $correccion->delta, 0.01);
        $this->assertStringContainsString('mesa equivocada', $correccion->motivo);
        $this->assertSame(1, (int) $movimientos->first()->correcciones_count);
    }

    public function test_bajar_la_cantidad_devuelve_solo_las_unidades_quitadas(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 5.00, costo: 2.00, stock: 30);
        [, $pago, $consumo] = $this->visitaCobrada($producto, cantidad: 3);

        $stockAntes = $this->stockDe($producto);

        $this->comoAdmin()->postJson('/api/correcciones', [
            'origen_tipo' => 'pago',
            'origen_id' => $pago->id,
            'motivo' => self::PREFIJO.' solo consumio una',
            'medio_pago_delta' => 'efectivo',
            'lineas' => [
                ['accion' => 'ajustar', 'id' => $consumo->id, 'cantidad' => 1],
            ],
        ])->assertCreated();

        // Se devuelven 2 de las 3, no la linea entera.
        $this->assertSame($stockAntes + 2, $this->stockDe($producto));

        $consumo->refresh();
        $this->assertSame(1, (int) $consumo->cantidad);
        $this->assertEqualsWithDelta(5.00, (float) $consumo->subtotal, 0.01);
    }

    public function test_agregar_un_item_olvidado_sube_el_cobro_y_descuenta_stock(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 4.00, costo: 1.50, stock: 10);
        $olvidado = $this->crearProductoDePrueba(precio: 6.00, costo: 2.00, stock: 10);
        [, $pago] = $this->visitaCobrada($producto, cantidad: 1);

        $totalAntes = (float) $pago->monto_total;
        $stockAntes = $this->stockDe($olvidado);

        $this->comoAdmin()->postJson('/api/correcciones', [
            'origen_tipo' => 'pago',
            'origen_id' => $pago->id,
            'motivo' => self::PREFIJO.' falto registrar',
            'medio_pago_delta' => 'efectivo',
            'lineas' => [
                ['accion' => 'agregar', 'tipo' => 'producto', 'id' => $olvidado->id, 'cantidad' => 2],
            ],
        ])->assertCreated();

        $pago->refresh();
        $this->assertEqualsWithDelta($totalAntes + 12.00, (float) $pago->monto_total, 0.01);

        // Aqui esta el agujero que tenia el reajuste viejo: entraba el dinero pero el
        // producto seguia figurando en el almacen.
        $this->assertSame($stockAntes - 2, $this->stockDe($olvidado));

        $nuevo = ConsumoVisita::where('producto_id', $olvidado->id)->latest('id')->firstOrFail();
        $this->assertEqualsWithDelta(2.00, (float) $nuevo->costo_unitario, 0.01, 'El costo debe quedar congelado en la linea.');
    }

    public function test_no_se_puede_devolver_por_un_medio_por_el_que_el_cliente_no_pago(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 9.00, costo: 3.00, stock: 10);
        [, $pago, $consumo] = $this->visitaCobrada($producto, cantidad: 1, medio: 'yape');

        // El total incluye la entrada de la visita ademas del producto.
        $totalAntes = (float) $pago->monto_total;

        $respuesta = $this->comoAdmin()->postJson('/api/correcciones', [
            'origen_tipo' => 'pago',
            'origen_id' => $pago->id,
            'motivo' => self::PREFIJO.' devolucion mal encaminada',
            'medio_pago_delta' => 'efectivo',
            'lineas' => [
                ['accion' => 'anular', 'id' => $consumo->id, 'cantidad' => 0],
            ],
        ]);

        $respuesta->assertStatus(422);

        // Y nada se aplico a medias.
        $pago->refresh();
        $consumo->refresh();
        $this->assertEqualsWithDelta($totalAntes, (float) $pago->monto_total, 0.01);
        $this->assertNotSame('anulado', $consumo->estado);
    }

    public function test_un_cobro_de_turno_cerrado_no_se_corrige(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 7.00, costo: 2.00, stock: 10);
        [, $pago, $consumo] = $this->visitaCobrada($producto, cantidad: 1);

        // Se reasigna el pago a un turno anterior ya cerrado, que es la situacion real:
        // el error se descubre al dia siguiente.
        $cerrada = Caja::where('estado', 'cerrada')->latest('id')->first();

        if (! $cerrada) {
            $this->markTestSkipped('No hay ninguna caja cerrada en la base para esta comprobacion.');
        }

        $pago->update(['caja_id' => $cerrada->id]);

        $respuesta = $this->comoAdmin()->postJson('/api/correcciones', [
            'origen_tipo' => 'pago',
            'origen_id' => $pago->id,
            'motivo' => self::PREFIJO.' correccion tardia',
            'medio_pago_delta' => 'efectivo',
            'lineas' => [
                ['accion' => 'anular', 'id' => $consumo->id, 'cantidad' => 0],
            ],
        ]);

        $respuesta->assertStatus(422);
        $this->assertStringContainsString('turno', strtolower($respuesta->json('message')));
    }

    public function test_el_motivo_es_obligatorio(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 3.00, costo: 1.00, stock: 10);
        [, $pago, $consumo] = $this->visitaCobrada($producto, cantidad: 1);

        $this->comoAdmin()->postJson('/api/correcciones', [
            'origen_tipo' => 'pago',
            'origen_id' => $pago->id,
            'motivo' => '',
            'lineas' => [
                ['accion' => 'anular', 'id' => $consumo->id, 'cantidad' => 0],
            ],
        ])->assertStatus(422);
    }
}
