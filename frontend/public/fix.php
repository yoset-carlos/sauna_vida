<?php
// fix.php

// 1. Fix public_html/.htaccess
$rootHtaccess = <<<EOT
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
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
    <IfModule mod_negotiation.c>
        Options -MultiViews -Indexes
    </IfModule>

    RewriteEngine On

    # Handle Authorization Header
    RewriteCond %{HTTP:Authorization} .
    RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

    # Redirect Trailing Slashes If Not A Folder...
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_URI} (.+)/$
    RewriteRule ^ %1 [L,R=301]

    # Send Requests To Front Controller...
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteRule ^ index.php [L]
</IfModule>
EOT;
file_put_contents(__DIR__ . '/api/.htaccess', $apiHtaccess);

// 3. Fix RouteServiceProvider.php
$routeProviderPath = __DIR__ . '/api/app/Providers/RouteServiceProvider.php';
if (file_exists($routeProviderPath)) {
    $content = file_get_contents($routeProviderPath);
    // Let's ensure it doesn't hardcode 'api' prefix in production
    // Replace prefix('api') with prefix('') if not already done
    $content = preg_replace("/->prefix\('api'\)/", "->prefix('')", $content);
    file_put_contents($routeProviderPath, $content);
}

echo "<h1>¡Archivos de Configuración Reparados Exitosamente!</h1>";
echo "<p>Los archivos .htaccess (raíz y API) han sido restaurados y corregidos.</p>";
echo "<p>Las rutas de Laravel se han actualizado correctamente.</p>";
echo "<p><b>Por favor borra este archivo (fix.php) por seguridad, cierra esta pestaña y entra de nuevo a la página principal.</b></p>";
?>
