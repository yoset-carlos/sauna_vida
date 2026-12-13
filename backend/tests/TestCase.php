<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication;

    protected function setUp(): void
    {
        parent::setUp();
        $conexion = config('database.default');
        $base = config('database.connections.'.$conexion.'.database');
        $host = config('database.connections.'.$conexion.'.host');
        if ($base !== 'saunavida_ci' && (! filter_var(env('SAUNAVIDA_PRUEBAS_LOCALES_AUTORIZADAS', false), FILTER_VALIDATE_BOOLEAN) || ! in_array($host, ['127.0.0.1', 'localhost', '::1'], true))) {
            throw new \RuntimeException('Pruebas detenidas: solo CI efímero o la base local con autorización explícita. No se creó otra base.');
        }
    }
}
