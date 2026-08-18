import { useCallback, useEffect, useState } from 'react';
import { Loader2, ArrowLeftRight, ArrowDown, ArrowUp } from 'lucide-react';
import api from '../../../api/axios';
import type { MovimientoKardex } from './tipos';

interface Props {
    puedeVerCostos?: boolean;
}

const FILTROS: { id: string; etiqueta: string }[] = [
    { id: '', etiqueta: 'Todo' },
    { id: 'compra', etiqueta: 'Compras' },
    { id: 'venta', etiqueta: 'Ventas' },
    { id: 'consumo', etiqueta: 'Consumos' },
    { id: 'merma', etiqueta: 'Mermas' },
    { id: 'ajuste', etiqueta: 'Ajustes' },
];

const ESTILO_TIPO: Record<string, string> = {
    compra: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    venta: 'bg-sky-50 text-sky-700 border-sky-200',
    consumo: 'bg-sky-50 text-sky-700 border-sky-200',
    merma: 'bg-rose-50 text-rose-700 border-rose-200',
    ajuste: 'bg-amber-50 text-amber-700 border-amber-200',
    devolucion: 'bg-violet-50 text-violet-700 border-violet-200',
    inicial: 'bg-gray-50 text-gray-600 border-gray-200',
};

/**
 * Bitacora de existencias. Es la respuesta a "el sistema dice 12 y en el estante hay 9":
 * cada entrada y cada salida quedan con su fecha, su motivo y quien la hizo.
 *
 * Antes esta pestana mostraba el historial de precios, que sigue existiendo en la pestana
 * "Precios": son dos cosas distintas y compartir un solo espacio las confundia.
 */
const KardexHistorial = ({ puedeVerCostos = false }: Props) => {
    const [movimientos, setMovimientos] = useState<MovimientoKardex[]>([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');
    const [filtro, setFiltro] = useState('');

    const cargar = useCallback(async () => {
        setCargando(true);
        setError('');
        try {
            const res = await api.get(`/inventario/kardex${filtro ? `?tipo=${filtro}` : ''}`);
            setMovimientos(res.data || []);
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo cargar el historial de movimientos.');
        } finally {
            setCargando(false);
        }
    }, [filtro]);

    useEffect(() => { cargar(); }, [cargar]);

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-1.5 bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100 w-max max-w-full overflow-x-auto custom-scrollbar">
                {FILTROS.map((f) => (
                    <button
                        key={f.id || 'todo'}
                        onClick={() => setFiltro(f.id)}
                        aria-pressed={filtro === f.id}
                        className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${
                            filtro === f.id
                                ? 'bg-emerald-600 text-white shadow-md'
                                : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100'
                        }`}
                    >
                        {f.etiqueta}
                    </button>
                ))}
            </div>

            {error && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">{error}</p>
            )}

            {cargando ? (
                <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-emerald-500" size={28} /></div>
            ) : movimientos.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center bg-white border border-dashed border-emerald-200 rounded-[2rem]">
                    <ArrowLeftRight className="text-emerald-300 mb-4" size={40} />
                    <h3 className="text-sm font-black text-emerald-900 uppercase tracking-widest">Todavía no hay movimientos</h3>
                    <p className="text-gray-500 text-xs font-bold mt-2 text-center max-w-sm">
                        Aquí queda registrada cada entrada y cada salida de mercadería desde que se activó el control
                        de existencias.
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-[2rem] border border-emerald-100 overflow-hidden shadow-sm">
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest whitespace-nowrap bg-emerald-50/30">
                                    <th className="px-6 py-5">Fecha</th>
                                    <th className="px-6 py-5">Producto</th>
                                    <th className="px-6 py-5">Tipo</th>
                                    <th className="px-6 py-5 text-center">Cantidad</th>
                                    <th className="px-6 py-5 text-center">Quedó</th>
                                    {puedeVerCostos && <th className="px-6 py-5 text-right">Valor</th>}
                                    <th className="px-6 py-5">Motivo</th>
                                    <th className="px-6 py-5">Registró</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {movimientos.map((m) => {
                                    const entra = m.cantidad > 0;

                                    return (
                                        <tr key={m.id} className="hover:bg-emerald-50/30 transition-colors">
                                            <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-gray-500">
                                                {new Date(m.fecha).toLocaleString('es-PE', {
                                                    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                                                })}
                                            </td>
                                            <td className="px-6 py-4 text-sm font-black text-emerald-950">{m.producto}</td>
                                            <td className="px-6 py-4">
                                                <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border whitespace-nowrap ${ESTILO_TIPO[m.tipo] || ESTILO_TIPO.inicial}`}>
                                                    {m.tipo}
                                                </span>
                                            </td>
                                            {/* Signo explícito: una flecha sola se presta a leerse
                                                al revés (¿sube el stock o sale del almacén?). */}
                                            <td className="px-6 py-4 text-center whitespace-nowrap">
                                                <span className={`inline-flex items-center gap-1 text-base font-black ${entra ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                    {entra ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                                                    {entra ? '+' : '−'}{Math.abs(m.cantidad)}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-center text-sm font-bold text-gray-500">{m.stock_resultante}</td>
                                            {puedeVerCostos && (
                                                <td className="px-6 py-4 text-right text-sm font-bold text-gray-500 whitespace-nowrap">
                                                    {m.costo_unitario === null ? '—' : `S/ ${m.valorizado.toFixed(2)}`}
                                                </td>
                                            )}
                                            <td className="px-6 py-4 text-xs font-bold text-gray-500 max-w-[16rem] truncate" title={m.motivo || ''}>
                                                {m.motivo || '—'}
                                            </td>
                                            <td className="px-6 py-4 text-xs font-bold text-gray-400">{m.usuario}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default KardexHistorial;
