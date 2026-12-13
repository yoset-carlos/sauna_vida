<?php

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    // La lista privada de cada entorno admite orígenes exactos, separados por coma.
    // Se conservan los dominios existentes hasta inventariar sus consumidores (S11).
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', env(
        'CORS_ALLOWED_ORIGINS',
        env('APP_ENV') === 'production'
            ? 'https://app.saunavidasalud.com,https://app.bazareducando.com'
            : 'http://localhost:5173,http://localhost:3000'
    ))))),
    'allowed_origins_patterns' => env('APP_ENV') === 'production' ? [] : [
        '#^http://(localhost|127\\.0\\.0\\.1)(:\\d+)?$#',
    ],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 86400,
    'supports_credentials' => true,
];
