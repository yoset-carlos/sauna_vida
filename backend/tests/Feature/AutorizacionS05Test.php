<?php

namespace Tests\Feature;

use App\Models\Alquiler;
use App\Models\Cliente;
use App\Models\ConsumoVisita;
use App\Models\HistorialPrecio;
use App\Models\Llave;
use App\Models\MovimientoCaja;
use App\Models\Pago;
use App\Models\Servicio;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\SaunaVidaTestCase;

class AutorizacionS05Test extends SaunaVidaTestCase
{
    private function crearTrabajador(array $codigosPermiso = []): User
    {
        $trabajador = User::create([
            'name' => self::PREFIJO.' Trabajador '.uniqid(),
            'username' => 'qa_s05_'.uniqid(),
            'rol' => 'Recepcionista',
            'password' => 'ClaveSeguraS05!2026',
        ]);

        if ($codigosPermiso !== []) {
            $ids = DB::table('permissions')
                ->whereIn('code', $codigosPermiso)
                ->pluck('id');
            $pivote = [];
            foreach ($ids as $id) {
                $pivote[$id] = [
                    'granted_by' => $this->admin->id,
                    'granted_at' => now(),
                ];
            }
            $trabajador->permisosAdicionales()->sync($pivote);
        }

        return $trabajador;
    }

    public function test_recepcion_base_opera_normalmente_y_apertura_cierre_registran_actores_separados(): void
    {
        $this->usarEscenarioSinCajaAbierta();
        DB::table('visitas')->where('estado', 'activo')->update(['estado' => 'completado']);

        $recepBase = $this->crearTrabajador();
        $abridor = $this->crearTrabajador(['caja.abrir']);
        $cerrador = $this->crearTrabajador(['caja.cerrar']);

        // Recepción base no puede abrir caja.
        $this->autorizarSesion($recepBase)
            ->postJson('/api/caja/abrir', ['monto_inicial' => 150])
            ->assertForbidden();

        // Trabajador con caja.abrir abre el turno.
        $apertura = $this->autorizarSesion($abridor)
            ->postJson('/api/caja/abrir', ['monto_inicial' => 150])
            ->assertOk();
        $cajaId = (int) $apertura->json('caja.id');

        // Recepción base consulta estado sin fuga de saldos teóricos/físicos y sin acceso a balance/resumen.
        $estadoBase = $this->autorizarSesion($recepBase)
            ->getJson('/api/caja/estado')
            ->assertOk()
            ->assertJsonPath('abierta', true);
        $this->assertArrayNotHasKey('monto_inicial', $estadoBase->json('caja'));
        $this->assertArrayNotHasKey('monto_final', $estadoBase->json('caja'));

        $this->autorizarSesion($recepBase)->getJson('/api/caja/balance')->assertForbidden();
        $this->autorizarSesion($recepBase)->getJson('/api/caja/resumen')->assertForbidden();

        // Recepción base registra ingreso normal, cobra y finaliza sin fricción.
        $ingreso = $this->autorizarSesion($recepBase)->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Cliente Base '.uniqid(),
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
        ])->assertCreated();

        $visitaId = (int) $ingreso->json('visita.id');
        $clienteId = (int) $ingreso->json('cliente.id');

        $this->autorizarSesion($recepBase)->postJson('/api/pagos', [
            'cliente_id' => $clienteId,
            'visita_id' => $visitaId,
            'monto_total' => 10,
            'medio_pago' => 'efectivo',
        ])->assertOk();

        $this->autorizarSesion($recepBase)
            ->postJson("/api/visitas/{$visitaId}/finalizar")
            ->assertOk();

        // Ni recepción base ni quien solo tiene caja.abrir pueden cerrar la caja.
        $conteo = $this->conteoParaImporte(160);
        $this->autorizarSesion($recepBase)->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 160,
            'desglose_efectivo' => $conteo,
        ])->assertForbidden();

        $this->autorizarSesion($abridor)->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 160,
            'desglose_efectivo' => $conteo,
        ])->assertForbidden();

        // Trabajador con caja.cerrar cierra el turno dejando trazabilidad de ambos actores.
        $this->autorizarSesion($cerrador)->postJson('/api/caja/cerrar', [
            'saldo_fisico' => 160,
            'desglose_efectivo' => $conteo,
        ])->assertOk();

        $this->assertDatabaseHas('cajas', [
            'id' => $cajaId,
            'estado' => 'cerrada',
            'user_id' => $abridor->id,
            'cerrado_por_user_id' => $cerrador->id,
        ]);
    }

    public function test_movimientos_manuales_separan_ingreso_egreso_exigen_motivo_y_anulan_sin_borrar(): void
    {
        $this->asegurarCajaAbierta();

        $soloEgreso = $this->crearTrabajador(['caja.egreso_manual']);
        $editor = $this->crearTrabajador(['caja.egreso_manual', 'caja.editar_movimiento']);
        $anulador = $this->crearTrabajador(['caja.anular_movimiento', 'caja.ver_resumen']);

        // Con caja.egreso_manual puede registrar egreso pero no ingreso.
        $this->autorizarSesion($soloEgreso)->postJson('/api/movimientos', [
            'monto' => 25,
            'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' ingreso no autorizado',
            'medio_pago' => 'efectivo',
        ])->assertForbidden();

        $creado = $this->autorizarSesion($soloEgreso)->postJson('/api/movimientos', [
            'monto' => 25,
            'tipo' => 'egreso',
            'descripcion' => self::PREFIJO.' compra jabón líquido',
            'medio_pago' => 'efectivo',
        ])->assertCreated();
        $movId = (int) $creado->json('id');
        $this->creados['movimientos_caja'][] = $movId;

        // Sin caja.editar_movimiento no puede editar.
        $this->autorizarSesion($soloEgreso)->putJson("/api/movimientos/{$movId}", [
            'monto' => 20,
            'tipo' => 'egreso',
            'descripcion' => self::PREFIJO.' compra jabón ajustada',
            'medio_pago' => 'efectivo',
            'motivo' => 'Error al digitar boleta',
        ])->assertForbidden();

        // Con caja.editar_movimiento exige motivo y no permite cambiar tipo a ingreso sin caja.ingreso_manual.
        $this->autorizarSesion($editor)->putJson("/api/movimientos/{$movId}", [
            'monto' => 20,
            'tipo' => 'egreso',
            'descripcion' => self::PREFIJO.' compra jabón ajustada',
            'medio_pago' => 'efectivo',
        ])->assertUnprocessable()->assertJsonValidationErrors('motivo');

        $this->autorizarSesion($editor)->putJson("/api/movimientos/{$movId}", [
            'monto' => 20,
            'tipo' => 'ingreso',
            'descripcion' => self::PREFIJO.' intento convertir a ingreso',
            'medio_pago' => 'efectivo',
            'motivo' => 'Cambio de tipo no permitido',
        ])->assertForbidden();

        $this->autorizarSesion($editor)->putJson("/api/movimientos/{$movId}", [
            'monto' => 20,
            'tipo' => 'egreso',
            'descripcion' => self::PREFIJO.' compra jabón ajustada',
            'medio_pago' => 'efectivo',
            'motivo' => 'Boleta real fue por veinte soles',
        ])->assertOk();

        $this->assertDatabaseHas('operational_audit_events', [
            'actor_user_id' => $editor->id,
            'resource_type' => 'movimiento_caja',
            'resource_id' => $movId,
            'event_type' => 'editar_manual',
        ]);

        // Anulación exige permiso y motivo, conserva la fila con monto 0 y prefijo [ANULADO].
        $this->autorizarSesion($editor)->deleteJson("/api/movimientos/{$movId}", [
            'motivo' => 'Intento sin permiso de anular',
        ])->assertForbidden();

        $this->autorizarSesion($anulador)->deleteJson("/api/movimientos/{$movId}", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('motivo');

        $this->autorizarSesion($anulador)->deleteJson("/api/movimientos/{$movId}", [
            'motivo' => 'Gasto duplicado en el turno',
        ])->assertOk();

        $mov = MovimientoCaja::findOrFail($movId);
        $this->assertEqualsWithDelta(0.0, (float) $mov->monto, 0.001);
        $this->assertStringStartsWith('[ANULADO]', (string) $mov->descripcion);

        $this->assertDatabaseHas('operational_audit_events', [
            'actor_user_id' => $anulador->id,
            'resource_type' => 'movimiento_caja',
            'resource_id' => $movId,
            'event_type' => 'anular_manual',
        ]);

        $resumen = $this->autorizarSesion($anulador)->getJson('/api/caja/resumen')->assertOk();
        $itemResumen = collect($resumen->json('movimientos_recientes'))->firstWhere('id', 'm_'.$movId);
        $this->assertNotNull($itemResumen);
        $this->assertFalse($itemResumen['editable']);
    }

    public function test_cambio_metodo_pago_exige_permiso_y_revierte_si_falta_movimiento(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $recepBase = $this->crearTrabajador();
        $autorizado = $this->crearTrabajador(['cobros.cambiar_metodo']);

        $respuestaPago = $this->comoAdmin()->postJson('/api/pagos', [
            'cliente_id' => $visita->cliente_id,
            'visita_id' => $visita->id,
            'monto_total' => 10,
            'medio_pago' => 'efectivo',
        ])->assertOk();
        $pagoId = (int) $respuestaPago->json('pago.id');

        $this->autorizarSesion($recepBase)->putJson('/api/movimientos/cambio-metodo-pago', [
            'origen_tipo' => 'pago',
            'origen_id' => $pagoId,
            'medio_pago' => 'yape',
            'motivo' => 'Cliente pagó con Yape',
        ])->assertForbidden();

        // Cambio válido actualiza documento y movimiento sin borrar filas.
        $this->autorizarSesion($autorizado)->putJson('/api/movimientos/cambio-metodo-pago', [
            'origen_tipo' => 'pago',
            'origen_id' => $pagoId,
            'medio_pago' => 'yape',
            'motivo' => 'Cliente pagó por QR Yape',
        ])->assertOk();

        $this->assertSame('yape', Pago::findOrFail($pagoId)->medio_pago);
        $this->assertDatabaseHas('movimientos_caja', [
            'pago_id' => $pagoId,
            'medio_pago' => 'yape',
            'monto' => 10,
        ]);

        // Si el cobro no tiene movimiento asociado, falla con 422 sin desalinear el documento.
        MovimientoCaja::where('pago_id', $pagoId)->delete();

        $this->autorizarSesion($autorizado)->putJson('/api/movimientos/cambio-metodo-pago', [
            'origen_tipo' => 'pago',
            'origen_id' => $pagoId,
            'medio_pago' => 'efectivo',
            'motivo' => 'Intento sobre pago huérfano',
        ])->assertUnprocessable();

        $this->assertSame('yape', Pago::findOrFail($pagoId)->medio_pago);
    }

    public function test_cortesias_condonaciones_edicion_indirecta_dni_y_precios_manipulados(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 18.00, costo: 6.00, stock: 25);

        $recepBase = $this->crearTrabajador();
        $conCortesia = $this->crearTrabajador(['visitas.autorizar_cortesia']);
        $conCondonacion = $this->crearTrabajador(['visitas.condonar_saldo']);

        // 1. Cortesía en ingreso: bloqueada para recepción base, exige motivo y registra condonación sin pago ficticio.
        $this->autorizarSesion($recepBase)->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Invitado Bloqueado',
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
            'is_invitado' => true,
            'motivo_cortesia' => 'Invitación gerencia',
        ])->assertForbidden();

        $this->autorizarSesion($conCortesia)->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Invitado Sin Motivo',
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
            'is_invitado' => true,
        ])->assertUnprocessable();

        $cortesia = $this->autorizarSesion($conCortesia)->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Invitado Autorizado '.uniqid(),
            'cantidad_adultos' => 2,
            'cantidad_ninos' => 0,
            'is_invitado' => true,
            'motivo_cortesia' => 'Cortesía convenio institucional',
        ])->assertCreated();

        $visitaCortesiaId = (int) $cortesia->json('visita.id');
        $this->assertSame(0, Pago::where('visita_id', $visitaCortesiaId)->count());
        $this->assertDatabaseHas('condonaciones_visita', [
            'visita_id' => $visitaCortesiaId,
            'usuario_id' => $conCortesia->id,
            'tipo' => 'cortesia',
        ]);

        // 2. Edición indirecta por DNI: permite reingreso con mismo nombre, bloquea cambio de nombre o cliente inactivo.
        $dni = '77'.substr((string) random_int(100000, 999999), 0, 6);
        $nombreOriginal = self::PREFIJO.' Dni Protegido '.uniqid();

        $primera = $this->autorizarSesion($recepBase)->postJson('/api/ingresos', [
            'dni' => $dni,
            'nombre' => $nombreOriginal,
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
            'monto_pago' => 10,
            'medio_pago' => 'efectivo',
            'consumos' => [
                ['id' => $producto->id, 'tipo' => 'producto', 'cantidad' => 1, 'precio' => 0.01],
            ],
        ])->assertCreated();

        // El precio manipulado (0.01) se ignora y se cobra el precio real de catálogo (18.00).
        $visitaDniId = (int) $primera->json('visita.id');
        $clienteDniId = (int) $primera->json('cliente.id');
        $consumoProd = ConsumoVisita::where('visita_id', $visitaDniId)->where('producto_id', $producto->id)->firstOrFail();
        $this->assertEqualsWithDelta(18.00, (float) $consumoProd->precio_unitario, 0.01);

        // Condonación al finalizar: bloqueada sin permiso, bloqueada sin motivo y bloqueada con alquiler activo.
        $prenda = $this->crearProductoDePrueba(precio: 5.00, costo: 2.00, stock: 10, categoria: 'Alquiler');
        $alquilerResp = $this->autorizarSesion($recepBase)->postJson('/api/alquileres', [
            'visita_id' => $visitaDniId,
            'producto_id' => $prenda->id,
            'cantidad' => 1,
        ])->assertCreated();
        $alquilerId = (int) ($alquilerResp->json('alquiler.id') ?? Alquiler::where('visita_id', $visitaDniId)->value('id'));

        $this->autorizarSesion($recepBase)->postJson("/api/visitas/{$visitaDniId}/finalizar", [
            'forzar' => true,
            'motivo' => 'Intento sin permiso',
        ])->assertForbidden();

        $this->autorizarSesion($conCondonacion)->postJson("/api/visitas/{$visitaDniId}/finalizar", [
            'forzar' => true,
        ])->assertUnprocessable();

        // Con alquiler pendiente de devolver no se puede forzar cierre.
        $this->autorizarSesion($conCondonacion)->postJson("/api/visitas/{$visitaDniId}/finalizar", [
            'forzar' => true,
            'motivo' => 'Condonación con prenda pendiente',
        ])->assertUnprocessable();

        $this->autorizarSesion($recepBase)->postJson("/api/alquileres/{$alquilerId}/retornar")->assertOk();

        $this->autorizarSesion($conCondonacion)->postJson("/api/visitas/{$visitaDniId}/finalizar", [
            'forzar' => true,
            'motivo' => 'Saldo condonado por incidencia en ducha',
        ])->assertOk();

        $this->assertDatabaseHas('condonaciones_visita', [
            'visita_id' => $visitaDniId,
            'usuario_id' => $conCondonacion->id,
            'tipo' => 'condonacion',
        ]);

        // Reingreso con mismo DNI cambiando nombre -> 403 sin clientes.editar; mismo nombre -> 201.
        $this->autorizarSesion($recepBase)->postJson('/api/ingresos', [
            'dni' => $dni,
            'nombre' => self::PREFIJO.' Nombre Alterado',
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
        ])->assertForbidden();

        $segunda = $this->autorizarSesion($recepBase)->postJson('/api/ingresos', [
            'dni' => $dni,
            'nombre' => $nombreOriginal,
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
            'monto_pago' => 10,
            'medio_pago' => 'efectivo',
        ])->assertCreated();
        $this->autorizarSesion($recepBase)->postJson("/api/visitas/{$segunda->json('visita.id')}/finalizar")->assertOk();

        // Si el cliente es desactivado, recepción no puede reactivarlo indirectamente por DNI.
        $this->comoAdmin()->deleteJson("/api/clientes/{$clienteDniId}")->assertOk();
        $this->assertSame('inactivo', Cliente::findOrFail($clienteDniId)->estado);

        $this->autorizarSesion($recepBase)->postJson('/api/ingresos', [
            'dni' => $dni,
            'nombre' => $nombreOriginal,
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
        ])->assertForbidden();
    }

    public function test_cancelacion_visita_controla_reposicion_fisica_y_clientes_conservan_historial(): void
    {
        $producto = $this->crearProductoDePrueba(precio: 12.00, costo: 5.00, stock: 30);
        $canceladorSimple = $this->crearTrabajador(['visitas.cancelar']);
        $canceladorCompleto = $this->crearTrabajador(['visitas.cancelar', 'consumos.anular_entregado']);

        // Visita 1: producto entregado, cancelada SIN reposición física -> el stock no se infla.
        $visitaSinRepo = $this->crearVisitaDePrueba();
        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visitaSinRepo->id,
            'producto_id' => $producto->id,
            'cantidad' => 2,
        ])->assertCreated();
        $this->assertSame(28, $this->stockDe($producto));

        // Sin consumos.anular_entregado no puede cancelar visita con productos ya entregados.
        $this->autorizarSesion($canceladorSimple)->deleteJson("/api/visitas/{$visitaSinRepo->id}", [
            'motivo' => 'Error de registro con bebida servida',
            'reposicion_fisica' => false,
        ])->assertForbidden();

        $this->autorizarSesion($canceladorCompleto)->deleteJson("/api/visitas/{$visitaSinRepo->id}", [
            'motivo' => 'Bebida ya abierta, no vuelve a vitrina',
            'reposicion_fisica' => false,
        ])->assertOk();

        $this->assertSame(28, $this->stockDe($producto));
        $this->assertSame('cancelado', $visitaSinRepo->fresh()->estado);

        // Visita 2: producto entregado, cancelada CON reposición física -> stock vuelve por kardex.
        $visitaConRepo = $this->crearVisitaDePrueba();
        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visitaConRepo->id,
            'producto_id' => $producto->id,
            'cantidad' => 3,
        ])->assertCreated();
        $this->assertSame(25, $this->stockDe($producto));

        $this->autorizarSesion($canceladorCompleto)->deleteJson("/api/visitas/{$visitaConRepo->id}", [
            'motivo' => 'Botellas cerradas devueltas a refrigeradora',
            'reposicion_fisica' => true,
        ])->assertOk();

        $this->assertSame(28, $this->stockDe($producto));
        $this->assertNotNull(ConsumoVisita::withoutGlobalScopes()->where('visita_id', $visitaConRepo->id)->where('producto_id', $producto->id)->value('anulado_at'));

        // Desactivar/reactivar cliente: recepción recibe 403; administrador conserva historial.
        $recepBase = $this->crearTrabajador();
        $this->autorizarSesion($recepBase)->deleteJson("/api/clientes/{$visitaConRepo->cliente_id}")->assertForbidden();
        $this->comoAdmin()->deleteJson("/api/clientes/{$visitaConRepo->cliente_id}")->assertOk();
        $this->assertDatabaseHas('clientes', ['id' => $visitaConRepo->cliente_id, 'estado' => 'inactivo']);
        $this->assertDatabaseHas('visitas', ['id' => $visitaConRepo->id]);

        $this->autorizarSesion($recepBase)->postJson("/api/clientes/{$visitaConRepo->cliente_id}/reactivar")->assertForbidden();
        $this->comoAdmin()->postJson("/api/clientes/{$visitaConRepo->cliente_id}/reactivar")->assertOk();
        $this->assertDatabaseHas('clientes', ['id' => $visitaConRepo->cliente_id, 'estado' => 'activo']);
    }

    public function test_catalogo_llaves_costos_y_reportes_restringidos_cumplen_matriz_s05(): void
    {
        $this->asegurarCajaAbierta();
        $producto = $this->crearProductoDePrueba(precio: 15.00, costo: 6.50, stock: 20);
        $servicio = Servicio::create([
            'nombre' => self::PREFIJO.' Masaje '.uniqid(),
            'descripcion' => 'Servicio de prueba S05',
            'precio' => 35.00,
            'control_tiempo' => true,
            'duracion_minutos' => 30,
            'activo' => true,
        ]);

        $editorMeta = $this->crearTrabajador(['productos.editar']);
        $editorPrecioServicio = $this->crearTrabajador(['servicios.modificar_precio']);
        $ajustadorStock = $this->crearTrabajador(['inventario.ajustar_stock']);
        $reponedorLlave = $this->crearTrabajador(['llaves.reponer']);
        $lectorReportes = $this->crearTrabajador([
            'inventario.ver_kardex',
            'reportes.ver_historicos',
            'reportes.ver_ingresos',
            'reportes.ver_ventas',
        ]);

        // 1. Separación productos.editar vs productos.modificar_precio.
        $this->autorizarSesion($editorMeta)->putJson("/api/inventario/{$producto->id}", [
            'tipo' => 'venta',
            'nombre' => $producto->nombre.' Editado',
            'precio' => 15.00,
        ])->assertOk();

        $this->autorizarSesion($editorMeta)->putJson("/api/inventario/{$producto->id}", [
            'tipo' => 'venta',
            'nombre' => $producto->nombre.' Editado',
            'precio' => 19.00,
        ])->assertForbidden();

        // 2. ServicioController atribuye HistorialPrecio al actor real y separa precio vs metadatos.
        $this->autorizarSesion($editorPrecioServicio)->putJson("/api/servicios/{$servicio->id}", [
            'precio' => 40.00,
        ])->assertOk();

        $this->assertDatabaseHas('historial_precios', [
            'target_type' => 'servicio',
            'target_id' => $servicio->id,
            'precio_nuevo' => 40.00,
            'user_id' => $editorPrecioServicio->id,
        ]);

        $this->autorizarSesion($editorPrecioServicio)->putJson("/api/servicios/{$servicio->id}", [
            'nombre' => self::PREFIJO.' Intento Renombrar',
            'precio' => 40.00,
        ])->assertForbidden();

        // 3. Separación inventario.ajustar_stock vs inventario.registrar_merma.
        $this->autorizarSesion($ajustadorStock)->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 2,
            'tipo' => 'increment',
            'motivo' => 'Conteo físico sobrante',
            'es_merma' => false,
        ])->assertOk();

        $this->autorizarSesion($ajustadorStock)->postJson("/api/inventario/{$producto->id}/stock", [
            'cantidad' => 1,
            'tipo' => 'decrement',
            'motivo' => 'Envase roto en barra',
            'es_merma' => true,
        ])->assertForbidden();

        // 4. Llaves: tope de lote 200, separación reponer vs mantenimiento y bloqueo de borrado con historial.
        $this->comoAdmin()->postJson('/api/llaves', [
            'prefijo' => 'Z',
            'inicio' => 1,
            'fin' => 205,
        ])->assertUnprocessable();

        $llave = Llave::create(['numero' => random_int(900000, 999999), 'estado' => 'perdido']);
        $this->autorizarSesion($reponedorLlave)->putJson("/api/llaves/{$llave->id}", [
            'estado' => 'mantenimiento',
        ])->assertForbidden();

        $this->autorizarSesion($reponedorLlave)->putJson("/api/llaves/{$llave->id}", [
            'estado' => 'disponible',
        ])->assertOk();

        $visitaConLlave = $this->crearVisitaDePrueba(['llaves_ids' => [$llave->id]]);
        $this->comoAdmin()->deleteJson("/api/llaves/{$llave->id}")->assertUnprocessable();

        // Registrar un consumo del producto para que aparezca en visitas activas, kardex y reportes.
        $this->comoAdmin()->postJson('/api/consumos', [
            'visita_id' => $visitaConLlave->id,
            'producto_id' => $producto->id,
            'cantidad' => 1,
        ])->assertCreated();

        // 5. Ocultamiento estricto de costos/márgenes en endpoints para no administradores.
        $catalogoJson = json_encode($this->autorizarSesion($lectorReportes)->getJson('/api/inventario')->assertOk()->json());
        $this->assertStringNotContainsString('costo_unitario', (string) $catalogoJson);

        $statsInv = $this->autorizarSesion($lectorReportes)->getJson('/api/inventario/stats')->assertOk()->json();
        $this->assertArrayNotHasKey('valor_inventario', $statsInv);
        $this->assertArrayNotHasKey('ganancia_potencial', $statsInv);
        $this->assertArrayNotHasKey('costo_mermas', $statsInv);

        $kardexJson = json_encode($this->autorizarSesion($lectorReportes)->getJson("/api/inventario/kardex/{$producto->id}")->assertOk()->json());
        $this->assertStringNotContainsString('costo_unitario', (string) $kardexJson);

        $activasJson = json_encode($this->autorizarSesion($lectorReportes)->getJson('/api/visitas/activas')->assertOk()->json());
        $this->assertStringNotContainsString('costo_unitario', (string) $activasJson);

        $hoy = now()->toDateString();
        $repInvJson = json_encode($this->autorizarSesion($lectorReportes)->getJson("/api/reporte/inventario?desde={$hoy}&hasta={$hoy}")->assertOk()->json());
        $this->assertStringNotContainsString('ganancia', (string) $repInvJson);
        $this->assertStringNotContainsString('costo_perdido', (string) $repInvJson);

        // 6. Totales restringidos en /api/reporte/rango devuelven null (nunca 0 engañoso).
        $soloIngresosHist = $this->crearTrabajador(['reportes.ver_historicos', 'reportes.ver_ingresos']);
        $repRango = $this->autorizarSesion($soloIngresosHist)
            ->getJson("/api/reporte/rango?desde={$hoy}&hasta={$hoy}")
            ->assertOk();

        $this->assertNotNull($repRango->json('ventas_total'));
        $this->assertNull($repRango->json('egresos_total'));
        $this->assertNull($repRango->json('balance_actual'));
        $this->assertNull($repRango->json('totales.ventas_barra_total'));

        // Limpieza explícita de recursos auxiliares creados fuera de los helpers base.
        HistorialPrecio::where('target_type', 'servicio')->where('target_id', $servicio->id)->delete();
        $servicio->delete();
    }
}
