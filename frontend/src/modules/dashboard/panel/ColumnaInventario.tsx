import { AlertTriangle, CheckCircle2, Package, ArrowUpRight } from 'lucide-react';
import { Insignia } from '../../../ui';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { AlertaStock } from './tipos';

/**
 * Productos bajo el mínimo. Verde mientras no falte nada, rosa apenas hay stock
 * crítico: el color es el aviso inmediato para reposición.
 */

interface Props {
    alertas: AlertaStock[];
    onIrInventario?: () => void;
}

const ColumnaInventario = ({ alertas, onIrInventario }: Props) => {
    const hayStockCritico = alertas.length > 0;

    return (
        <ColumnaResumen
            tono={hayStockCritico ? 'eliminar' : 'crear'}
            icono={hayStockCritico ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
            titulo="Inventario"
            insignia={hayStockCritico ? `${alertas.length} bajo mínimo` : 'Stock OK'}
            puntoInsignia={hayStockCritico}
            pie={
                onIrInventario ? (
                    <button
                        type="button"
                        onClick={onIrInventario}
                        className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-gray-600 hover:text-emerald-700 transition-colors"
                    >
                        <span>{hayStockCritico ? 'Revisar y reponer stock' : 'Abrir catálogo de inventario'}</span>
                        <ArrowUpRight size={13} />
                    </button>
                ) : undefined
            }
        >
            {hayStockCritico ? (
                <div className="flex flex-col gap-2">
                    {alertas.map((item, i) => {
                        const agotado = Number(item.stock_actual) <= 0;
                        return (
                            <div
                                key={item.id}
                                style={{ animationDelay: `${Math.min(i, 6) * 35}ms`, animationFillMode: 'backwards' }}
                                className="p-2.5 rounded-2xl border border-rose-200/80 flex items-center gap-2.5 bg-white/90 hover:bg-rose-50/70 transition-colors animate-slide-up"
                            >
                                <div className="w-8 h-8 rounded-xl bg-rose-50 flex items-center justify-center shrink-0 border border-rose-200 text-rose-600">
                                    <Package size={14} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-emerald-950 truncate">{item.nombre}</p>
                                    {item.stock_minimo !== undefined && (
                                        <p className="text-[10px] font-medium text-gray-500 tabular-nums">
                                            Mínimo: {item.stock_minimo}
                                        </p>
                                    )}
                                </div>
                                <Insignia
                                    tono="eliminar"
                                    tamano="sm"
                                    clase="shrink-0 tabular-nums normal-case tracking-normal"
                                >
                                    {agotado ? 'Agotado' : `Quedan ${item.stock_actual}`}
                                </Insignia>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <VacioResumen
                    tono="crear"
                    icono={<CheckCircle2 size={22} />}
                    texto="Stock saludable"
                    subtexto="Ningún producto se encuentra por debajo del stock mínimo."
                />
            )}
        </ColumnaResumen>
    );
};

export default ColumnaInventario;
