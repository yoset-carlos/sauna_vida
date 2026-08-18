<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Los usuarios creados a mano quedaron con rol 'Admin' mientras que UserController
     * solo acepta 'Administrador'. Por eso editar a cualquiera de ellos devolvía un 422
     * que la interfaz no llegaba a mostrar, y parecía que el botón de guardar no hacía
     * nada. Se unifica el valor para que exista un único nombre de rol.
     */
    public function up(): void
    {
        DB::table('users')->where('rol', 'Admin')->update(['rol' => 'Administrador']);
    }

    public function down(): void
    {
        DB::table('users')->where('rol', 'Administrador')->update(['rol' => 'Admin']);
    }
};
