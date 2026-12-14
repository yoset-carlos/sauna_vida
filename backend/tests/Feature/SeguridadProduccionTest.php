<?php

namespace Tests\Feature;

use Tests\SaunaVidaTestCase;

/**
 * Que un error en producción no filtre el interior del servidor.
 *
 * El .env de producción no está versionado, asi que desde el repositorio no hay forma de
 * garantizar que APP_DEBUG este en false — y el 16/08/2026 se comprobo que estaba en
 * true. La configuración de excepciones en bootstrap/app.php lo protege en producción.
 */
class SeguridadProduccionTest extends SaunaVidaTestCase
{
    /**
     * Con APP_DEBUG activo, Laravel responde a un 500 con la ruta absoluta de los
     * archivos, la version del framework y la consulta SQL completa con sus datos.
     */
    public function test_en_produccion_un_error_500_no_filtra_el_interior(): void
    {
        $this->app['env'] = 'production';
        config(['app.debug' => true]);   // el caso peligroso: el .env mal puesto

        // Ruta que revienta a proposito, solo dentro de esta prueba.
        \Illuminate\Support\Facades\Route::middleware('api')->get(
            '/api/qa-test-explota',
            fn () => throw new \RuntimeException(
                'Detalle interno: SELECT * FROM users WHERE password = "secreto"'
            )
        );

        $respuesta = $this->withHeader('Accept', 'application/json')
            ->getJson('/api/qa-test-explota');

        $respuesta->assertStatus(500);

        $cuerpo = $respuesta->getContent();

        $this->assertStringNotContainsString('Detalle interno', $cuerpo);
        $this->assertStringNotContainsString('secreto', $cuerpo);
        $this->assertStringNotContainsString('RuntimeException', $cuerpo);
        $this->assertStringNotContainsString('vendor\\laravel', $cuerpo);
        $this->assertStringNotContainsString('C:\\xampp', $cuerpo);

        $respuesta->assertJsonStructure(['message']);
    }

    /** En local si se ven las trazas: es donde hacen falta. */
    public function test_en_local_el_detalle_del_error_si_se_ve(): void
    {
        $this->app['env'] = 'local';
        config(['app.debug' => true]);

        \Illuminate\Support\Facades\Route::middleware('api')->get(
            '/api/qa-test-explota-local',
            fn () => throw new \RuntimeException('Detalle para depurar')
        );

        $respuesta = $this->withHeader('Accept', 'application/json')
            ->getJson('/api/qa-test-explota-local');

        $respuesta->assertStatus(500);
        $this->assertStringContainsString('Detalle para depurar', $respuesta->getContent());
    }

    /**
     * Los 4xx son respuestas de negocio y sus mensajes estan escritos para que el cajero
     * los entienda: en produccion tienen que seguir llegando tal cual.
     */
    public function test_en_produccion_los_mensajes_de_negocio_siguen_llegando(): void
    {
        $this->asegurarCajaAbierta();

        $this->app['env'] = 'production';
        config(['app.debug' => false]);

        $this->comoAdmin()->postJson('/api/caja/abrir', ['monto_inicial' => 100])
            ->assertStatus(422)
            ->assertJsonPath('message', fn ($m) => str_contains($m, 'Ya hay una caja abierta'));
    }

    public function test_en_produccion_un_401_sigue_siendo_un_401_legible(): void
    {
        $this->app['env'] = 'production';
        config(['app.debug' => false]);

        $this->withHeader('Accept', 'application/json')
            ->getJson('/api/caja/estado')
            ->assertStatus(401)
            ->assertJsonPath('message', 'Unauthenticated.');
    }
}
