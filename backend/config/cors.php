<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Here you may configure your settings for cross-origin resource sharing
    | or "CORS". This determines what cross-origin operations may execute
    | in web browsers. You are free to adjust these settings as needed.
    |
    | To learn more: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    /*
     * Los orígenes de producción van escritos a mano a propósito: son dos dominios fijos
     * y no interesa abrirlos por patrón.
     */
    'allowed_origins' => [
        'https://app.saunavidasalud.com',
        'https://app.bazareducando.com',
        'http://localhost:5173',
        'http://localhost:3000',
    ],

    /*
     * En desarrollo se acepta cualquier puerto de localhost.
     *
     * Vite salta de puerto cuando 5173 está ocupado (5174, 5175, 5176…), y el navegador
     * bloqueaba entonces todas las peticiones por CORS: la aplicación cargaba pero el
     * login no pasaba de la pantalla, sin ningún error visible en la interfaz. Lo mismo
     * le ocurre a `npm run preview` (4173) y a las pruebas E2E.
     *
     * El patrón solo se añade fuera de producción, así que no relaja nada en el hosting.
     */
    'allowed_origins_patterns' => env('APP_ENV') === 'production' ? [] : [
        '#^http://(localhost|127\.0\.0\.1)(:\d+)?$#',
    ],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 86400,

    'supports_credentials' => true,

];
