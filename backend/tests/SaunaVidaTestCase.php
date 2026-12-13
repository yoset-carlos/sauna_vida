<?php

namespace Tests;

use App\Models\Caja;
use App\Models\Inventario;
use App\Models\Producto;
use App\Models\User;
use App\Models\Visita;
use App\Services\CajaService;
use Illuminate\Support\Facades\DB;

/**
 * Base de las pruebas de integracion de Sauna Vida.
 *
 * Estas pruebas corren contra la base REAL (`saunavida`), no contra una copia: es la
 * decision tomada para que reflejen el comportamiento de produccion, donde el esquema
 * se armo a mano y no coincide con las migraciones. Por eso NO se usa RefreshDatabase,
 * que borraria 1607 clientes y 1392 visitas de verdad.
 *
 * A cambio, cada prueba tiene que recoger lo que ensucia:
 *
 *  1. Todo lo que se crea lleva el prefijo QA-TEST en el nombre o la descripcion.
 *  2. limpiarDatosDePrueba() los borra en tearDown, en orden inverso a las claves foraneas.
 *  3. Los ids creados se apuntan en $this->creados para poder borrar tambien lo que no
 *     lleva nombre (movimientos, consumos).
 *
 * Antes de correr la suite conviene tener el respaldo de docs/_backup/ a mano.
 */
abstract class SaunaVidaTestCase extends TestCase
{
    protected const PREFIJO = 'QA-TEST';

    protected User $admin;

    protected User $recepcionista;

    /** Ids creados por la prueba, para limpiarlos aunque no lleven nombre. */
    protected array $creados = [
        'movimientos_caja' => [],
        'cajas' => [],
        'productos' => [],
    ];

    /** Conteos previos, para verificar que la limpieza fue completa. */
    private array $conteoInicial = [];

    private int $nivelPrevioPrueba = 0;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::withTrashed()->updateOrCreate(
            ['username' => 'qa_admin'],
            ['name' => 'QA Administrador', 'password' => 'QaPrueba2026!', 'rol' => 'Administrador', 'deleted_at' => null]
        );

        $this->recepcionista = User::withTrashed()->updateOrCreate(
            ['username' => 'qa_recep'],
            ['name' => 'QA Recepcionista', 'password' => 'QaPrueba2026!', 'rol' => 'Recepcionista', 'deleted_at' => null]
        );

        $this->nivelPrevioPrueba = DB::transactionLevel();
        DB::beginTransaction();
        $this->conteoInicial = $this->conteos();
    }

    protected function tearDown(): void
    {
        try {
            $this->limpiarDatosDePrueba();
        } finally {
            while (DB::transactionLevel() > $this->nivelPrevioPrueba) DB::rollBack();
            parent::tearDown();
        }
    }

    /**
     * Escenario de caja cerrada en la MISMA base local, visible solo en esta
     * conexión. Los controladores usan transacciones anidadas (savepoints).
     * El rollback final restaura el turno previo incluso si falla una aserción.
     */
    protected function usarEscenarioSinCajaAbierta(): void
    {
        $tabla = DB::selectOne("SHOW TABLE STATUS WHERE Name = 'cajas'");
        if (strtolower($tabla->Engine ?? '') !== 'innodb') {
            throw new \RuntimeException('El escenario requiere InnoDB.');
        }
        $antes = DB::table('cajas')->where('estado', 'abierta')->orderBy('id')->pluck('estado', 'id')->all();
        DB::beginTransaction();
        $this->beforeApplicationDestroyed(function () use ($antes) {
            while (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            $despues = DB::table('cajas')->whereIn('id', array_keys($antes))->orderBy('id')->pluck('estado', 'id')->all();
            $this->assertSame($antes, $despues, 'El escenario debe devolver intacta la caja existente.');
        });
        DB::table('cajas')->whereIn('id', array_keys($antes))->update(['estado' => 'cerrada']);
    }

    // ── Ayudantes de peticion ────────────────────────────────────────────────

    /** Peticion autenticada como Administrador. */
    protected function comoAdmin()
    {
        return $this->withHeader('Accept', 'application/json')
            ->autorizarSesion($this->admin);
    }

    /** Peticion autenticada como Recepcionista. */
    protected function comoRecepcion()
    {
        return $this->withHeader('Accept', 'application/json')
            ->autorizarSesion($this->recepcionista);
    }

    // ── Ayudantes de datos ───────────────────────────────────────────────────

    protected function autorizarSesion(User $usuario)
    {
        $this->withCredentials()->withSession([]);
        $sesion = app('session')->driver();
        $id = $sesion->getId();
        $this->withCookie(config('session.cookie'), $id);
        $this->withHeader('X-CSRF-TOKEN', $sesion->token());
        DB::table('user_session_controls')->updateOrInsert(['user_id' => $usuario->id], [
            'session_reference_hash' => hash('sha256', $id), 'started_at' => now(),
            'expires_at' => now()->addHours(12), 'revoked_at' => null, 'revocation_reason' => null,
            'created_at' => now(), 'updated_at' => now(),
        ]);

        return $this->actingAs($usuario, 'web');
    }

    /**
     * Devuelve la caja abierta o abre una nueva.
     * Si abre una, la apunta para cerrarla al terminar.
     */
    protected function asegurarCajaAbierta(float $montoInicial = 100): Caja
    {
        $caja = Caja::where('estado', 'abierta')->latest()->first();

        if ($caja) {
            return $caja;
        }

        $respuesta = $this->comoAdmin()->postJson('/api/caja/abrir', ['monto_inicial' => $montoInicial]);
        $respuesta->assertOk();

        $caja = Caja::where('estado', 'abierta')->latest()->firstOrFail();
        $this->creados['cajas'][] = $caja->id;

        return $caja;
    }

    /**
     * Producto de prueba con stock y costo conocidos, creado desde cero para que la
     * prueba no dependa del catalogo real.
     */
    protected function crearProductoDePrueba(
        float $precio = 10.00,
        ?float $costo = 4.00,
        int $stock = 50,
        bool $requierePreparacion = false,
        ?string $categoria = null
    ): Producto {
        $producto = Producto::create([
            'nombre' => self::PREFIJO.' Producto '.uniqid(),
            'descripcion' => 'Creado por la suite de pruebas',
            'precio' => $precio,
            'costo_unitario' => $costo,
            'unidades_por_paquete' => 1,
            'categoria' => $categoria,
            'es_alquiler' => strcasecmp((string) $categoria, 'Alquiler') === 0,
            'requiere_preparacion' => $requierePreparacion,
        ]);

        Inventario::create([
            'producto_id' => $producto->id,
            'stock_actual' => $stock,
            'stock_minimo' => 5,
        ]);

        $this->creados['productos'][] = $producto->id;

        return $producto;
    }

    /** Crea una visita activa minima a traves de la API, para no inventar el flujo. */
    protected function crearVisitaDePrueba(array $extra = []): Visita
    {
        $this->asegurarCajaAbierta();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', array_merge([
            'nombre' => self::PREFIJO.' Cliente '.uniqid(),
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
        ], $extra));

        $respuesta->assertCreated();

        return Visita::findOrFail($respuesta->json('visita.id'));
    }

    /**
     * Conteo de billetes y monedas cuyo total se acerca al importe pedido.
     *
     * Desde que el cierre exige el desglose fisico, toda prueba que cierre caja tiene
     * que mandar uno. Reparte de mayor a menor, asi que el total es exacto siempre que
     * el importe sea multiplo de 10 centimos (la moneda mas chica en circulacion).
     *
     * @return array<int, int> centimos => cantidad
     */
    protected function conteoParaImporte(float $soles): array
    {
        $restante = (int) round(max(0, $soles) * 100);
        $conteo = [];

        foreach (CajaService::DENOMINACIONES_CENTIMOS as $denominacion) {
            $conteo[$denominacion] = intdiv($restante, $denominacion);
            $restante %= $denominacion;
        }

        return $conteo;
    }

    protected function stockDe(Producto $producto): int
    {
        return (int) Inventario::where('producto_id', $producto->id)->value('stock_actual');
    }

    protected function filasDeKardex(Producto $producto): int
    {
        return DB::table('movimientos_inventario')->where('producto_id', $producto->id)->count();
    }

    // ── Limpieza ─────────────────────────────────────────────────────────────

    private function conteos(): array
    {
        return [
            'movimientos_caja' => DB::table('movimientos_caja')->count(),
            'pagos' => DB::table('pagos')->count(),
            'visitas' => DB::table('visitas')->count(),
            'clientes' => DB::table('clientes')->count(),
        ];
    }

    /**
     * Borra en orden inverso a las claves foraneas. Un fallo aqui no debe tumbar la
     * prueba (ya paso o ya fallo), pero si dejar rastro en la salida.
     */
    protected function limpiarDatosDePrueba(): void
    {
        try {
            $visitaIds = DB::table('visitas')
                ->join('clientes', 'clientes.id', '=', 'visitas.cliente_id')
                ->where('clientes.nombre', 'like', self::PREFIJO.'%')
                ->pluck('visitas.id');

            if ($visitaIds->isNotEmpty()) {
                DB::table('condonaciones_visita')->whereIn('visita_id', $visitaIds)->delete();
                $pagoIds = DB::table('pagos')->whereIn('visita_id', $visitaIds)->pluck('id');

                DB::table('movimientos_caja')->whereIn('pago_id', $pagoIds)->delete();
                // Las correcciones apuntan al pago sin clave foranea (el origen puede ser
                // pago o venta), asi que hay que borrarlas a mano o quedan huerfanas.
                DB::table('correcciones_caja')
                    ->where('origen_tipo', 'pago')
                    ->whereIn('origen_id', $pagoIds)
                    ->delete();
                DB::table('pagos')->whereIn('visita_id', $visitaIds)->delete();
                DB::table('consumos_visitas')->whereIn('visita_id', $visitaIds)->delete();
                DB::table('alquileres')->whereIn('visita_id', $visitaIds)->delete();

                // Devolver a disponible las llaves que la prueba haya tomado.
                $llaveIds = DB::table('llave_visita')->whereIn('visita_id', $visitaIds)->pluck('llave_id');
                if ($llaveIds->isNotEmpty()) {
                    DB::table('llaves')->whereIn('id', $llaveIds)->update(['estado' => 'disponible']);
                }

                DB::table('llave_visita')->whereIn('visita_id', $visitaIds)->delete();
                DB::table('visitas')->whereIn('id', $visitaIds)->delete();
            }

            DB::table('movimientos_caja')->where('descripcion', 'like', '%'.self::PREFIJO.'%')->delete();
            DB::table('clientes')->where('nombre', 'like', self::PREFIJO.'%')->delete();

            foreach ($this->creados['movimientos_caja'] as $id) {
                DB::table('movimientos_caja')->where('id', $id)->delete();
            }

            // Las ventas que tocaron un producto de prueba se van enteras, con su
            // movimiento de caja. Hay que resolverlas ANTES de borrar los venta_detalles,
            // o se pierde el rastro de a que venta pertenecian.
            if ($this->creados['productos']) {
                $ventaIds = DB::table('venta_detalles')
                    ->whereIn('producto_id', $this->creados['productos'])
                    ->pluck('venta_id')
                    ->unique();

                if ($ventaIds->isNotEmpty()) {
                    DB::table('correcciones_caja')
                        ->where('origen_tipo', 'venta')
                        ->whereIn('origen_id', $ventaIds)
                        ->delete();
                    DB::table('movimientos_caja')->whereIn('venta_id', $ventaIds)->delete();
                    DB::table('venta_detalles')->whereIn('venta_id', $ventaIds)->delete();
                    DB::table('ventas')->whereIn('id', $ventaIds)->delete();
                }
            }

            foreach ($this->creados['productos'] as $id) {
                DB::table('movimientos_inventario')->where('producto_id', $id)->delete();
                DB::table('venta_detalles')->where('producto_id', $id)->delete();
                DB::table('compra_detalles')->where('producto_id', $id)->delete();
                DB::table('consumos_visitas')->where('producto_id', $id)->delete();
                DB::table('alquileres')->where('producto_id', $id)->delete();
                DB::table('historial_precios')->where('target_type', 'producto')->where('target_id', $id)->delete();
                DB::table('inventario')->where('producto_id', $id)->delete();
                DB::table('productos')->where('id', $id)->delete();
            }

            foreach ($this->creados['cajas'] as $id) {
                DB::table('movimientos_caja')->where('caja_id', $id)->delete();
                DB::table('cajas')->where('id', $id)->delete();
            }

            $this->creados = ['movimientos_caja' => [], 'cajas' => [], 'productos' => []];
        } catch (\Throwable $e) {
            fwrite(STDERR, "\n[limpieza] ".$e->getMessage()."\n");
        }
    }

    /**
     * Comprueba que la prueba no dejo filas de mas. Se llama a mano al final de las
     * pruebas que mas escriben.
     */
    protected function assertBaseLimpia(): void
    {
        $this->limpiarDatosDePrueba();

        $ahora = $this->conteos();

        foreach ($this->conteoInicial as $tabla => $antes) {
            $this->assertSame(
                $antes,
                $ahora[$tabla],
                "La prueba dejo filas de mas en `{$tabla}`: antes {$antes}, ahora {$ahora[$tabla]}."
            );
        }
    }
}
