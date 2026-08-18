import { useState, useEffect } from 'react';
import { Loader2, History } from 'lucide-react';
import api from '../../../api/axios';

interface Movimiento {
    id: number;
    item_nombre: string;
    target_type: string;
    precio_anterior: string;
    precio_nuevo: string;
    created_at: string;
    user?: { name: string };
}

/** Pestaña "Movimientos": la bitacora de cambios de precio de todo el catalogo. */
const MovimientosHistorial = () => {
    const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const cargar = async () => {
            try {
                const res = await api.get('/inventario/historial');
                setMovimientos(res.data);
            } catch (e) {
                setError('No se pudo cargar el historial. Revisa la conexión.');
            } finally {
                setCargando(false);
            }
        };
        cargar();
    }, []);

    if (cargando) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
                <Loader2 className="animate-spin text-emerald-500" size={32} />
                <p className="text-emerald-700 font-black text-[10px] tracking-widest uppercase">Cargando historial…</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="py-16 text-center bg-rose-50 border border-rose-200 rounded-[2rem]">
                <p className="text-sm font-black text-rose-700">{error}</p>
            </div>
        );
    }

    if (movimientos.length === 0) {
        return (
            <div className="py-20 flex flex-col items-center justify-center bg-white border border-dashed border-emerald-200 rounded-[2rem]">
                <History className="text-emerald-300 mb-4" size={40} />
                <h3 className="text-sm font-black text-emerald-900 uppercase tracking-widest">Todavía no hay movimientos</h3>
                <p className="text-gray-500 text-xs font-bold mt-2">Aquí aparecerán los cambios de precio del catálogo.</p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-[2rem] border border-emerald-100 overflow-hidden shadow-sm">
            <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest whitespace-nowrap bg-emerald-50/30">
                            <th className="px-6 py-5">Ítem</th>
                            <th className="px-6 py-5">Tipo</th>
                            <th className="px-6 py-5">Fecha</th>
                            <th className="px-6 py-5">Usuario</th>
                            <th className="px-6 py-5 text-right">Precio anterior</th>
                            <th className="px-6 py-5 text-right">Precio nuevo</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {movimientos.map((m) => {
                            const inicial = Number(m.precio_anterior) === Number(m.precio_nuevo);
                            return (
                                <tr key={m.id} className="hover:bg-emerald-50/30 transition-colors">
                                    <td className="px-6 py-4">
                                        <span className="text-sm font-black text-emerald-950">{m.item_nombre}</span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border whitespace-nowrap ${
                                            m.target_type === 'servicio'
                                                ? 'bg-violet-50 text-violet-700 border-violet-200'
                                                : 'bg-sky-50 text-sky-700 border-sky-200'
                                        }`}>
                                            {m.target_type}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-sm font-bold text-gray-600 whitespace-nowrap">
                                        {new Date(m.created_at).toLocaleString('es-PE', {
                                            day: '2-digit', month: '2-digit', year: 'numeric',
                                            hour: '2-digit', minute: '2-digit',
                                        })}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <span className="w-7 h-7 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[10px] font-black text-emerald-700">
                                                {m.user?.name?.[0]?.toUpperCase() || 'S'}
                                            </span>
                                            <span className="text-xs font-bold text-gray-600">{m.user?.name || 'Sistema'}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right whitespace-nowrap">
                                        {inicial ? (
                                            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Precio inicial</span>
                                        ) : (
                                            <span className="text-sm font-black text-gray-400 line-through">
                                                S/ {Number(m.precio_anterior).toFixed(2)}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right whitespace-nowrap">
                                        <span className="text-base font-black text-emerald-950">
                                            S/ {Number(m.precio_nuevo).toFixed(2)}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default MovimientosHistorial;
