import { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { Loader2, HelpCircle, CheckCircle2 } from 'lucide-react';
import api from '../../../api/axios';
import { soles } from './tipos';

interface ProductoSinCosto {
    id: number;
    nombre: string;
    categoria: string | null;
    precio: number;
    stock_actual: number;
    /** Ropero: se costea por lo que cuesta comprarlo, no por la tarifa de prestamo. */
    es_alquiler: boolean;
}

interface Props {
    onCerrar: () => void;
    onExito: () => void;
}

/**
 * Carga inicial de costos.
 *
 * Los productos que ya existian cuando se puso en marcha el control de costos no tienen
 * cuanto costaron, y hasta que lo tengan el sistema los reporta como "sin costo" en vez de
 * suponer que son gratis. Esta pantalla existe para no tener que esperar a que cada
 * producto rote una vez para empezar a ver la ganancia real.
 */
const CostosPendientesModal = ({ onCerrar, onExito }: Props) => {
    const [productos, setProductos] = useState<ProductoSinCosto[]>([]);
    const [costos, setCostos] = useState<Record<number, string>>({});
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const cargar = async () => {
            try {
                const res = await api.get('/inventario/costos-pendientes');
                setProductos(res.data || []);
            } catch (e: any) {
                setError(e.response?.data?.message || 'No se pudo cargar la lista.');
            } finally {
                setCargando(false);
            }
        };
        cargar();
    }, []);

    const llenos = Object.entries(costos).filter(([, v]) => v !== '' && Number.isFinite(parseFloat(v)));

    const guardar = async () => {
        if (llenos.length === 0) {
            setError('Escribe al menos un costo antes de guardar.');
            return;
        }

        setGuardando(true);
        setError('');
        try {
            await api.post('/inventario/costos-pendientes', {
                costos: llenos.map(([id, valor]) => ({
                    producto_id: Number(id),
                    costo_unitario: parseFloat(valor),
                })),
            });
            onExito();
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudieron guardar los costos.');
        } finally {
            setGuardando(false);
        }
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-3xl bg-white border border-emerald-100 rounded-[2rem] animate-in zoom-in-95 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
                <div className="px-8 pt-8 pb-5 border-b border-emerald-100">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                            <HelpCircle size={22} />
                        </div>
                        <div>
                            <h3 className="text-2xl font-black text-emerald-950 tracking-tight">
                                Costos que <span className="text-amber-500 italic">faltan.</span>
                            </h3>
                            <p className="text-gray-500 text-xs font-bold mt-0.5">
                                Escribe cuánto te cuesta cada unidad. Mientras falte uno, la ganancia del reporte sale
                                más alta de lo real. En las toallas, sandalias y shorts pon lo que te costó comprarlos,
                                no lo que cobras por prestarlos.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar px-8 py-6">
                    {cargando ? (
                        <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-emerald-500" size={28} /></div>
                    ) : productos.length === 0 ? (
                        <div className="py-16 flex flex-col items-center justify-center">
                            <CheckCircle2 className="text-emerald-400 mb-4" size={40} />
                            <h4 className="text-sm font-black text-emerald-900 uppercase tracking-widest">Todo costeado</h4>
                            <p className="text-gray-500 text-xs font-bold mt-2">Cada producto ya tiene su costo. La ganancia que ves es real.</p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest bg-emerald-50/30">
                                    <th className="px-4 py-4">Producto</th>
                                    <th className="px-4 py-4 text-center">Stock</th>
                                    <th className="px-4 py-4 text-right">Precio</th>
                                    <th className="px-4 py-4 text-right w-40">Costo por unidad</th>
                                    <th className="px-4 py-4 text-right">Ganancia</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {productos.map((p) => {
                                    const valor = costos[p.id] ?? '';
                                    const costo = parseFloat(valor);
                                    // Un alquiler no se vende: precio - costo no seria su ganancia.
                                    const margen = !p.es_alquiler && Number.isFinite(costo)
                                        ? p.precio - costo
                                        : null;

                                    return (
                                        <tr key={p.id} className="hover:bg-emerald-50/30 transition-colors">
                                            <td className="px-4 py-3">
                                                <p className="text-sm font-black text-emerald-950">{p.nombre}</p>
                                                {p.es_alquiler ? (
                                                    <p className="text-[10px] font-black uppercase tracking-widest text-sky-600 mt-0.5">
                                                        Alquiler · lo que cuesta comprar la prenda
                                                    </p>
                                                ) : (
                                                    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-0.5">
                                                        {p.categoria || 'General'}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center text-sm font-bold text-gray-500">{p.stock_actual}</td>
                                            <td className="px-4 py-3 text-right text-sm font-bold text-emerald-950">{soles(p.precio)}</td>
                                            <td className="px-4 py-3">
                                                <input
                                                    type="number" step="0.10" min="0" value={valor}
                                                    onChange={(e) => { setCostos({ ...costos, [p.id]: e.target.value }); setError(''); }}
                                                    placeholder="0.00"
                                                    className="w-full h-11 bg-white border border-emerald-200 rounded-xl px-3 text-sm font-black text-right text-emerald-950 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all"
                                                />
                                            </td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                {margen === null ? (
                                                    <span
                                                        className="text-sm font-bold text-gray-300"
                                                        title={p.es_alquiler
                                                            ? 'Un alquiler no se vende: el costo sirve para valorizar el ropero, no para calcular margen'
                                                            : undefined}
                                                    >
                                                        —
                                                    </span>
                                                ) : (
                                                    <span className={`text-sm font-black ${margen < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                                        {soles(margen)}
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}

                    {error && (
                        <p className="mt-4 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">{error}</p>
                    )}
                </div>

                <div className="px-8 py-5 border-t border-emerald-100 bg-emerald-50/30 flex items-center justify-between gap-4">
                    <p className="text-[11px] font-bold text-gray-500">
                        {llenos.length > 0
                            ? `${llenos.length} de ${productos.length} listos para guardar`
                            : 'Puedes llenar solo algunos y volver después.'}
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            type="button" onClick={onCerrar}
                            className="h-12 px-6 text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-emerald-900 transition-all"
                        >
                            Cerrar
                        </button>
                        {productos.length > 0 && (
                            <button
                                type="button" onClick={guardar} disabled={guardando || llenos.length === 0}
                                className="h-14 px-8 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] uppercase tracking-widest rounded-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {guardando ? <Loader2 className="animate-spin" size={18} /> : 'Guardar costos'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default CostosPendientesModal;
