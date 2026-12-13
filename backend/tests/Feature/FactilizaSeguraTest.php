<?php

namespace Tests\Feature;

use App\Models\Cliente;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\SaunaVidaTestCase;

class FactilizaSeguraTest extends SaunaVidaTestCase
{
    public function test_consulta_simulada_mantiene_la_verificacion_tls(): void
    {
        $anteriorToken = config('services.factiliza.token');
        $anteriorUrl = config('services.factiliza.url');
        config([
            'services.factiliza.token' => 'token-ficticio-s01',
            'services.factiliza.url' => 'https://factiliza.example.invalid/',
        ]);
        try {
            do {
                $dni = (string) random_int(10000000, 99999999);
            } while (Cliente::where('dni', $dni)->exists());

            $opciones = null;
            Http::preventStrayRequests();
            Http::fake(function (Request $peticion, array $configuracion) use (&$opciones) {
                $opciones = $configuracion;

                return Http::response(['data' => [
                    'nombres' => 'Prueba',
                    'apellido_paterno' => 'Ficticia',
                ]]);
            });

            $this->comoAdmin()->getJson('/api/clientes/buscar/'.$dni)
                ->assertOk()
                ->assertJsonPath('origen', 'api_externa')
                ->assertJsonPath('cliente.nombre', 'Prueba Ficticia');
            $this->assertIsArray($opciones);
            $this->assertNotFalse($opciones['verify'] ?? true, 'La verificación TLS no debe desactivarse.');
            Http::assertSent(fn (Request $peticion) => $peticion->url() === 'https://factiliza.example.invalid/'.$dni);
        } finally {
            config([
                'services.factiliza.token' => $anteriorToken,
                'services.factiliza.url' => $anteriorUrl,
            ]);
        }
    }
}
