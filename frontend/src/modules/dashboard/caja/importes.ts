function aCentimos(importe: number | string): number | null {
    const texto = String(importe).trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(texto) || Number(texto) > 99_999_999.99) return null;
    return Math.round(Number(texto) * 100);
}

export function coincideDesglose(total: number | string, efectivo: number | string, yape: number | string): boolean {
    const centimosTotal = aCentimos(total);
    const centimosEfectivo = aCentimos(efectivo);
    const centimosYape = aCentimos(yape);
    return centimosTotal !== null && centimosEfectivo !== null && centimosYape !== null
        && centimosEfectivo + centimosYape === centimosTotal;
}
