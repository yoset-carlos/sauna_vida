<?php

namespace Tests\Feature;

use App\Models\Caja;
use App\Models\Visita;
use App\Services\CajaService;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

/**
 * Caja: saldo, desglose, mixto y arqueo.
 *
 * La regla que sostiene todo esto es R1.1: el saldo sale UNICAMENTE de movimientos_caja.
 * Nunca se vuelve a sumar desde `pagos` o `ventas`, porque cada pago y cada venta ya
 * escribieron su movimiento. Ese doble conteo ya ocurrio una vez en este proyecto.
 */
class CajaTest extends SaunaVidaTestCase
{
    public function test_estado_de_caja_informa_si_hay_una_abierta(): void
    {
        $this->asegurarCajaAbierta();

        $this->comoAdmin()->getJson('/api/caja/estado')
            ->assertOk()
            ->assertJsonPath('abierta', true)
            ->assertJsonStructure(['abierta', 'caja' => ['id', 'monto_inicial', 'estado']]);
    }

    /**
     * M-16: el negocio trabaja con UN solo turno abierto a la vez.
     *
     * Sin esta guarda se podian tener dos cajas 'abierta' y getCajaActiva() se quedaba
     * con la mas reciente: los cobros del turno anterior caian en el nuevo y su arqueo
     * quedaba incompleto sin ningun aviso.
     */
    public function test_no_se_puede_abrir_una_segunda_caja(): void
    {
        $caja = $this->asegurarCajaAbierta();

        $this->comoAdmin()->postJson('/api/caja/abrir', ['monto_inicial' => 300])
            ->assertStatus(422)
            ->assertJsonPath('caja.id', $caja->id);

        $this->assertSame(
            1,
            Caja::where('estado', 'abierta')->count(),
            'Solo puede haber una caja abierta.'
        );
    }

    /** El saldo esperado incluye la apertura: es dinero fisico en el cajon. */
    public function test_la_apertura_entra_en_el_saldo_esperado(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $servicio = app(CajaService::class);

        $saldoAntes = (float) $servicio->calcularBalance($caja);

        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 40, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' ingreso efectivo', 'medio_pago' => 'efectivo',
        ])->assertSuccessful()->json('id');
        $this->creados['movimientos_caja'][] = $id;

        $this->assertEqualsWithDelta(
            $saldoAntes + 40,
            (float) $servicio->calcularBalance($caja->fresh()),
            0.01
        );
    }

    /** R1.3: Yape no toca el efectivo fisico. */
    public function test_un_ingreso_por_yape_no_mueve_el_efectivo(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $servicio = app(CajaService::class);

        $saldoAntes = (float) $servicio->calcularBalance($caja);

        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 90, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' ingreso yape', 'medio_pago' => 'yape',
        ])->assertSuccessful()->json('id');
        $this->creados['movimientos_caja'][] = $id;

        $this->assertEqualsWithDelta(
            $saldoAntes,
            (float) $servicio->calcularBalance($caja->fresh()),
            0.01,
            'Un cobro por Yape no puede sumar al efectivo del cajon.'
        );
    }

    /** R1.3: del mixto solo entra al efectivo la parte en efectivo. */
    public function test_del_mixto_solo_entra_al_efectivo_su_parte_en_efectivo(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $servicio = app(CajaService::class);

        $saldoAntes = (float) $servicio->calcularBalance($caja);

        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 100, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' ingreso mixto',
            'medio_pago' => 'mixto', 'monto_efectivo' => 60, 'monto_yape' => 40,
        ])->assertSuccessful()->json('id');
        $this->creados['movimientos_caja'][] = $id;

        $this->assertEqualsWithDelta(
            $saldoAntes + 60,
            (float) $servicio->calcularBalance($caja->fresh()),
            0.01
        );
    }

    public function test_un_mixto_cuya_suma_no_cuadra_se_rechaza(): void
    {
        $this->asegurarCajaAbierta();

        $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 100, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' mixto descuadrado',
            'medio_pago' => 'mixto', 'monto_efectivo' => 60, 'monto_yape' => 30,
        ])->assertStatus(422);
    }

    public function test_un_egreso_resta_del_efectivo(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $servicio = app(CajaService::class);

        $saldoAntes = (float) $servicio->calcularBalance($caja);

        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 25, 'tipo' => 'egreso',
            'descripcion' => self::PREFIJO.' compra de hielo', 'medio_pago' => 'efectivo',
        ])->assertSuccessful()->json('id');
        $this->creados['movimientos_caja'][] = $id;

        $this->assertEqualsWithDelta(
            $saldoAntes - 25,
            (float) $servicio->calcularBalance($caja->fresh()),
            0.01
        );
    }

    // ── El feed del resumen ──────────────────────────────────────────────────

    public function test_el_resumen_devuelve_la_estructura_completa(): void
    {
        $this->asegurarCajaAbierta();

        $this->comoAdmin()->getJson('/api/caja/resumen')
            ->assertOk()
            ->assertJsonStructure([
                'monto_inicial', 'ingresos_ventas', 'num_ventas', 'egresos', 'saldo_esperado',
                'movimientos_recientes', 'yape_detalle',
                'desglose' => ['efectivo', 'digital', 'egresos_efectivo', 'efectivo_neto'],
            ]);
    }

    /**
     * C-05: el movimiento del pago inicial se creaba SIN pago_id, asi que entraba en el
     * tramo de "manuales" del feed a la vez que su Pago entraba en el de "pagos".
     * El mismo dinero se listaba dos veces, y la copia manual llegaba editable.
     */
    public function test_el_pago_inicial_aparece_una_sola_vez_en_el_feed(): void
    {
        $this->asegurarCajaAbierta();

        $nombre = self::PREFIJO.' PagoInicial '.uniqid();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => $nombre,
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
            'monto_pago' => 10,
            'medio_pago' => 'Efectivo',
        ])->assertCreated();

        $visitaId = $respuesta->json('visita.id');

        $movimientos = $this->comoAdmin()->getJson('/api/caja/resumen')
            ->assertOk()->json('movimientos_recientes');

        $apariciones = collect($movimientos)->filter(
            fn ($m) => str_contains($m['descripcion'] ?? '', $nombre)
                    || str_contains($m['cliente_nombre'] ?? '', $nombre)
        );

        $this->assertCount(
            1,
            $apariciones,
            'El pago inicial debe listarse una sola vez. Si sale dos, al movimiento le falta pago_id.'
        );
    }

    /** R1.2: todo movimiento nacido de un pago lleva su pago_id. */
    public function test_el_movimiento_del_pago_inicial_lleva_su_pago_id(): void
    {
        $this->asegurarCajaAbierta();

        $respuesta = $this->comoAdmin()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Enlace '.uniqid(),
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
            'monto_pago' => 15, 'medio_pago' => 'Efectivo',
        ])->assertCreated();

        $visitaId = $respuesta->json('visita.id');
        $pagoId = DB::table('pagos')->where('visita_id', $visitaId)->value('id');

        $this->assertNotNull($pagoId, 'El ingreso con monto_pago debe crear un Pago.');

        $this->assertDatabaseHas('movimientos_caja', ['pago_id' => $pagoId]);

        $huerfano = DB::table('movimientos_caja')
            ->where('descripcion', 'like', "%Visita #{$visitaId}%")
            ->whereNull('pago_id')
            ->exists();

        $this->assertFalse($huerfano, 'No debe quedar un movimiento de pago sin pago_id.');
    }

    /** Un movimiento de pago no es editable desde la interfaz: lo marca el feed. */
    public function test_los_movimientos_de_pago_no_llegan_como_editables(): void
    {
        $visita = $this->crearVisitaDePrueba();

        $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id, 'visita_id' => $visita->id,
            'monto_total' => 30, 'medio_pago' => 'efectivo',
        ])->assertOk();

        $movimientos = $this->comoAdmin()->getJson('/api/caja/resumen')->assertOk()
            ->json('movimientos_recientes');

        foreach ($movimientos as $m) {
            if (($m['origen_tipo'] ?? '') === 'pago') {
                $this->assertFalse($m['editable'], 'Un pago no puede llegar como editable.');
            }
        }
    }

    // ── Historial ────────────────────────────────────────────────────────────

    /**
     * CajaController::historial replica a mano las condiciones de CajaService con
     * agregados SQL, porque llamar a obtenerResumen() en bucle disparaba ~2700 consultas.
     * Esta prueba fija que las dos formas den el mismo numero.
     */
    public function test_el_historial_coincide_con_el_calculo_del_servicio(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $servicio = app(CajaService::class);

        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 55, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' para historial', 'medio_pago' => 'efectivo',
        ])->assertSuccessful()->json('id');
        $this->creados['movimientos_caja'][] = $id;

        $historial = $this->comoAdmin()->getJson('/api/caja/historial')->assertOk()->json();

        $fila = collect($historial)->firstWhere('id', $caja->id);
        $this->assertNotNull($fila, 'La caja abierta debe aparecer en el historial.');

        $this->assertEqualsWithDelta(
            (float) $servicio->calcularBalance($caja->fresh()),
            (float) $fila['saldo_final'],
            0.01,
            'saldo_final del historial debe coincidir con calcularBalance().'
        );
    }

    /** El historial no debe volver a caer en el bucle de consultas que ya se quito. */
    public function test_el_historial_responde_con_pocas_consultas(): void
    {
        $this->asegurarCajaAbierta();

        DB::enableQueryLog();
        $this->comoAdmin()->getJson('/api/caja/historial')->assertOk();
        $consultas = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThan(
            30,
            $consultas,
            "El historial hizo {$consultas} consultas. Antes llamaba a obtenerResumen() en bucle."
        );
    }

    // ── Cierre ───────────────────────────────────────────────────────────────

    /** R1.5: el arqueo guarda lo teorico, lo contado y la diferencia entre ambos. */
    public function test_el_cierre_guarda_teorico_contado_y_diferencia(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        // Caja propia para no cerrar la del turno real.
        $existente = Caja::where('estado', 'abierta')->latest()->first();
        if ($existente) {
            $this->markTestSkipped('Hay una caja abierta real; no se cierra desde las pruebas.');
        }

        // El cierre exige la sala vacia; con cuentas abiertas reales devolveria 422.
        if (Visita::where('estado', 'activo')->exists()) {
            $this->markTestSkipped('Hay cuentas abiertas en sala; el cierre esta bloqueado.');
        }

        $caja = $this->asegurarCajaAbierta(200);
        $servicio = app(CajaService::class);

        $id = $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 50, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' antes del cierre', 'medio_pago' => 'efectivo',
        ])->assertSuccessful()->json('id');
        $this->creados['movimientos_caja'][] = $id;

        $teorico = (float) $servicio->calcularBalance($caja->fresh());
        $conteo = $this->conteoParaImporte($teorico - 10);   // faltan diez soles
        $contado = CajaService::totalDelConteo($conteo);

        $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => $contado,
            'observaciones' => self::PREFIJO.' faltan 10',
            'desglose_efectivo' => $conteo,
        ])->assertOk();

        $cerrada = $caja->fresh();

        $this->assertSame('cerrada', $cerrada->estado);
        $this->assertEqualsWithDelta($teorico, (float) $cerrada->monto_final, 0.01);
        $this->assertEqualsWithDelta($contado, (float) $cerrada->saldo_fisico, 0.01);
        $this->assertEqualsWithDelta($contado - $teorico, (float) $cerrada->diferencia, 0.01);
        $this->assertEqualsWithDelta(-10, (float) $cerrada->diferencia, 0.1);
        $this->assertNotNull($cerrada->fecha_cierre);
    }

    /** El desglose del conteo se guarda entero y su total cuadra con lo contado. */
    public function test_el_cierre_guarda_el_desglose_de_denominaciones(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta real; no se cierra desde las pruebas.');
        }

        if (Visita::where('estado', 'activo')->exists()) {
            $this->markTestSkipped('Hay cuentas abiertas en sala; el cierre esta bloqueado.');
        }

        $caja = $this->asegurarCajaAbierta(200);

        // Un billete de 100, dos de 50, tres monedas de 1 y cuatro de 0.50 = 205.00
        $conteo = [10000 => 1, 5000 => 2, 100 => 3, 50 => 4];

        $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 205,
            'observaciones' => self::PREFIJO.' con desglose',
            'desglose_efectivo' => $conteo,
        ])->assertOk();

        $desglose = $caja->fresh()->desglose_efectivo;

        $this->assertIsArray($desglose, 'El desglose debe volver casteado a array.');
        $this->assertEqualsWithDelta(205.0, (float) $desglose['total'], 0.001);
        $this->assertSame('PEN', $desglose['moneda']);
        $this->assertSame(1, $desglose['conteo'][10000]);
        $this->assertSame(4, $desglose['conteo'][50]);
        // Las denominaciones no enviadas quedan en cero, no ausentes.
        $this->assertSame(0, $desglose['conteo'][20000]);
        $this->assertEqualsWithDelta(205, (float) $caja->fresh()->saldo_fisico, 0.01);
    }

    /** El total del desglose manda: el saldo que teclee el cliente es solo un eco. */
    public function test_el_total_del_desglose_manda_sobre_el_saldo_enviado(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta real; no se cierra desde las pruebas.');
        }

        if (Visita::where('estado', 'activo')->exists()) {
            $this->markTestSkipped('Hay cuentas abiertas en sala; el cierre esta bloqueado.');
        }

        $caja = $this->asegurarCajaAbierta(100);
        $teorico = (float) app(CajaService::class)->calcularBalance($caja->fresh());

        $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 999,                      // mentira del cliente
            'desglose_efectivo' => [5000 => 1, 1000 => 2],   // 70.00 de verdad
        ])->assertOk();

        $cerrada = $caja->fresh();

        $this->assertEqualsWithDelta(70, (float) $cerrada->saldo_fisico, 0.01);
        $this->assertEqualsWithDelta(70 - $teorico, (float) $cerrada->diferencia, 0.01);
    }

    /**
     * Las tres pruebas siguientes no necesitan caja: la validacion del request corre
     * antes de buscar la caja activa, asi que no tocan ningun turno.
     */
    public function test_no_se_puede_cerrar_sin_desglose(): void
    {
        $this->comoAdmin()->postJson('/api/caja/cerrar', ['saldo_fisico' => 100])
            ->assertStatus(422)
            ->assertJsonValidationErrors('desglose_efectivo');
    }

    public function test_se_rechaza_una_denominacion_inexistente(): void
    {
        $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 30,
            'desglose_efectivo' => [3000 => 1],   // no existe un billete de S/ 30
        ])->assertStatus(422);
    }

    public function test_se_rechazan_cantidades_negativas_en_el_conteo(): void
    {
        $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 0,
            'desglose_efectivo' => [10000 => -1],
        ])->assertStatus(422)->assertJsonValidationErrors('desglose_efectivo.10000');
    }

    /** El total sale de aritmetica entera: 3x0.50 + 1x0.20 + 1x0.10 son 1.80 exactos. */
    public function test_el_total_del_conteo_usa_aritmetica_entera(): void
    {
        $this->assertSame(1.8, CajaService::totalDelConteo([50 => 3, 20 => 1, 10 => 1]));
        $this->assertSame(0.0, CajaService::totalDelConteo([]));
        $this->assertSame(476.1, CajaService::totalDelConteo([20000 => 1, 10000 => 2, 5000 => 1, 100 => 26, 10 => 1]));
    }

    /**
     * El turno no se cierra con gente en sala.
     *
     * Una visita activa sigue admitiendo consumos y su cobro caeria en la caja del
     * turno siguiente, descuadrando los dos arqueos. Se comprueba con el turno real
     * si lo hay: la prueba no cierra nada, solo espera el rechazo.
     */
    public function test_no_se_puede_cerrar_con_cuentas_abiertas(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $visita = $this->crearVisitaDePrueba();

        $respuesta = $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 100,
            'observaciones' => self::PREFIJO.' intento con sala ocupada',
            // Con desglose valido, para que el 422 sea el de la sala ocupada y no el
            // de la validacion del conteo.
            'desglose_efectivo' => $this->conteoParaImporte(100),
        ]);

        $respuesta->assertStatus(422);
        $this->assertContains(
            $visita->id,
            array_column($respuesta->json('visitas_activas'), 'id'),
            'El 422 debe listar la visita que bloquea el cierre.'
        );
        $this->assertSame('abierta', $caja->fresh()->estado, 'La caja debe seguir abierta tras el rechazo.');
    }

    public function test_no_se_puede_cerrar_sin_caja_abierta(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta.');
        }

        $this->comoAdmin()->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 100,
            'desglose_efectivo' => $this->conteoParaImporte(100),
        ])->assertStatus(400);
    }

    // ── Precondicion de caja abierta ─────────────────────────────────────────

    public function test_sin_caja_abierta_no_se_registran_movimientos(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        if (Caja::where('estado', 'abierta')->exists()) {
            $this->markTestSkipped('Hay una caja abierta.');
        }

        $this->comoAdmin()->postJson('/api/movimientos', [
            'monto' => 10, 'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' sin caja', 'medio_pago' => 'efectivo',
        ])->assertStatus(400);
    }
}
