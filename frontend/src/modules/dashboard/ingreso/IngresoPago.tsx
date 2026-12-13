import { Banknote, Smartphone, Wallet } from 'lucide-react';
import { Insignia, cx } from '../../../ui';

interface IngresoPagoProps {
    montoPago: number | string;
    medioPago: string;
    total: number;
    onMonto: (valor: string) => void;
    onMedio: (medio: string) => void;
}

const BILLETES = [10, 20, 50, 100];

/**
 * Cobro por adelantado. Distingue visualmente Efectivo (verde) de Yape (violeta),
 * billetes rapidos (sky/neutro) y vuelto (sky) frente a pago exacto (verde) o falta (rose).
 */
const IngresoPago = ({ montoPago, medioPago, total, onMonto, onMedio }: IngresoPagoProps) => {
    const pagado = montoPago === '' ? 0 : parseFloat(montoPago.toString()) || 0;
    const diferencia = pagado - total;
    const exacto = Math.abs(diferencia) < 0.01;

    return (
        <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-[0.2em] flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center">
                        <Wallet size={13} aria-hidden="true" />
                    </span>
                    Cobrar ahora
                </h3>
                <Insignia tono="neutro" tamano="sm">Opcional</Insignia>
            </div>

            <div className="relative group">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sky-500 font-black text-sm">S/</span>
                <input
                    type="number"
                    step="0.10"
                    inputMode="decimal"
                    className="w-full h-12 bg-white border border-gray-200 rounded-xl pl-10 pr-3 text-emerald-950 font-black tabular-nums placeholder:text-gray-300 focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm"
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
                            className="h-10 bg-white border border-gray-200 rounded-lg text-xs font-black text-gray-700 tabular-nums hover:bg-sky-600 hover:text-white hover:border-sky-600 transition-colors active:scale-95"
                        >
                            {valor}
                        </button>
                    ))}
                    <button
                        type="button"
                        disabled={total <= 0}
                        onClick={() => onMonto(total.toFixed(2))}
                        className="h-10 bg-sky-600 text-white rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-sky-700 disabled:opacity-25 transition-colors active:scale-95"
                    >
                        Exacto
                    </button>
                </div>
            )}

            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    aria-pressed={medioPago === 'Efectivo'}
                    onClick={() => onMedio('Efectivo')}
                    className={cx(
                        'h-10 rounded-lg border-2 text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 active:scale-95',
                        medioPago === 'Efectivo'
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-md shadow-emerald-600/20'
                            : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50',
                    )}
                >
                    <Banknote size={14} aria-hidden="true" />
                    <span>Efectivo</span>
                </button>

                <button
                    type="button"
                    aria-pressed={medioPago === 'Yape'}
                    onClick={() => onMedio('Yape')}
                    className={cx(
                        'h-10 rounded-lg border-2 text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-1.5 active:scale-95',
                        medioPago === 'Yape'
                            ? 'bg-violet-600 border-violet-700 text-white shadow-md shadow-violet-600/20'
                            : 'bg-white border-violet-200 text-violet-700 hover:bg-violet-50',
                    )}
                >
                    <Smartphone size={14} aria-hidden="true" />
                    <span>Yape</span>
                </button>
            </div>

            {total > 0 && pagado > 0 && (
                <div className={cx(
                    'px-3 py-2 rounded-xl border-2 flex items-baseline justify-between animate-fade-in',
                    exacto
                        ? 'bg-emerald-50 border-emerald-200'
                        : diferencia > 0
                            ? 'bg-sky-50 border-sky-200'
                            : 'bg-rose-50 border-rose-200',
                )}>
                    <span className={cx(
                        'text-[9px] font-black uppercase tracking-[0.2em]',
                        exacto ? 'text-emerald-700' : diferencia > 0 ? 'text-sky-700' : 'text-rose-700',
                    )}>
                        {exacto ? 'Pago exacto' : diferencia > 0 ? 'Vuelto' : 'Falta'}
                    </span>
                    <span className={cx(
                        'text-base font-black tabular-nums tracking-tight',
                        exacto ? 'text-emerald-700' : diferencia > 0 ? 'text-sky-700' : 'text-rose-700',
                    )}>
                        S/ {Math.abs(diferencia).toFixed(2)}
                    </span>
                </div>
            )}
        </section>
    );
};

export default IngresoPago;
