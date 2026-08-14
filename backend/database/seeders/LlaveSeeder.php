<?php

namespace Database\Seeders;

use App\Models\Llave;
use Illuminate\Database\Seeder;

class LlaveSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        for ($i = 1; $i <= 40; $i++) {
            Llave::firstOrCreate(
                ['numero' => $i],
                ['estado' => 'disponible']
            );
        }
    }
}
