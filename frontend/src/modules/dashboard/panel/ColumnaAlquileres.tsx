import { Shirt } from 'lucide-react';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { AlquilerResumen } from './tipos';

interface Props {
    alquileres: AlquilerResumen[];
}

/** Prendas de alquiler actualmente en manos de clientes vs stock total propio. */
const ColumnaAlquileres = ({ alquileres }: Props) => {
    const enUsoTotal = alquileres.reduce((s, a) => s + (a.alquilados || 0), 0);

    return (
        <ColumnaResumen
            tono="stock"
            icono={<Shirt size={16} />}
            titulo="Alquileres"
            insignia={enUsoTotal > 0 ? `${enUsoTotal} en uso` : undefined}
        >
            {alquileres.length > 0 ? (
                <div className="flex flex-col gap-3">
                    {alquileres.map((a, i) => {
                        const pct = Math.min(100, Math.round((a.alquilados / Math.max(1, a.stock_total)) * 100));
                        return (
                            <div key={i} className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="truncate text-emerald-950">{a.nombre}</span>
                                    <span className="shrink-0 tabular-nums text-sky-700">
                                        {a.alquilados} / {a.stock_total}
                                    </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100/70">
                                    <div
                                        className="h-full rounded-full bg-sky-500 transition-all duration-500"
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <VacioResumen texto="Sin prendas de alquiler" />
            )}
        </ColumnaResumen>
    );
};

export default ColumnaAlquileres;
