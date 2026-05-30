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
        // 1. Servicio Base
        $sauna = Servicio::updateOrCreate(
            ['nombre' => 'Entrada Sauna'],
            ['descripcion' => 'Acceso general a las instalaciones', 'precio' => 15.00]
        );

        $ducha = Servicio::updateOrCreate(
            ['nombre' => 'Servicio de Ducha'],
            ['descripcion' => 'Ducha 15 minutos', 'precio' => 5.00]
        );

        // 2. Productos Alquilables
        $items = [
            ['nombre' => 'Sandalias (alquiler)', 'precio' => 2.00, 'categoria' => 'Alquiler', 'stock' => 50],
            ['nombre' => 'Toalla (alquiler)', 'precio' => 2.50, 'categoria' => 'Alquiler', 'stock' => 100],
            ['nombre' => 'Bata (alquiler)', 'precio' => 5.00, 'categoria' => 'Alquiler', 'stock' => 30],
        ];

        foreach ($items as $item) {
            $producto = Producto::updateOrCreate(
                ['nombre' => $item['nombre']],
                ['precio' => $item['precio'], 'categoria' => $item['categoria']]
            );

            Inventario::updateOrCreate(
                ['producto_id' => $producto->id],
                ['stock_actual' => $item['stock'], 'stock_minimo' => 5]
            );
        }
    }
}
