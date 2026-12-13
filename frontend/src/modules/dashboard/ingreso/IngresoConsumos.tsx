import { useRef } from 'react';
import { Search, Package, Zap, Plus, Minus, Trash2, ShoppingBag } from 'lucide-react';
import { cx } from '../../../ui';

export interface Item {
    id: number;
    nombre: string;
    precio: string;
    tipo: 'producto' | 'servicio';
    stock?: number;
    categoria?: string;
    requiere_preparacion?: boolean;
}

interface IngresoConsumosProps {
    items: Item[];
    consumos: any[];
    busqueda: string;
    onBuscar: (valor: string) => void;
    onAgregar: (item: Item) => void;
    onCambiarCantidad: (item: any, delta: number) => void;
    onQuitar: (item: any) => void;
}

/**
 * Consumos que el cliente se lleva al entrar (bebida, ducha extra...).
 * Diferencia productos (ambar) de servicios (violeta) siguiendo `tokens.ts`,
 * para que el cajero distinga al instante el tipo de cargo.
 */
const IngresoConsumos = ({ items, consumos, busqueda, onBuscar, onAgregar, onCambiarCantidad, onQuitar }: IngresoConsumosProps) => {
    const buscadorRef = useRef<HTMLInputElement>(null);

    const filtrados = items.filter(item =>
        (item.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
            item.categoria?.toLowerCase().includes(busqueda.toLowerCase())) &&
        !item.nombre.toLowerCase().includes('multa')
    );

    const frecuentes = items
        .filter(i => i.tipo === 'servicio' && !i.nombre.toLowerCase().includes('multa'))
        .slice(0, 4);

    return (
        <section className="space-y-2.5">
            <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-[0.2em] flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-violet-50 border border-violet-200 text-violet-600 flex items-center justify-center">
                    <ShoppingBag size={13} aria-hidden="true" />
                </span>
                Consumos
            </h3>

            <div className="relative group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-violet-600 transition-colors" size={15} />
                <input
                    ref={buscadorRef}
                    type="text"
                    placeholder="Buscar producto o servicio..."
                    className="w-full h-11 bg-white border border-gray-200 rounded-xl pl-10 pr-3 text-emerald-950 font-bold placeholder:text-gray-400 focus:outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 transition-all text-xs"
                    value={busqueda}
                    onChange={(e) => onBuscar(e.target.value)}
                    onKeyDown={(e) => {
                        // Enter agrega el primer resultado. Nunca envia el formulario:
                        // sin este preventDefault, buscar una gaseosa registraria el ingreso.
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            if (busqueda && filtrados.length > 0) {
                                onAgregar(filtrados[0]);
                                onBuscar('');
                            }
                        }
                    }}
                />
            </div>

            {busqueda && (
                <div className="bg-white border border-gray-200 rounded-xl shadow-lg max-h-[170px] overflow-y-auto custom-scrollbar p-1.5 space-y-0.5 animate-zoom-in">
                    {filtrados.length === 0 ? (
                        <p className="p-3 text-center text-[10px] font-black uppercase tracking-widest text-gray-400">
                            Nada coincide con “{busqueda}”
                        </p>
                    ) : (
                        filtrados.map(item => {
                            const esServicio = item.tipo === 'servicio';
                            return (
                                <button
                                    key={`${item.tipo}-${item.id}`}
                                    type="button"
                                    onClick={() => {
                                        onAgregar(item);
                                        onBuscar('');
                                        buscadorRef.current?.focus();
                                    }}
                                    className={cx(
                                        'w-full flex items-center justify-between gap-2 p-2 rounded-lg transition-colors text-left',
                                        esServicio ? 'hover:bg-violet-50' : 'hover:bg-amber-50',
                                    )}
                                >
                                    <span className="flex items-center gap-2 min-w-0">
                                        <span className={cx(
                                            'w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border',
                                            esServicio
                                                ? 'bg-violet-50 border-violet-200 text-violet-600'
                                                : 'bg-amber-50 border-amber-200 text-amber-600',
                                        )}>
                                            {esServicio ? <Zap size={12} /> : <Package size={12} />}
                                        </span>
                                        <span className="text-[11px] font-bold text-emerald-950 truncate">{item.nombre}</span>
                                    </span>
                                    <span className={cx(
                                        'text-[10px] font-black tabular-nums shrink-0',
                                        esServicio ? 'text-violet-600' : 'text-amber-600',
                                    )}>
                                        S/ {parseFloat(item.precio).toFixed(2)}
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>
            )}

            <div className="flex flex-wrap gap-1.5">
                {frecuentes.map(servicio => (
                    <button
                        key={servicio.id}
                        type="button"
                        onClick={() => onAgregar(servicio)}
                        className="h-9 px-3 bg-white hover:bg-violet-600 hover:text-white border border-violet-200 hover:border-violet-600 rounded-lg text-[10px] font-black text-violet-700 transition-colors flex items-center gap-1.5 active:scale-95"
                    >
                        <Zap size={11} aria-hidden="true" />
                        <span>{servicio.nombre}</span>
                    </button>
                ))}
            </div>

            {consumos.length > 0 && (
                <ul className="space-y-1.5">
                    {consumos.map((item, idx) => {
                        const esServicio = item.tipo === 'servicio';
                        return (
                            <li
                                key={idx}
                                className={cx(
                                    'flex items-center justify-between gap-2 bg-white p-2 rounded-xl border animate-slide-up',
                                    esServicio ? 'border-violet-200/80' : 'border-amber-200/80',
                                )}
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className={cx(
                                        'w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border',
                                        esServicio
                                            ? 'bg-violet-50 border-violet-200 text-violet-600'
                                            : 'bg-amber-50 border-amber-200 text-amber-600',
                                    )}>
                                        {esServicio ? <Zap size={11} /> : <Package size={11} />}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-bold text-emerald-950 truncate">{item.nombre}</p>
                                        <p className={cx(
                                            'text-[10px] font-black tabular-nums',
                                            esServicio ? 'text-violet-600' : 'text-amber-600',
                                        )}>
                                            S/ {(parseFloat(item.precio) * item.cantidad).toFixed(2)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <div className="flex items-center bg-gray-50 rounded-lg border border-gray-200">
                                        <button
                                            type="button"
                                            aria-label={`Quitar uno de ${item.nombre}`}
                                            onClick={() => onCambiarCantidad(item, -1)}
                                            className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-emerald-700 rounded-lg transition-colors"
                                        >
                                            <Minus size={13} />
                                        </button>
                                        <span className="text-xs font-black text-emerald-950 w-5 text-center tabular-nums">{item.cantidad}</span>
                                        <button
                                            type="button"
                                            aria-label={`Agregar uno de ${item.nombre}`}
                                            onClick={() => onCambiarCantidad(item, 1)}
                                            className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-emerald-700 rounded-lg transition-colors"
                                        >
                                            <Plus size={13} />
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        aria-label={`Quitar ${item.nombre}`}
                                        onClick={() => onQuitar(item)}
                                        className="w-9 h-9 flex items-center justify-center text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
};

export default IngresoConsumos;
