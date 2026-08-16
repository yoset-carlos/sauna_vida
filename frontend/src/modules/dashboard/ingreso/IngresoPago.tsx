interface IngresoPagoProps {
    montoPago: number | string;
    medioPago: string;
    total: number;
    onMonto: (valor: string) => void;
    onMedio: (medio: string) => void;
}

const BILLETES = [10, 20, 50, 100];

/**
 * Cobro por adelantado. Es opcional —la cuenta tambien se puede cobrar despues
 * desde la tarjeta de la visita— asi que ocupa lo justo y no bloquea el registro.
 */
const IngresoPago = ({ montoPago, medioPago, total, onMonto, onMedio }: IngresoPagoProps) => {
    const pagado = montoPago === '' ? 0 : parseFloat(montoPago.toString()) || 0;
    const diferencia = pagado - total;
    const exacto = Math.abs(diferencia) < 0.01;

    return (
        <section className="space-y-2.5">
            <div className="flex items-baseline justify-between">
                <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-[0.2em]">Cobrar ahora</h3>
                <span className="text-[9px] font-black uppercase tracking-widest text-emerald-400">Opcional</span>
            </div>

            <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-400 font-black text-sm">S/</span>
                <input
                    type="number"
                    step="0.10"
                    inputMode="decimal"
                    className="w-full h-12 bg-white border border-emerald-100 rounded-xl pl-10 pr-3 text-emerald-950 font-black tabular-nums placeholder-emerald-200 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all text-sm"
                    placeholder="0.00"
                    value={montoPago}
                    onChange={(e) => onMonto(e.target.value)}
                />
            </div>

            {medioPago === 'Efectivo' && (
                <div className="grid grid-cols-5 gap-1.5">
                    {BILLETES.map(valor => (
                        <button
                            key={valor}
                            type="button"
                            onClick={() => onMonto(valor.toString())}
                            className="h-10 bg-white border border-emerald-100 rounded-lg text-xs font-black text-emerald-700 tabular-nums hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors"
                        >
                            {valor}
                        </button>
                    ))}
                    <button
                        type="button"
                        disabled={total <= 0}
                        onClick={() => onMonto(total.toFixed(2))}
                        className="h-10 bg-emerald-600 text-white rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-emerald-700 disabled:opacity-25 transition-colors"
                    >
                        Exacto
                    </button>
                </div>
            )}

            <div className="grid grid-cols-2 gap-2">
                {['Efectivo', 'Yape'].map(metodo => (
                    <button
                        key={metodo}
                        type="button"
                        aria-pressed={medioPago === metodo}
                        onClick={() => onMedio(metodo)}
                        className={`h-10 rounded-lg border-2 text-[10px] font-black uppercase tracking-widest transition-all ${
                            medioPago === metodo
                                ? 'bg-emerald-600 border-emerald-700 text-white shadow-md shadow-emerald-600/20'
                                : 'bg-white border-emerald-100 text-emerald-600 hover:border-emerald-300'
                        }`}
                    >
                        {metodo}
                    </button>
                ))}
            </div>

            {total > 0 && pagado > 0 && (
                <div className={`px-3 py-2 rounded-xl border-2 flex items-baseline justify-between ${
                    exacto ? 'bg-emerald-50 border-emerald-200'
                        : diferencia > 0 ? 'bg-emerald-100 border-emerald-300'
                            : 'bg-rose-50 border-rose-200'
                }`}>
                    <span className={`text-[9px] font-black uppercase tracking-[0.2em] ${
                        exacto ? 'text-emerald-600' : diferencia > 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}>
                        {exacto ? 'Pago exacto' : diferencia > 0 ? 'Vuelto' : 'Falta'}
                    </span>
                    <span className={`text-base font-black tabular-nums tracking-tight ${
                        exacto ? 'text-emerald-700' : diferencia > 0 ? 'text-emerald-800' : 'text-rose-700'
                    }`}>
                        S/ {Math.abs(diferencia).toFixed(2)}
                    </span>
                </div>
            )}
        </section>
    );
};

export default IngresoPago;
