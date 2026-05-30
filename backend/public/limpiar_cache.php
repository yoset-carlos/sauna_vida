<?php
// Script para limpiar caché de Laravel y OPcache desde Cpanel
$path = __DIR__ . '/../';

// 1. Limpiar caché en archivos de Bootstrap
$cache_path = $path . 'bootstrap/cache/';
$files = ['config.php', 'routes-v7.php', 'packages.php', 'services.php', 'events.php'];
foreach ($files as $file) {
    if (file_exists($cache_path . $file)) {
        unlink($cache_path . $file);
        echo "Eliminado archivo estático: " . $file . "<br>";
    }
}

// 2. Limpiar Memoria OPcache de PHP (Cpanel suele quedarse con los controladores viejos en la RAM)
if (function_exists('opcache_reset')) {
    if(opcache_reset()) {
         echo "OPcache de PHP (RAM) limpiado con éxito.<br>";
    } else {
         echo "OPcache ejecutado pero sin cambios aparentes.<br>";
    }
} else {
    echo "La función OPcache no está habilitada en este servidor.<br>";
}

// 3. Informar
echo "<h2>¡Limpieza Profunda Realizada!</h2>";
echo "<p>El servidor ahora está forzado a leer los nuevos controladores del Backend recién subidos.</p>";
echo "<p>Vuelve a intentar registrar un ingreso.</p>";
