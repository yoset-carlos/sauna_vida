<?php

use App\Support\RoperoDelCatalogo;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Nueve articulos de ropero estaban cargados como productos de venta (`es_alquiler = 0`,
 * `categoria = 'General'`). El KPI del inventario los valorizaba como S/ 7 546 de
 * mercaderia por vender: 480 sandalias de S/ 2 no son S/ 960 por cobrar, son la misma
 * sandalia prestada muchas veces.
 *
 * La lista de nombres vive en App\Support\RoperoDelCatalogo, compartida con el test que
 * vigila que no vuelvan a crearse como venta. Alli esta explicado por que van por nombre
 * exacto y nunca por LIKE.
 *
 * OJO, esto cambia el proceso de recepcion, no solo un numero: a partir de aqui cargar
 * una de estas prendas a una visita crea un alquiler «en uso», y
 * ServicioClienteController::finalizarVisita devuelve 422 mientras no se marque la
 * devolucion. Es lo correcto —son alquileres, igual que las toallas— pero conviene
 * avisar a recepcion antes de aplicarla.
 */
return new class extends Migration
{
    public function up(): void
    {
        // El filtro por es_alquiler = 0 la hace idempotente: repetirla no toca ninguna fila
        // ni mueve el updated_at de las que ya estaban bien.
        DB::table('productos')
            ->whereIn('nombre', RoperoDelCatalogo::NOMBRES)
            ->where('es_alquiler', false)
            ->update(['es_alquiler' => true, 'updated_at' => now()]);
    }

    public function down(): void
    {
        DB::table('productos')
            ->whereIn('nombre', RoperoDelCatalogo::NOMBRES)
            ->where('es_alquiler', true)
            ->update(['es_alquiler' => false, 'updated_at' => now()]);
    }
};
