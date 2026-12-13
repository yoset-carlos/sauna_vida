<?php

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (config('database.connections.mysql.database') !== 'saunavida_ci' || !app()->environment('testing')) {
    throw new RuntimeException('Este fixture solo se permite en la base efímera de CI.');
}
for ($i = 1; $i <= 60; $i++) {
    App\Models\Cliente::create(['nombre' => 'FICTICIO CI Paginación '.$i, 'estado' => 'activo']);
}
