/**
 * Tipos del modulo de compras.
 *
 * Toda la aritmetica de presentaciones vive aqui, en una sola funcion, para que el modal
 * de captura y el resumen de la compra no puedan discrepar: si el usuario ve "S/ 2.50 por
 * unidad" mientras escribe, es exactamente el numero que se va a guardar.
 */

export type Presentacion = 'unidad' | 'paquete' | 'caja';

export const PRESENTACIONES: { valor: Presentacion; etiqueta: string }[] = [
    { valor: 'unidad', etiqueta: 'Unidad' },
    { valor: 'paquete', etiqueta: 'Paquete' },
    { valor: 'caja', etiqueta: 'Caja' },
];

export interface LineaCompra {
    /** Identificador solo de interfaz, para poder editar y borrar filas antes de guardar. */
    clave: string;
    producto_id: number | '';
    producto_nombre: string;
    presentacion: Presentacion;
    unidades_por_paquete: string;
    cantidad_paquetes: string;
    precio_paquete: string;
}

export interface CalculoLinea {
    unidades: number;
    costoUnitario: number;
    subtotal: number;
    valida: boolean;
}

/**
 * Un paquete de 24 latas a S/60 son 48 unidades a S/2.50 si se compran 2 paquetes.
 * Comprar por unidad es el mismo calculo con unidades_por_paquete = 1.
 */
export function calcularLinea(linea: LineaCompra): CalculoLinea {
    const porPaquete = linea.presentacion === 'unidad' ? 1 : parseInt(linea.unidades_por_paquete, 10);
    const paquetes = parseInt(linea.cantidad_paquetes, 10);
    const precio = parseFloat(linea.precio_paquete);

    const valida =
        !!linea.producto_id &&
        Number.isFinite(porPaquete) && porPaquete >= 1 &&
        Number.isFinite(paquetes) && paquetes >= 1 &&
        Number.isFinite(precio) && precio >= 0;

    if (!valida) {
        return { unidades: 0, costoUnitario: 0, subtotal: 0, valida: false };
    }

    return {
        unidades: paquetes * porPaquete,
        costoUnitario: precio / porPaquete,
        subtotal: paquetes * precio,
        valida: true,
    };
}

export function totalCompra(lineas: LineaCompra[]): number {
    return lineas.reduce((suma, l) => suma + calcularLinea(l).subtotal, 0);
}

export interface Proveedor {
    id: number;
    nombre: string;
    ruc?: string | null;
    telefono?: string | null;
}

export interface CompraDetalleApi {
    id: number;
    producto_id: number;
    presentacion: string;
    unidades_por_paquete: number;
    cantidad_paquetes: number;
    precio_paquete: string;
    cantidad_unidades: number;
    costo_unitario: string;
    subtotal: string;
    producto?: { id: number; nombre: string };
}

export interface CompraApi {
    id: number;
    fecha: string;
    documento: string | null;
    total: string;
    pagado_de_caja: boolean;
    observacion: string | null;
    anulada_en: string | null;
    proveedor?: Proveedor | null;
    usuario?: { id: number; name: string; username: string };
    detalles?: CompraDetalleApi[];
}

export const soles = (valor: string | number) =>
    `S/ ${Number(valor ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
