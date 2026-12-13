<?php

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (app()->environment('production')) {
    throw new RuntimeException('No ejecutar preparación de pruebas en producción.');
}
foreach (['qa_admin' => 'Administrador', 'qa_recep' => 'Recepcionista', 'qa_e2e_soporte' => 'Administrador'] as $username => $rol) {
    App\Models\User::withTrashed()->updateOrCreate(['username' => $username], ['name' => 'QA-TEST '. $username, 'password' => 'QaPrueba2026!', 'rol' => $rol, 'deleted_at' => null]);
}
echo 'Usuarios QA preparados sin cambiar usuarios operativos.'.PHP_EOL;
