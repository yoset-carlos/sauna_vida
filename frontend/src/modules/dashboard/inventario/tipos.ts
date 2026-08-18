/**
 * Tipos compartidos del modulo de inventario.
 *
 * Ojo con la forma que llega del backend: GET /inventario concatena productos y
 * servicios, que son tablas distintas. A los servicios les inventa un `inventario`
 * con stock_actual = 'N/A' para que el frontend no tenga que ramificar en cada
 * lectura (InventarioController::index), por eso stock_actual es number | string.
 */

export type TipoItem = 'venta' | 'alquiler' | 'servicio';

export type EstadoStock = 'ok' | 'bajo' | 'agotado' | 'sin_control';

export interface ItemInventario {
    id: number;
    nombre: string;
    precio: string;
    /** Costo promedio ponderado. null = todavia no se ha costeado, distinto de costar cero. */
    costo_unitario?: string | number | null;
    /** Presentacion habitual de compra (caja de 24). Solo prellena el formulario. */
    unidades_por_paquete?: number;
    categoria: string;
    descripcion?: string;
    tipo?: TipoItem;
    es_alquiler?: boolean;
    requiere_preparacion?: boolean;
    duracion_minutos?: number;
    inventario?: {
        stock_actual: number | string;
        stock_minimo: number;
    };
}

/**
 * Los campos de dinero llegan solo cuando el usuario es Administrador: el backend los omite
 * para el resto (InventarioController::getStats), asi que aqui son todos opcionales y la
 * franja de indicadores ya se ramificaba por `puedeVerCostos`.
 */
export interface StatsInventario {
    /** Lo que costo el stock que si tiene costo cargado: mercaderia de venta mas ropero. */
    valor_total?: string | number;
    /** Lo que se cobraria por el stock DE VENTA. Ya no incluye ropero ni preparados. */
    valor_venta?: string | number;
    /** Solo sobre productos de venta CON costo. Leer siempre junto a los dos contadores. */
    ganancia_potencial?: string | number;

    valor_stock_venta?: string | number;
    /** Precio de lista de la parte costeada: ganancia = este menos valor_stock_venta. */
    valor_venta_costeado?: string | number;
    productos_venta?: number;
    productos_venta_costeados?: number;
    unidades_venta_sin_costo?: number;

    /** Lo que costaria reponer el ropero. No es ganancia: un alquiler se presta y vuelve. */
    valor_ropero?: string | number;
    unidades_ropero?: number;
    productos_alquiler?: number;
    productos_alquiler_costeados?: number;

    productos_sin_costo?: number;
    en_alquiler: number;
    bajas_mes: string | number;
    stock_bajo: number;
    agotados: number;
    fecha?: string;
}

/** Una fila del kardex: toda entrada o salida de existencias. */
export interface MovimientoKardex {
    id: number;
    fecha: string;
    producto: string;
    producto_id: number;
    tipo: 'compra' | 'venta' | 'consumo' | 'merma' | 'ajuste' | 'devolucion' | 'inicial';
    cantidad: number;
    costo_unitario: number | null;
    valorizado: number;
    stock_resultante: number;
    motivo: string | null;
    usuario: string;
}

/** Lo que se conserva y lo que se descarta al convertir producto <-> servicio. */
export interface ImpactoConversion {
    consumos: number;
    historial: number;
    alquileres: number;
    ventas: number;
    stock_actual: number | null;
}

/** Un servicio o un insumo de preparacion no lleva control de existencias. */
export function llevaStock(item: ItemInventario): boolean {
    return item.tipo !== 'servicio' && !item.requiere_preparacion;
}

/**
 * Mismo umbral que usa el backend en getStats (stock_actual <= stock_minimo, 5 por
 * defecto), para que la tabla y los indicadores de arriba no se contradigan.
 */
export function estadoStock(item: ItemInventario): EstadoStock {
    if (!llevaStock(item)) return 'sin_control';

    const actual = Number(item.inventario?.stock_actual ?? 0);
    if (actual <= 0) return 'agotado';
    if (actual <= (item.inventario?.stock_minimo ?? 5)) return 'bajo';
    return 'ok';
}

/**
 * Un producto sin costo cargado no puede reportar ganancia. Estas dos funciones devuelven
 * null en ese caso para que la tabla escriba "sin costo" en vez de mostrar un margen igual
 * al precio completo, que es lo que pasaria tratando el costo ausente como cero.
 */
export function costoDe(item: ItemInventario): number | null {
    if (item.costo_unitario === null || item.costo_unitario === undefined) return null;
    const n = Number(item.costo_unitario);
    return Number.isFinite(n) ? n : null;
}

export function margenUnitario(item: ItemInventario): number | null {
    const costo = costoDe(item);
    return costo === null ? null : Number(item.precio) - costo;
}

export function margenPct(item: ItemInventario): number | null {
    const margen = margenUnitario(item);
    const precio = Number(item.precio);
    if (margen === null || !precio) return null;
    return (margen / precio) * 100;
}

/** Espejo de Producto::esAlquiler(): manda el flag, la categoria cubre los antiguos. */
export function esDeAlquiler(item: ItemInventario): boolean {
    return item.tipo === 'alquiler'
        || item.es_alquiler === true
        || (item.categoria ?? '').toLowerCase() === 'alquiler';
}

/** Un saldo negativo es un descuadre, no inventario en contra: cuenta como cero. */
export function unidadesEnStock(item: ItemInventario): number {
    if (!llevaStock(item)) return 0;
    return Math.max(Number(item.inventario?.stock_actual ?? 0), 0);
}

/**
 * Ganancia de TODO el stock, no de una unidad: "cuanto me deja lo que tengo guardado".
 * Es la cifra que no existia en ninguna pantalla — la tabla mostraba solo el margen por
 * unidad y el indicador de arriba solo el gran total de todo el almacen junto.
 *
 * Devuelve null en los dos casos en que no se puede saber:
 *  - sin costo cargado, misma regla que margenUnitario; y
 *  - articulo de ropero: se presta y vuelve, y el stock no se repone al devolver, asi que
 *    precio − costo describiria una venta que nunca ocurre. Para el ropero la cifra que si
 *    significa algo es valorReposicion().
 */
export function gananciaDeStock(item: ItemInventario): number | null {
    if (esDeAlquiler(item)) return null;
    const margen = margenUnitario(item);
    if (margen === null) return null;
    return margen * unidadesEnStock(item);
}

/** Lo que costaria reponer el stock de un articulo. Unico valor honesto del ropero. */
export function valorReposicion(item: ItemInventario): number | null {
    const costo = costoDe(item);
    return costo === null ? null : costo * unidadesEnStock(item);
}

/** Cruzar la frontera producto <-> servicio es lo unico que exige conversion. */
export function requiereConversion(desde: TipoItem, a: TipoItem): boolean {
    return (desde === 'servicio') !== (a === 'servicio');
}
