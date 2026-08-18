import { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Loader2, History, X } from 'lucide-react';
import api from '../../../api/axios';
import type { ItemInventario } from './tipos';

interface Cambio {
    id: number;
    precio_anterior: string;
    precio_nuevo: string;
    created_at: string;
    user?: { name: string };
}

const HistorialPreciosModal = ({ item, onCerrar }: { item: ItemInventario; onCerrar: () => void }) => {
    const [cambios, setCambios] = useState<Cambio[]>([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const cargar = async () => {
            try {
                const res = await api.get(`/inventario/historial/${item.id}?tipo=${item.tipo}`);
                setCambios(res.data);
            } catch (e) {
                setError('No se pudo cargar el historial.');
            } finally {
                setCargando(false);
            }
        };
        cargar();
    }, [item]);

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-2xl bg-white border border-emerald-100 rounded-[2rem] p-8 space-y-6 animate-in zoom-in-95 shadow-2xl">
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                            <History size={22} />
                        </div>
                        <div>
                            <h3 className="text-2xl font-black text-emerald-950 tracking-tight">
                                Historial de <span className="text-emerald-500 italic">precios.</span>
                            </h3>
                            <p className="text-gray-500 text-xs font-bold mt-1">{item.nombre}</p>
                        </div>
                    </div>
                    <button
                        onClick={onCerrar}
                        className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-gray-400 hover:text-emerald-900 transition-all shrink-0"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                    {cargando ? (
                        <div className="py-20 text-center"><Loader2 className="animate-spin mx-auto text-emerald-500" size={28} /></div>
                    ) : error ? (
                        <p className="py-12 text-center text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl">{error}</p>
                    ) : cambios.length === 0 ? (
                        <p className="py-16 text-center text-[10px] font-black uppercase text-gray-400 tracking-widest bg-emerald-50/40 border border-dashed border-emerald-200 rounded-2xl">
                            Todavía no hay cambios de precio
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {cambios.map((c) => {
                                const inicial = Number(c.precio_anterior) === Number(c.precio_nuevo);
                                return (
                                    <div key={c.id} className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-100 flex items-center justify-between gap-4">
                                        <div className="space-y-1">
                                            <p className="text-xs font-black text-emerald-950">
                                                {new Date(c.created_at).toLocaleString('es-PE', {
                                                    day: '2-digit', month: '2-digit', year: 'numeric',
                                                    hour: '2-digit', minute: '2-digit',
                                                })}
                                            </p>
                                            <div className="flex items-center gap-2">
                                                <span className="w-6 h-6 rounded-full bg-white border border-emerald-100 flex items-center justify-center text-[9px] font-black text-emerald-700">
                                                    {c.user?.name?.[0]?.toUpperCase() || 'S'}
                                                </span>
                                                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                                                    {c.user?.name || 'Sistema'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 text-right whitespace-nowrap">
                                            {inicial ? (
                                                <span className="px-2 py-1 rounded-lg bg-white text-gray-500 font-black text-[9px] uppercase tracking-widest border border-emerald-100">
                                                    Precio inicial
                                                </span>
                                            ) : (
                                                <span className="text-sm font-black text-gray-400 line-through">
                                                    S/ {Number(c.precio_anterior).toFixed(2)}
                                                </span>
                                            )}
                                            <span className="text-xl font-black text-emerald-950">
                                                S/ {Number(c.precio_nuevo).toFixed(2)}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <button
                    onClick={onCerrar}
                    className="w-full h-12 bg-emerald-50 border border-emerald-100 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-500 hover:text-emerald-900 hover:bg-emerald-100 transition-all"
                >
                    Cerrar
                </button>
            </div>
        </div>,
        document.body
    );
};

export default HistorialPreciosModal;
