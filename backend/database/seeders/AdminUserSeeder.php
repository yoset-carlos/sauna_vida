<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

class AdminUserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        User::updateOrCreate(
            ['username' => 'admin'],
            [
                'name' => 'Administrador',
                'username' => 'admin',
                'rol' => 'Administrador',
                'password' => Hash::make('admin123'),
            ]
        );

        User::updateOrCreate(
            ['username' => 'cajero'],
            [
                'name' => 'Cajero Recepción',
                'username' => 'cajero',
                'rol' => 'Recepcionista',
                'password' => Hash::make('cajero123'),
            ]
        );
    }
}
