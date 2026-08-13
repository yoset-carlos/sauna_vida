<?php
// fix.php

// 1. Fix public_html/.htaccess
$rootHtaccess = <<<EOT
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  
  # 1. Ignorar la carpeta 'api' para que las peticiones al backend pasen de largo
  RewriteRule ^api/ - [L]

  # 2. Redirigir las demás rutas del frontend a index.html (React Router)
  RewriteRule ^index\.html$ - [L]
  RewriteCond %{REQUEST_URI} !^/api/ [NC]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteCond %{REQUEST_FILENAME} !-l
  RewriteRule . /index.html [L]
</IfModule>
EOT;
file_put_contents(__DIR__ . '/.htaccess', $rootHtaccess);

// 2. Fix public_html/api/.htaccess
if (!file_exists(__DIR__ . '/api')) {
    mkdir(__DIR__ . '/api');
}
$apiHtaccess = <<<EOT
<IfModule mod_rewrite.c>
    RewriteEngine On
    # Redirigir silenciosamente a la carpeta public/
    RewriteRule ^(.*)$ public/$1 [L]
</IfModule>
EOT;
file_put_contents(__DIR__ . '/api/.htaccess', $apiHtaccess);

// 3. Fix RouteServiceProvider.php
$routeProviderPath = __DIR__ . '/api/app/Providers/RouteServiceProvider.php';
if (file_exists($routeProviderPath)) {
    $content = file_get_contents($routeProviderPath);
    // Aseguramos que tenga el prefijo 'api'
    if (strpos($content, "->prefix('api')") === false) {
        $content = preg_replace("/->prefix\(''\)/", "->prefix('api')", $content);
        file_put_contents($routeProviderPath, $content);
    }
}

echo "<h1>¡Archivos de Configuración Reparados Exitosamente!</h1>";
echo "<p>Los archivos .htaccess (raíz y API) han sido restaurados y corregidos.</p>";
echo "<p>Las rutas de Laravel se han actualizado correctamente con el prefijo /api.</p>";
echo "<p><b>Por favor borra este archivo (fix.php) por seguridad, cierra esta pestaña y entra de nuevo a la página principal.</b></p>";
?>
