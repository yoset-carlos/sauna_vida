/**
 * "hace 4 min" a partir de una marca de tiempo.
 *
 * Nace para etiquetar cifras que no están confirmadas por el servidor: al cajero le
 * dice más "hace 4 min" que una hora exacta que tendría que restar mentalmente.
 */
export const hace = (marca: number | null): string => {
    if (!marca) return 'nunca';

    const segundos = Math.max(0, Math.floor((Date.now() - marca) / 1000));

    if (segundos < 60) return 'hace unos segundos';
    if (segundos < 3600) return `hace ${Math.floor(segundos / 60)} min`;
    if (segundos < 86400) return `hace ${Math.floor(segundos / 3600)} h`;

    return `hace ${Math.floor(segundos / 86400)} d`;
};

/** Hora exacta del dato, para el tooltip. */
export const horaDe = (marca: number | null): string =>
    marca ? new Date(marca).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : '';
