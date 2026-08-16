import { TARIFA_ADULTO, TARIFA_NINO } from './tarifas';

interface IngresoResumenProps {
    adultos: number;
    ninos: number;
    consumos: any[];
    esInvitado: boolean;
    esSoloDucha: boolean;
    total: number;
}

/**
 * Desglose de lo que se va a cobrar. Antes solo se veia la cifra final, asi que
 * no habia forma de saber de donde salia: aqui cada linea explica el total.
 * Las entradas no se cobran si el ingreso es cortesia o solo ducha, igual que en
 * calculateTotal() del modal.
 */
const IngresoResumen = ({ adultos, ninos, consumos, esInvitado, esSoloDucha, total }: IngresoResumenProps) => {
    const cobraEntradas = !esInvitado && !esSoloDucha;

    const lineas: { concepto: string; detalle: string; importe: number }[] = [];

    if (cobraEntradas && adultos > 0) {
        lineas.push({ concepto: 'Entrada adulto', detalle: `${adultos} × ${TARIFA_ADULTO}`, importe: adultos * TARIFA_ADULTO });
    }
    if (cobraEntradas && ninos > 0) {
        lineas.push({ concepto: 'Entrada niño', detalle: `${ninos} × ${TARIFA_NINO}`, importe: ninos * TARIFA_NINO });
    }
    consumos.forEach(c => {
        lineas.push({
            concepto: c.nombre,
            detalle: c.cantidad > 1 ? `${c.cantidad} × ${parseFloat(c.precio).toFixed(2)}` : '',
            importe: parseFloat(c.precio) * c.cantidad
        });
    });

    return (
        <section className="space-y-2">
            <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-[0.2em]">A cobrar</h3>

            <div className="bg-white rounded-xl border border-emerald-100 p-3 space-y-1.5">
                {lineas.length === 0 ? (
                    <p className="text-[10px] font-bold text-emerald-400 py-1">
                        {esInvitado
                            ? 'Cortesía: no se cobra la entrada.'
                            : esSoloDucha
                                ? 'Sólo ducha: no se cobra la entrada.'
                                : 'Agrega personas o consumos para ver el detalle.'}
                    </p>
                ) : (
                    lineas.map((l, i) => (
                        <div key={i} className="flex items-baseline justify-between gap-3">
                            <span className="text-[11px] font-bold text-emerald-800 truncate">
                                {l.concepto}
                                {l.detalle && <span className="text-emerald-400 font-black ml-1.5 text-[10px]">{l.detalle}</span>}
                            </span>
                            <span className="text-[11px] font-black text-emerald-900 tabular-nums shrink-0">
                                {l.importe.toFixed(2)}
                            </span>
                        </div>
                    ))
                )}

                <div className="pt-2 mt-1 border-t border-dashed border-emerald-200 flex items-baseline justify-between">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-500">Total</span>
                    <span className="text-lg font-black text-emerald-950 tabular-nums tracking-tight">S/ {total.toFixed(2)}</span>
                </div>
            </div>
        </section>
    );
};

export default IngresoResumen;
