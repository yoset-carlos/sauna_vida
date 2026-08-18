/**
 * Novedades de cada version, para el modal "que hay de nuevo".
 *
 * Es un archivo estatico versionado en git, sin backend ni tabla: el local tiene internet
 * inestable y esto tiene que poder leerse aunque la API este caida, igual que
 * public/emergencia.html.
 *
 * Las capturas van en public/ayuda/ y se referencian como "/ayuda/archivo.jpg". Si una
 * imagen falta, el modal muestra solo el texto en lugar de romperse.
 */

export interface CambioNovedad {
    titulo: string;
    descripcion: string;
    /** Ruta bajo /ayuda/. Opcional: sin imagen el paso se muestra solo con texto. */
    imagen?: string;
    /** Los cambios marcados asi no se muestran a Recepcion. */
    soloAdmin?: boolean;
}

export interface Novedad {
    version: string;
    fecha: string;
    titulo: string;
    cambios: CambioNovedad[];
}

/** Mas reciente primero. */
export const NOVEDADES: Novedad[] = [
    {
        version: '1.4.0',
        fecha: '2026-08-17',
        titulo: 'Ahora el sistema sabe cuánto ganas',
        cambios: [
            {
                titulo: 'Registra lo que le compras al proveedor',
                descripcion:
                    'En Inventario hay una pestaña nueva: Compras. Anota la mercadería tal como te la factura el ' +
                    'proveedor —por ejemplo 2 cajas de 24 gaseosas a S/60 la caja— y el sistema calcula solo que ' +
                    'cada unidad te costó S/2.50 y suma las 48 al stock. Si el dinero salió de la caja, marca la ' +
                    'casilla y el egreso se registra solo: ya no hace falta anotarlo aparte.',
                imagen: '/ayuda/compras-nueva.jpg',
                soloAdmin: true,
            },
            {
                titulo: 'El catálogo muestra tu ganancia por producto',
                descripcion:
                    'Junto al precio de venta ahora aparecen el costo y cuánto te queda de cada unidad, en soles y ' +
                    'en porcentaje. Si un producto todavía no tiene costo cargado dice "Sin costo" en vez de ' +
                    'inventar una ganancia: hasta ahora el sistema suponía un 40% fijo que no salía de ningún dato real.',
                imagen: '/ayuda/inventario-margen.jpg',
                soloAdmin: true,
            },
            {
                titulo: 'Reporte de ganancias del período',
                descripcion:
                    'En Reportes, el botón Ganancias muestra cuánto vendiste, cuánto te costó esa mercadería y ' +
                    'cuánto te quedó de verdad, con el detalle de qué producto deja más. Abajo aparece la ' +
                    'mercadería que se perdió o se rompió, valorizada a lo que costó.',
                imagen: '/ayuda/reporte-ganancias.jpg',
                soloAdmin: true,
            },
            {
                titulo: 'Cada movimiento de stock queda registrado',
                descripcion:
                    'Al sumar o restar stock a mano el sistema ahora pide el motivo, y todo queda en la pestaña ' +
                    'Movimientos con la fecha y quién lo hizo. Así, cuando el sistema diga 12 y en el estante haya 9, ' +
                    'se puede averiguar qué pasó en lugar de adivinar.',
                imagen: '/ayuda/kardex.jpg',
            },
            {
                titulo: 'Centro de ayuda',
                descripcion:
                    'El botón con el signo de interrogación de la barra superior abre las guías del sistema: cómo ' +
                    'abrir y cerrar caja, cómo registrar un ingreso, cómo cobrar una cuenta y qué hacer si se cae ' +
                    'el internet. Ahí mismo puedes volver a leer estas novedades cuando quieras.',
                imagen: '/ayuda/centro-ayuda.jpg',
            },
        ],
    },
];

/** La novedad que corresponde a una version, si esta documentada. */
export function novedadDe(version: string): Novedad | undefined {
    return NOVEDADES.find((n) => n.version === version);
}
