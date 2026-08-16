import { useRef } from 'react';
import { Search, Package, Zap, Plus, Minus, Trash2 } from 'lucide-react';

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
 * Es opcional: la mayoria de ingresos no pasan por aqui, por eso ocupa poco
 * y los servicios mas usados estan a un solo toque.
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
                <Package size={13} className="text-emerald-500" />
                Consumos
            </h3>

            <div className="relative group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors" size={15} />
                <input
                    ref={buscadorRef}
                    type="text"
                    placeholder="Buscar producto o servicio..."
                    className="w-full h-11 bg-white border border-emerald-100 rounded-xl pl-10 pr-3 text-emerald-950 font-bold placeholder-emerald-300 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all text-xs"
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
                <div className="bg-white border border-emerald-100 rounded-xl shadow-lg max-h-[170px] overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
                    {filtrados.length === 0 ? (
                        <p className="p-3 text-center text-[10px] font-black uppercase tracking-widest text-emerald-300">
                            Nada coincide con “{busqueda}”
                        </p>
                    ) : (
                        filtrados.map(item => (
                            <button
                                key={`${item.tipo}-${item.id}`}
                                type="button"
                                onClick={() => {
                                    onAgregar(item);
                                    onBuscar('');
                                    buscadorRef.current?.focus();
                                }}
                                className="w-full flex items-center justify-between gap-2 p-2 hover:bg-emerald-50 rounded-lg transition-colors text-left"
                            >
                                <span className="flex items-center gap-2 min-w-0">
                                    {item.tipo === 'servicio'
                                        ? <Zap size={12} className="text-emerald-500 shrink-0" />
                                        : <Package size={12} className="text-emerald-600 shrink-0" />}
                                    <span className="text-[11px] font-bold text-emerald-950 truncate">{item.nombre}</span>
                                </span>
                                <span className="text-[10px] font-black text-emerald-600 tabular-nums shrink-0">
                                    S/ {parseFloat(item.precio).toFixed(2)}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            )}

            <div className="flex flex-wrap gap-1.5">
                {frecuentes.map(servicio => (
                    <button
                        key={servicio.id}
                        type="button"
                        onClick={() => onAgregar(servicio)}
                        className="h-9 px-3 bg-white hover:bg-emerald-600 hover:text-white border border-emerald-100 hover:border-emerald-600 rounded-lg text-[10px] font-black text-emerald-700 transition-colors"
                    >
                        + {servicio.nombre}
                    </button>
                ))}
            </div>

            {consumos.length > 0 && (
                <ul className="space-y-1.5">
                    {consumos.map((item, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border border-emerald-100">
                            <div className="min-w-0">
                                <p className="text-[11px] font-bold text-emerald-950 truncate">{item.nombre}</p>
                                <p className="text-[10px] font-black text-emerald-500 tabular-nums">
                                    S/ {(parseFloat(item.precio) * item.cantidad).toFixed(2)}
                                </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <div className="flex items-center bg-emerald-50 rounded-lg border border-emerald-100">
                                    <button
                                        type="button"
                                        aria-label={`Quitar uno de ${item.nombre}`}
                                        onClick={() => onCambiarCantidad(item, -1)}
                                        className="w-8 h-8 flex items-center justify-center text-emerald-500 hover:text-emerald-700 rounded-lg transition-colors"
                                    >
                                        <Minus size={13} />
                                    </button>
                                    <span className="text-xs font-black text-emerald-950 w-5 text-center tabular-nums">{item.cantidad}</span>
                                    <button
                                        type="button"
                                        aria-label={`Agregar uno de ${item.nombre}`}
                                        onClick={() => onCambiarCantidad(item, 1)}
                                        className="w-8 h-8 flex items-center justify-center text-emerald-500 hover:text-emerald-700 rounded-lg transition-colors"
                                    >
                                        <Plus size={13} />
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    aria-label={`Quitar ${item.nombre}`}
                                    onClick={() => onQuitar(item)}
                                    className="w-9 h-9 flex items-center justify-center text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
};

export default IngresoConsumos;
