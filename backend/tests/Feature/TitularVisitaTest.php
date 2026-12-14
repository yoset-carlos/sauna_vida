<?php

namespace Tests\Feature;

use App\Models\Cliente;
use App\Models\Llave;
use App\Models\Visita;
use Tests\SaunaVidaTestCase;

class TitularVisitaTest extends SaunaVidaTestCase
{
    public function test_rechaza_un_segundo_ingreso_del_titular_sin_alterar_su_cuenta(): void
    {
        $caja = $this->asegurarCajaAbierta();
        $datos = $this->datosTitular();
        $primera = $this->comoRecepcion()->postJson('/api/ingresos', $datos)->assertCreated();
        $cliente = Cliente::findOrFail($primera->json('cliente.id'));
        $visita = Visita::findOrFail($primera->json('visita.id'));
        $llave = Llave::create(['numero' => Llave::max('numero') + 1, 'estado' => 'disponible']);
        $movimientos = $caja->movimientos()->count();

        $this->comoRecepcion()->getJson('/api/clientes/buscar/'.$datos['dni'])
            ->assertOk()->assertJsonPath('visita_activa', true);
        $this->comoRecepcion()->postJson('/api/ingresos', $datos + [
            'llaves_ids' => [$llave->id],
            'monto_pago' => 10,
        ])->assertConflict()->assertJsonPath('visita_id', $visita->id);
        $this->comoAdmin()->postJson('/api/ingresos', array_replace($datos, [
            'nombre' => self::PREFIJO.' Nombre cambiado',
        ]))->assertConflict()->assertJsonPath('visita_id', $visita->id);
        $this->assertSame($datos['nombre'], $cliente->fresh()->nombre);
        $this->assertSame('disponible', $llave->fresh()->estado);
        $this->assertSame(1, $cliente->visitas()->count());
        $this->assertSame($movimientos, $caja->movimientos()->count());
        $this->assertFalse($visita->pagos()->exists());

        $this->comoRecepcion()->postJson("/api/visitas/{$visita->id}/personas", ['tipo' => 'adulto'])
            ->assertOk()->assertJsonPath('visita.cantidad_adultos', 2);
        $this->comoRecepcion()->postJson("/api/visitas/{$visita->id}/personas", ['tipo' => 'nino'])
            ->assertOk()->assertJsonPath('visita.cantidad_ninos', 1);
        $this->assertSame(1, $cliente->visitas()->count());
        $this->assertEquals(25.00, $visita->consumos()->sum('subtotal'));

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", [
            'forzar' => true, 'motivo' => 'QA-TEST cierre de la primera visita',
        ])->assertOk();
        $segunda = $this->comoRecepcion()->postJson('/api/ingresos', $datos)->assertCreated();
        $this->assertSame($cliente->id, $segunda->json('cliente.id'));
        $this->assertNotSame($visita->id, $segunda->json('visita.id'));
        $this->assertSame(2, $cliente->visitas()->count());
        $this->assertSame(1, $cliente->visitas()->where('estado', 'activo')->count());
    }

    public function test_ingresos_sin_dni_no_unen_clientes_con_el_mismo_nombre_o_telefono(): void
    {
        $this->asegurarCajaAbierta();
        $datos = [
            'nombre' => self::PREFIJO.' Titulares homónimos',
            'telefono' => '999000000',
            'cantidad_adultos' => 1,
            'cantidad_ninos' => 0,
        ];
        $primera = $this->comoRecepcion()->postJson('/api/ingresos', $datos)->assertCreated();
        $segunda = $this->comoRecepcion()->postJson('/api/ingresos', $datos)->assertCreated();

        $this->assertNotSame($primera->json('cliente.id'), $segunda->json('cliente.id'));
        $this->assertNotSame($primera->json('visita.id'), $segunda->json('visita.id'));
    }

    public function test_corregir_un_integrante_revierte_su_ultima_entrada_y_no_modifica_una_visita_cerrada(): void
    {
        $visita = $this->crearVisitaDePrueba();
        $original = $visita->consumos()->sole();
        $personas = "/api/visitas/{$visita->id}/personas";

        $this->comoRecepcion()->postJson($personas, ['tipo' => 'adulto'])->assertOk();
        $adicional = $visita->consumos()->latest('id')->firstOrFail();
        $adicional->update(['precio_unitario' => 13, 'subtotal' => 13]);
        $visita->consumos()->update(['created_at' => $original->created_at]);

        $this->comoAdmin()->postJson($personas.'/quitar', ['tipo' => 'adulto'])
            ->assertOk()->assertJsonPath('visita.cantidad_adultos', 1);
        $restante = $visita->consumos()->sole();
        $this->assertSame($original->id, $restante->id);
        $this->assertEquals(10.00, $restante->subtotal);

        $this->comoAdmin()->postJson("/api/visitas/{$visita->id}/finalizar", [
            'forzar' => true, 'motivo' => 'QA-TEST finalización de la cuenta',
        ])->assertOk();
        $this->comoRecepcion()->postJson($personas, ['tipo' => 'adulto'])->assertUnprocessable();
        $this->comoAdmin()->postJson($personas.'/quitar', ['tipo' => 'adulto'])->assertUnprocessable();
        $this->assertSame(1, $visita->fresh()->cantidad_adultos);
        $this->assertSame($original->id, $visita->consumos()->sole()->id);
    }

    private function datosTitular(): array
    {
        do {
            $dni = (string) random_int(90000000, 99999999);
        } while (Cliente::where('dni', $dni)->exists());

        return [
            'dni' => $dni, 'nombre' => self::PREFIJO.' Titular registrado',
            'cantidad_adultos' => 1, 'cantidad_ninos' => 0,
        ];
    }
}
