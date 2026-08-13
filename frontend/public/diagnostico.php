<?php
/**
 * DIAGNOSTICO Y REPARACIÓN - Sauna Vida y Salud
 * Sube este archivo a public_html/ y ábrelo en el navegador.
 * BÓRRALO DESPUÉS de usarlo.
 */
header('Content-Type: text/html; charset=utf-8');
echo "<html><head><title>Diagnóstico del Servidor</title></head><body style='font-family:Arial;max-width:800px;margin:40px auto;padding:20px'>";
echo "<h1>🔍 Diagnóstico del Servidor</h1>";

$root = __DIR__;
$apiDir = $root . '/api';

// 1. Verificar estructura de carpetas
echo "<h2>1. Estructura de Archivos</h2>";
$checkFiles = [
    '/api' => 'Carpeta API',
    '/api/public/index.php' => 'Entry Point Laravel',
    '/api/.htaccess' => '.htaccess de API', 
    '/api/bootstrap/app.php' => 'Bootstrap Laravel',
    '/api/vendor/autoload.php' => 'Vendor/Autoload',
    '/api/app/Providers/RouteServiceProvider.php' => 'RouteServiceProvider',
    '/api/storage' => 'Storage',
    '/api/routes/api.php' => 'Rutas API',
    '/.htaccess' => '.htaccess raíz',
    '/index.html' => 'Frontend index.html',
];

$allOk = true;
echo "<table border='1' cellpadding='8' style='border-collapse:collapse'>";
echo "<tr><th>Archivo</th><th>Estado</th></tr>";
foreach ($checkFiles as $path => $label) {
    $fullPath = $root . $path;
    $exists = file_exists($fullPath);
    $color = $exists ? 'green' : 'red';
    $status = $exists ? '✅ Existe' : '❌ NO EXISTE';
    if (!$exists) $allOk = false;
    echo "<tr><td>$label<br><small>$path</small></td><td style='color:$color;font-weight:bold'>$status</td></tr>";
}
echo "</table>";

// 2. Mostrar contenido de .htaccess raíz
echo "<h2>2. Contenido de .htaccess raíz</h2>";
if (file_exists($root . '/.htaccess')) {
    echo "<pre style='background:#f5f5f5;padding:10px'>" . htmlspecialchars(file_get_contents($root . '/.htaccess')) . "</pre>";
} else {
    echo "<p style='color:red'>❌ No existe .htaccess en la raíz</p>";
}

// 3. Mostrar contenido de api/.htaccess
echo "<h2>3. Contenido de api/.htaccess</h2>";
if (file_exists($apiDir . '/.htaccess')) {
    echo "<pre style='background:#f5f5f5;padding:10px'>" . htmlspecialchars(file_get_contents($apiDir . '/.htaccess')) . "</pre>";
} else {
    echo "<p style='color:red'>❌ No existe .htaccess en /api/</p>";
}

// 4. Mostrar contenido de RouteServiceProvider
echo "<h2>4. RouteServiceProvider.php (línea del prefix)</h2>";
$rspPath = $apiDir . '/app/Providers/RouteServiceProvider.php';
if (file_exists($rspPath)) {
    $content = file_get_contents($rspPath);
    if (preg_match("/->prefix\((.*?)\)/", $content, $m)) {
        echo "<pre style='background:#f5f5f5;padding:10px'>->prefix(" . htmlspecialchars($m[1]) . ")</pre>";
    } else {
        echo "<p>No se encontró la línea de prefix</p>";
    }
} else {
    echo "<p style='color:red'>❌ No existe RouteServiceProvider.php</p>";
}

// 5. Mostrar contenido de api/public/index.php
echo "<h2>5. api/public/index.php</h2>";
if (file_exists($apiDir . '/public/index.php')) {
    echo "<pre style='background:#f5f5f5;padding:10px'>index.php de Laravel detectado en api/public/ (Correcto).</pre>";
} else {
    echo "<p style='color:red'>❌ No existe index.php en /api/public/ - ESTE ES EL PROBLEMA PRINCIPAL</p>";
}

// 6. Listar archivos en /api/ (primer nivel)
echo "<h2>6. Archivos en /api/ (primer nivel)</h2>";
if (is_dir($apiDir)) {
    $files = scandir($apiDir);
    echo "<ul>";
    foreach ($files as $f) {
        if ($f === '.' || $f === '..') continue;
        $type = is_dir($apiDir . '/' . $f) ? '📁' : '📄';
        echo "<li>$type $f</li>";
    }
    echo "</ul>";
} else {
    echo "<p style='color:red'>❌ La carpeta /api/ no existe</p>";
}

// 7. Info del servidor
echo "<h2>7. Info del Servidor</h2>";
echo "<p>PHP: " . phpversion() . "</p>";
echo "<p>Server: " . ($_SERVER['SERVER_SOFTWARE'] ?? 'desconocido') . "</p>";
echo "<p>Document Root: " . ($_SERVER['DOCUMENT_ROOT'] ?? 'desconocido') . "</p>";
echo "<p>Script: " . ($_SERVER['SCRIPT_FILENAME'] ?? 'desconocido') . "</p>";

echo "<hr><p style='color:gray'>Borra este archivo (diagnostico.php) después de usarlo por seguridad.</p>";
echo "</body></html>";
?>
