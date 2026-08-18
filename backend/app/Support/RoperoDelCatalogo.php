<?php

namespace App\Support;

/**
 * Los articulos de ropero que se cargaron como productos de venta.
 *
 * Con ~480 unidades cada uno a S/ 2 de prestamo, el KPI del inventario los valorizaba como
 * S/ 7 546 de mercaderia por vender que nadie iba a cobrar nunca. La migracion
 * `marcar_ropero_como_alquiler` los pone en su sitio y el test guardian vigila que no
 * vuelvan a crearse como venta; la lista vive aqui para que las dos miren la misma.
 *
 * Van por nombre EXACTO a proposito. El catalogo tiene ademas «toalla de venta»,
 * «sandalia varon venta», «SANDALIA MUJER VENTTA», «SANDALIA DE VENTA NIÑAS» y
 * «SANDALIA EN VENTA NIÑOS», que si son de venta y cuestan entre S/ 10 y S/ 20: un
 * LIKE '%sandalia%' se los llevaria por delante y el error saldria por el otro lado.
 *
 * `productos.nombre` es utf8mb4_unicode_ci, o sea insensible a mayusculas y a tildes, asi
 * que un whereIn con estos nombres cubre «SHORTS NIÑO» y «shorts nino» sin listarlos.
 */
final class RoperoDelCatalogo
{
    public const NOMBRES = [
        'Enterizo',
        'enterizo chiquito',
        'Trusa',
        'short hombre',
        'shorts mujer',
        'shorts niño',
        'sandalia mujer',
        'sandalia niña',
        'sandalia niño',
    ];
}
