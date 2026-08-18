/**
 * Denominaciones del sol peruano y utilidades del conteo físico de caja.
 *
 * Vive aparte porque la lista la necesitan cuatro sitios —la grilla del cierre, el
 * reporte de turno, el acta térmica y el acta en PDF— y cuatro copias de la misma
 * lista acaban divergiendo el día que el BCR retire una moneda.
 *
 * Las claves van en CÉNTIMOS enteros, igual que en el backend
 * (`CajaService::DENOMINACIONES_CENTIMOS`): sumar dinero en coma flotante en algo
 * cuya razón de ser es detectar descuadres de céntimos sería absurdo.
 */

export interface DesgloseEfectivo {
    version: number;
    moneda: string;
    /** céntimos -> cantidad contada. */
    conteo: Record<string, number>;
    total: number;
}

export interface Denominacion {
    centimos: number;
    /** Cómo se nombra en el cajón: "200", "0.50". */
    etiqueta: string;
    tipo: 'billete' | 'moneda';
}

export const DENOMINACIONES: Denominacion[] = [
    { centimos: 20000, etiqueta: '200', tipo: 'billete' },
    { centimos: 10000, etiqueta: '100', tipo: 'billete' },
    { centimos: 5000, etiqueta: '50', tipo: 'billete' },
    { centimos: 2000, etiqueta: '20', tipo: 'billete' },
    { centimos: 1000, etiqueta: '10', tipo: 'billete' },
    { centimos: 500, etiqueta: '5', tipo: 'moneda' },
    { centimos: 200, etiqueta: '2', tipo: 'moneda' },
    { centimos: 100, etiqueta: '1', tipo: 'moneda' },
    { centimos: 50, etiqueta: '0.50', tipo: 'moneda' },
    { centimos: 20, etiqueta: '0.20', tipo: 'moneda' },
    { centimos: 10, etiqueta: '0.10', tipo: 'moneda' },
];

export const BILLETES = DENOMINACIONES.filter(d => d.tipo === 'billete');
export const MONEDAS = DENOMINACIONES.filter(d => d.tipo === 'moneda');

/**
 * Total en soles de un conteo {céntimos -> cantidad}. Entero hasta el último paso.
 *
 * Acepta cantidades como cadena porque así llegan desde los campos de la grilla,
 * donde el valor vacío significa cero.
 */
export const totalDeConteo = (conteo: Record<number | string, number | string>): number => {
    const centimos = DENOMINACIONES.reduce(
        (suma, d) => suma + d.centimos * (Number(conteo[d.centimos]) || 0),
        0,
    );
    return centimos / 100;
};

export interface FilaConteo {
    centimos: number;
    etiqueta: string;
    cantidad: number;
    subtotal: number;
}

/**
 * Solo las denominaciones con cantidad, de mayor a menor. Es lo que se imprime:
 * once filas de ceros gastarían cuatro centímetros de papel térmico en cada cierre.
 */
export const filasConteo = (desglose?: DesgloseEfectivo | null): FilaConteo[] => {
    if (!desglose?.conteo) return [];

    return DENOMINACIONES
        .map(d => {
            const cantidad = Number(desglose.conteo[d.centimos]) || 0;
            return { centimos: d.centimos, etiqueta: d.etiqueta, cantidad, subtotal: (d.centimos * cantidad) / 100 };
        })
        .filter(fila => fila.cantidad > 0);
};

/** Total guardado en el desglose; recae en el recálculo si el registro es antiguo. */
export const totalDesglose = (desglose?: DesgloseEfectivo | null): number => {
    if (!desglose) return 0;
    return typeof desglose.total === 'number' ? desglose.total : totalDeConteo(desglose.conteo || {});
};
