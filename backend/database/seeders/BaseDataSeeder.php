<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Servicio;
use App\Models\Producto;
use App\Models\Inventario;

class BaseDataSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Servicios
        $servicios = [
            ['nombre' => 'Entrada Sauna', 'descripcion' => 'Acceso general a las instalaciones', 'precio' => 15.00, 'control_tiempo' => false, 'duracion_minutos' => null],
            ['nombre' => 'Entrada Adulto', 'descripcion' => 'Acceso general adulto', 'precio' => 10.00, 'control_tiempo' => false, 'duracion_minutos' => null],
            ['nombre' => 'Entrada Niño', 'descripcion' => 'Acceso general niño', 'precio' => 5.00, 'control_tiempo' => false, 'duracion_minutos' => null],
            ['nombre' => 'Servicio de Ducha', 'descripcion' => 'Ducha 15 minutos', 'precio' => 5.00, 'control_tiempo' => true, 'duracion_minutos' => 15],
            ['nombre' => 'Jacuzzi', 'descripcion' => 'Acceso a Jacuzzi', 'precio' => 20.00, 'control_tiempo' => false, 'duracion_minutos' => null],
            ['nombre' => 'Limpieza Facial', 'descripcion' => 'Tratamiento de limpieza facial', 'precio' => 40.00, 'control_tiempo' => false, 'duracion_minutos' => null],
            ['nombre' => 'Masaje Terapéutico', 'descripcion' => 'Sesión de masaje 45 minutos', 'precio' => 60.00, 'control_tiempo' => true, 'duracion_minutos' => 45],
            ['nombre' => 'Multa Llave Perdida', 'descripcion' => 'Cargo por pérdida de llave/brazalete', 'precio' => 20.00, 'control_tiempo' => false, 'duracion_minutos' => null],
        ];

        foreach ($servicios as $srv) {
            Servicio::updateOrCreate(
                ['nombre' => $srv['nombre']],
                [
                    'descripcion' => $srv['descripcion'],
                    'precio' => $srv['precio'],
                    'control_tiempo' => $srv['control_tiempo'],
                    'duracion_minutos' => $srv['duracion_minutos'],
                ]
            );
        }

        // 2. Productos (Alquiler y Venta)
        $items = [
            // Alquiler
            ['nombre' => 'Sandalias (alquiler)', 'precio' => 2.00, 'categoria' => 'Alquiler', 'es_alquiler' => true, 'stock' => 50],
            ['nombre' => 'Toalla (alquiler)', 'precio' => 2.50, 'categoria' => 'Alquiler', 'es_alquiler' => true, 'stock' => 100],
            ['nombre' => 'Bata (alquiler)', 'precio' => 5.00, 'categoria' => 'Alquiler', 'es_alquiler' => true, 'stock' => 30],

            // Venta
            ['nombre' => 'Agua Mineral 500ml', 'precio' => 2.50, 'categoria' => 'Bebidas', 'es_alquiler' => false, 'stock' => 100],
            ['nombre' => 'Gaseosa Personal 500ml', 'precio' => 3.50, 'categoria' => 'Bebidas', 'es_alquiler' => false, 'stock' => 80],
            ['nombre' => 'Rehidratante Sporade', 'precio' => 4.50, 'categoria' => 'Bebidas', 'es_alquiler' => false, 'stock' => 60],
            ['nombre' => 'Cerveza Personal', 'precio' => 7.00, 'categoria' => 'Bebidas', 'es_alquiler' => false, 'stock' => 50],
            ['nombre' => 'Jabón de Tocador', 'precio' => 2.00, 'categoria' => 'Personal', 'es_alquiler' => false, 'stock' => 100],
            ['nombre' => 'Pack Champú / Acondicionador', 'precio' => 2.50, 'categoria' => 'Personal', 'es_alquiler' => false, 'stock' => 100],
            ['nombre' => 'Snack / Galletas', 'precio' => 2.00, 'categoria' => 'Snacks', 'es_alquiler' => false, 'stock' => 50],
        ];

        foreach ($items as $item) {
            $producto = Producto::updateOrCreate(
                ['nombre' => $item['nombre']],
                [
                    'precio' => $item['precio'],
                    'categoria' => $item['categoria'],
                    'es_alquiler' => $item['es_alquiler'],
                ]
            );

            Inventario::updateOrCreate(
                ['producto_id' => $producto->id],
                ['stock_actual' => $item['stock'], 'stock_minimo' => 5]
            );
        }
    }
}
