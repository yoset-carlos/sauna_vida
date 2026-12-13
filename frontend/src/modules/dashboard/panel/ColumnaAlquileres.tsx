import { Shirt } from 'lucide-react';
import { cx } from '../../../ui';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { AlquilerResumen } from './tipos';

interface Props {
    alquileres: AlquilerResumen[];
}

/** Prendas de alquiler actualmente en manos de clientes vs stock total propio. */
const ColumnaAlquileres = ({ alquileres }: Props) => {
    const enUsoTotal = alquileres.reduce((s, a) => s + (a.alquilados || 0), 0);
    const stockTotal = alquileres.reduce((s, a) => s + (a.stock_total || 0), 0);
    const disponiblesTotal = Math.max(0, stockTotal - enUsoTotal);

    return (
        <ColumnaResumen
            tono="stock"
            icono={<Shirt size={17} />}
            titulo="Alquileres"
            insignia={enUsoTotal > 0 ? `${enUsoTotal} en uso` : 'En ropero'}
            puntoInsignia={enUsoTotal > 0}
            pie={
                alquileres.length > 0 ? (
                    <div className="flex items-center justify-between text-xs">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                            Disponibles ahora
                        </span>
                        <span className="font-black text-sky-700 tabular-nums">
                            {disponiblesTotal} de {stockTotal}
                        </span>
                    </div>
                ) : undefined
            }
        >
            {alquileres.length > 0 ? (
                <div className="flex flex-col gap-3">
                    {alquileres.map((a, i) => {
                        const pct = Math.min(100, Math.round((a.alquilados / Math.max(1, a.stock_total)) * 100));
                        const altaDemanda = pct >= 80;
                        return (
                            <div
                                key={i}
                                style={{ animationDelay: `${Math.min(i, 6) * 35}ms`, animationFillMode: 'backwards' }}
                                className="space-y-1.5 animate-slide-up"
                            >
                                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                                    <span className="truncate text-emerald-950">{a.nombre}</span>
                                    <span className={cx(
                                        'shrink-0 px-2 py-0.5 rounded-md border text-[11px] font-black tabular-nums',
                                        altaDemanda
                                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                                            : 'bg-sky-50 border-sky-200 text-sky-700',
                                    )}>
                                        {a.alquilados} / {a.stock_total}
                                    </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100/80">
                                    <div
                                        className={cx(
                                            'h-full rounded-full transition-all duration-500',
                                            altaDemanda ? 'bg-amber-500' : 'bg-sky-500',
                                        )}
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <VacioResumen
                    tono="stock"
                    icono={<Shirt size={20} />}
                    texto="Sin prendas registradas"
                    subtexto="Las toallas, batas y sandalias de alquiler se monitorean aquí."
                />
            )}
        </ColumnaResumen>
    );
};

export default ColumnaAlquileres;
