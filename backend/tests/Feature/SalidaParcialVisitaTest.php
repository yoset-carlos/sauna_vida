<?php

namespace Tests\Feature;

use App\Models\Llave;
use App\Models\Visita;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\SaunaVidaTestCase;

class SalidaParcialVisitaTest extends SaunaVidaTestCase
{
    public function test_actualiza_el_aforo_y_libera_solo_la_llave_recibida_sin_tocar_la_cuenta(): void
    {
        $devuelta = $this->crearLlave();
        $queda = $this->crearLlave();
        $visita = $this->ingresarGrupo([$devuelta->id, $queda->id]);
        $caja = $this->asegurarCajaAbierta();
        $movimientos = $caja->movimientos()->count();
        $ruta = "/api/visitas/{$visita->id}/salidas-parciales";
        $datos = $this->datosSalida(1, 1, [$devuelta->id]);

        $this->comoRecepcion()->postJson($ruta, $datos)->assertCreated()
            ->assertJsonPath('visita.personas_presentes', 3)
            ->assertJsonPath('visita.adultos_presentes', 3)
            ->assertJsonPath('visita.ninos_presentes', 0)
            ->assertJsonPath('visita.total_personas', 5)
            ->assertJsonPath('visita.cliente_id', $visita->cliente_id)
            ->assertJsonCount(1, 'visita.llaves')
            ->assertJsonPath('visita.llaves.0.id', $queda->id);
        $this->comoRecepcion()->postJson($ruta, $datos)->assertCreated()
            ->assertJsonPath('visita.personas_presentes', 3);
        $this->comoRecepcion()->postJson($ruta, array_replace($datos, ['adultos' => 2]))
            ->assertUnprocessable()->assertJsonValidationErrors('operacion_id');

        $activa = collect($this->comoRecepcion()->getJson('/api/visitas/activas')->assertOk()->json())
            ->firstWhere('id', $visita->id);
        $this->assertSame(3, $activa['personas_presentes']);
        $this->assertEquals(45, $visita->consumos()->sum('subtotal'));
        $this->assertFalse($visita->pagos()->exists());
        $this->assertSame($movimientos, $caja->movimientos()->count());
        $this->assertSame('disponible', $devuelta->fresh()->estado);
        $this->assertSame('en uso', $queda->fresh()->estado);
        $this->assertNotNull($visita->llavesHistoricas()->whereKey($devuelta->id)->firstOrFail()->pivot->devuelta_at);
        $this->comoRecepcion()->postJson("/api/visitas/{$visita->id}/llaves", [
            'llaves_ids' => [$devuelta->id, $queda->id],
            'llaves_actuales_ids' => [$devuelta->id, $queda->id],
        ])->assertConflict();
        $this->assertSame('disponible', $devuelta->fresh()->estado);

        $evento = DB::table('operational_audit_events')->where('resource_type', 'visita')
            ->where('resource_id', $visita->id)->where('event_type', 'salida_parcial')->sole();
        $this->assertEquals($this->recepcionista->id, $evento->actor_user_id);
        $this->assertNotNull($evento->created_at);
        $this->assertSame(
            ['id' => $devuelta->id, 'numero' => $devuelta->numero],
            json_decode($evento->after, true)['llaves_devueltas'][0],
        );
    }

    public function test_el_cierre_del_grupo_conserva_el_historial_y_respeta_la_nueva_asignacion(): void
    {
        $llave = $this->crearLlave();
        $visita = $this->ingresarGrupo([$llave->id]);
        $ruta = "/api/visitas/{$visita->id}/salidas-parciales";
        $this->comoRecepcion()->postJson($ruta, $this->datosSalida(1, 0, [$llave->id]))->assertCreated();
        $otra = $this->ingresarGrupo([$llave->id]);
        $this->comoRecepcion()->postJson($ruta, $this->datosSalida(1, 0, [$llave->id]))
            ->assertUnprocessable()->assertJsonValidationErrors('llaves_ids');
        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", [
            'forzar' => true, 'motivo' => 'QA-TEST cierre de grupo después de la salida parcial',
        ])->assertOk();

        $this->assertSame('en uso', $llave->fresh()->estado);
        $this->assertTrue($otra->llaves()->whereKey($llave->id)->exists());
        $historial = collect($this->comoAdmin()->getJson('/api/visitas/finalizadas?buscar='.$llave->numero)
            ->assertOk()->json())->firstWhere('id', $visita->id);
        $this->assertSame([$llave->id], array_column($historial['llaves'], 'id'));
        $this->comoRecepcion()->postJson($ruta, $this->datosSalida(1))->assertUnprocessable();
    }

    public function test_rechaza_la_ultima_salida_y_las_llaves_no_devueltas(): void
    {
        $llavePerdida = $this->crearLlave();
        $otraLlave = $this->crearLlave();
        $visita = $this->ingresarGrupo([$llavePerdida->id]);
        $llavePerdida->update(['estado' => 'perdido']);
        $ruta = "/api/visitas/{$visita->id}/salidas-parciales";

        $this->comoRecepcion()->postJson($ruta, $this->datosSalida(4, 1))
            ->assertUnprocessable()->assertJsonValidationErrors('personas');
        $this->comoRecepcion()->postJson($ruta, $this->datosSalida(5))
            ->assertUnprocessable()->assertJsonValidationErrors('personas');
        foreach ([$llavePerdida, $otraLlave] as $llave) {
            $this->comoRecepcion()->postJson($ruta, $this->datosSalida(1, 0, [$llave->id]))
                ->assertUnprocessable()->assertJsonValidationErrors('llaves_ids');
        }
        $this->assertSame(5, $visita->fresh()->personas_presentes);

        $this->comoRecepcion()->postJson($ruta, $this->datosSalida(4))->assertCreated()
            ->assertJsonPath('visita.personas_presentes', 1)
            ->assertJsonPath('visita.llaves.0.estado', 'perdido');
        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/personas/quitar", ['tipo' => 'adulto'])
            ->assertUnprocessable();
        $this->assertEquals(45, $visita->consumos()->sum('subtotal'));
    }

    private function ingresarGrupo(array $llaves): Visita
    {
        $this->asegurarCajaAbierta();
        $ingreso = $this->comoRecepcion()->postJson('/api/ingresos', [
            'nombre' => self::PREFIJO.' Grupo parcial',
            'cantidad_adultos' => 4,
            'cantidad_ninos' => 1,
            'llaves_ids' => $llaves,
        ])->assertCreated();

        return Visita::findOrFail($ingreso->json('visita.id'));
    }

    private function crearLlave(): Llave
    {
        return Llave::create(['numero' => Llave::max('numero') + 1, 'estado' => 'disponible']);
    }

    private function datosSalida(int $adultos, int $ninos = 0, array $llaves = []): array
    {
        return ['operacion_id' => (string) Str::uuid(), 'adultos' => $adultos, 'ninos' => $ninos, 'llaves_ids' => $llaves];
    }
}
