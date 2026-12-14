<?php

use Illuminate\Support\Facades\Route;

// bootstrap/app.php registra estas rutas con el grupo web.

Route::get('/', function () {
    return view('welcome');
});
