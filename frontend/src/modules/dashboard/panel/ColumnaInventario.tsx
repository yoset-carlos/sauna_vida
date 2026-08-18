import { AlertTriangle, CheckCircle2, Package } from 'lucide-react';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { AlertaStock } from './tipos';

/**
 * Productos bajo el mínimo. Verde mientras no falte nada, rosa apenas hay stock
 * crítico: el color es el aviso, no hace falta leer la lista para saber si hay algo.
 */

interface Props {
    alertas: AlertaStock[];
}

const ColumnaInventario = ({ alertas }: Props) => {
    const hayStockCritico = alertas.length > 0;

    return (
        <ColumnaResumen
            tono={hayStockCritico ? 'eliminar' : 'crear'}
            icono={<AlertTriangle size={16} />}
            titulo="Inventario"
            insignia={hayStockCritico ? `${alertas.length} bajo mínimo` : undefined}
        >
            {hayStockCritico ? (
                <div className="flex flex-col gap-2">
                    {alertas.map((item) => (
                        <div key={item.id} className="p-2.5 rounded-xl border border-rose-100 flex items-center gap-3 bg-rose-50/60">
                            <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shrink-0 border border-rose-200">
                                <Package className="text-rose-500" size={14} />
                            </div>
                            <div className="overflow-hidden min-w-0 flex-1">
                                <p className="text-[11px] font-black text-emerald-950 truncate">{item.nombre}</p>
                            </div>
                            <span className="shrink-0 text-[10px] font-black uppercase tracking-widest text-rose-600">
                                Quedan {item.stock_actual}
                            </span>
                        </div>
                    ))}
                </div>
            ) : (
                <VacioResumen texto="Todo lo demás en orden" icono={<CheckCircle2 size={24} strokeWidth={1.5} />} />
            )}
        </ColumnaResumen>
    );
};

export default ColumnaInventario;
