import { useCallback, useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { Loader2, TrendingUp, AlertTriangle, PackageMinus } from 'lucide-react';
import api from '../../../api/axios';

interface LineaProducto {
    producto_id: number;
    producto: string;
    categoria: string;
    unidades: number;
    ingresos: number;
    costo: number;
    utilidad: number;
    margen_pct: number;
    sin_costo: boolean;
}

interface Merma {
    fecha: string;
    producto: string;
    tipo: string;
    motivo: string;
    cantidad: number;
    costo_total: number;
    usuario: string;
}

export interface ReporteGanancias {
    resumen: {
        ingresos_productos: number;
        costo_productos: number;
        utilidad_bruta: number;
        margen_pct: number;
        ingresos_servicios: number;
        otros_ingresos: number;
        mermas_valorizadas: number;
        gastos_operativos: number;
        utilidad_neta: number;
        productos_sin_costo: number;
        unidades_sin_costo: number;
    };
    por_producto: LineaProducto[];
    por_categoria: { categoria: string; unidades: number; ingresos: number; costo: number; utilidad: number; margen_pct: number }[];
    serie_diaria: { fecha: string; ingresos: number; costo: number; utilidad: number }[];
    mermas: Merma[];
}

interface Props {
    desde: string;
    hasta: string;
    onIrACostos?: () => void;
}

const soles = (v: number) =>
    `S/ ${Number(v ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Utilidad real del periodo.
 *
 * Antes el unico "margen" del sistema era el 40% fijo que ReporteController aplicaba sobre
 * los ingresos: un numero que no dependia de ningun dato. Aqui todo sale del costo
 * congelado en cada venta, y cuando falta ese dato se dice, en vez de rellenarlo con cero
 * y presentar el precio entero como ganancia.
 */
const GananciasPanel = ({ desde, hasta, onIrACostos }: Props) => {
    const [datos, setDatos] = useState<ReporteGanancias | null>(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');

    const cargar = useCallback(async () => {
        setCargando(true);
        setError('');
        try {
            const res = await api.get(`/reportes/ganancias?desde=${desde}&hasta=${hasta}`);
            setDatos(res.data);
        } catch (e: any) {
            setError(
                e.response?.status === 403
                    ? 'Solo el administrador puede ver la ganancia del negocio.'
                    : e.response?.data?.message || 'No se pudo cargar el reporte de ganancias.'
            );
        } finally {
            setCargando(false);
        }
    }, [desde, hasta]);

    useEffect(() => { cargar(); }, [cargar]);

    if (cargando) {
        return (
            <div className="py-20 flex justify-center bg-white rounded-[2rem] border border-emerald-100">
                <Loader2 className="animate-spin text-emerald-500" size={28} />
            </div>
        );
    }

    if (error) {
        return (
            <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-5 py-4">{error}</p>
        );
    }

    if (!datos) return null;

    const r = datos.resumen;
    const serie = datos.serie_diaria.map((d) => ({
        ...d,
        etiqueta: new Date(`${d.fecha}T12:00:00`).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' }),
    }));

    return (
        <div className="space-y-5">
            {/* Si faltan costos, la ganancia sale mas alta que la real. Es lo primero que
                se lee, antes que cualquier numero, para que nadie tome una decision con un
                dato incompleto creyendolo completo. */}
            {r.productos_sin_costo > 0 && (
                <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
                    <AlertTriangle className="text-amber-600 shrink-0" size={20} />
                    <p className="text-xs font-bold text-amber-900 flex-1 min-w-[15rem]">
                        Hay {r.productos_sin_costo} {r.productos_sin_costo === 1 ? 'producto' : 'productos'} sin costo
                        cargado ({r.unidades_sin_costo === 1
                            ? '1 unidad vendida'
                            : `${r.unidades_sin_costo} unidades vendidas`} en este período). Mientras falten, la
                        ganancia que ves aquí es más alta que la real.
                    </p>
                    {onIrACostos && (
                        <button
                            onClick={onIrACostos}
                            className="h-11 px-5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-[10px] uppercase tracking-widest transition-all active:scale-95"
                        >
                            Cargar costos
                        </button>
                    )}
                </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Tarjeta etiqueta="Vendido en productos" valor={soles(r.ingresos_productos)} />
                <Tarjeta etiqueta="Costo de lo vendido" valor={soles(r.costo_productos)} tono="rose" />
                <Tarjeta etiqueta="Ganancia en productos" valor={soles(r.utilidad_bruta)} tono="emerald" />
                <Tarjeta etiqueta="Margen" valor={`${r.margen_pct.toFixed(1)}%`} tono="emerald" />
            </div>

            <div className="rounded-[2rem] border border-emerald-100 bg-white p-6 space-y-4">
                <h3 className="text-sm font-black text-emerald-950 uppercase tracking-widest flex items-center gap-2">
                    <TrendingUp size={16} className="text-emerald-500" /> De la venta a la ganancia
                </h3>

                <div className="space-y-2">
                    <Renglon etiqueta="Ganancia en productos" valor={r.utilidad_bruta} />
                    <Renglon etiqueta="Servicios y entradas" valor={r.ingresos_servicios} />
                    <Renglon etiqueta="Multas y otros" valor={r.otros_ingresos} />
                    <Renglon etiqueta="Mercadería perdida o rota" valor={-r.mermas_valorizadas} />
                    <Renglon etiqueta="Gastos del negocio" valor={-r.gastos_operativos} />
                    <div className="flex items-center justify-between pt-3 border-t border-emerald-200">
                        <span className="text-sm font-black text-emerald-950 uppercase tracking-widest">Ganancia final</span>
                        <span className={`text-2xl font-black tracking-tight ${r.utilidad_neta < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {soles(r.utilidad_neta)}
                        </span>
                    </div>
                </div>

                <p className="text-[10px] font-bold text-gray-400 leading-snug">
                    Las compras de mercadería no aparecen como gasto: ese dinero se convirtió en stock y se cuenta
                    como costo recién cuando el producto se vende.
                </p>
            </div>

            {serie.length > 0 && (
                <div className="rounded-[2rem] border border-emerald-100 bg-white p-6">
                    <h3 className="text-sm font-black text-emerald-950 uppercase tracking-widest mb-5">
                        Costo y ganancia por día
                    </h3>
                    <div style={{ width: '100%', height: 280 }}>
                        <ResponsiveContainer>
                            <BarChart data={serie} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#d1fae5" vertical={false} />
                                <XAxis dataKey="etiqueta" tick={{ fontSize: 11, fontWeight: 700, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fontSize: 11, fontWeight: 700, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                                <Tooltip
                                    formatter={(v, n) => [soles(Number(v ?? 0)), n === 'costo' ? 'Costo' : 'Ganancia']}
                                    contentStyle={{ borderRadius: 16, border: '1px solid #a7f3d0', fontSize: 12, fontWeight: 700 }}
                                />
                                <Legend formatter={(v) => (v === 'costo' ? 'Costo' : 'Ganancia')} wrapperStyle={{ fontSize: 11, fontWeight: 800 }} />
                                <Bar dataKey="costo" stackId="a" fill="#fda4af" radius={[0, 0, 0, 0]} />
                                <Bar dataKey="utilidad" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            <div className="rounded-[2rem] border border-emerald-100 bg-white overflow-hidden">
                <h3 className="text-sm font-black text-emerald-950 uppercase tracking-widest px-6 py-5 border-b border-emerald-100">
                    Qué producto deja más
                </h3>
                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest bg-emerald-50/30 whitespace-nowrap">
                                <th className="px-6 py-4">Producto</th>
                                <th className="px-6 py-4 text-center">Vendidos</th>
                                <th className="px-6 py-4 text-right">Ingresos</th>
                                <th className="px-6 py-4 text-right">Costo</th>
                                <th className="px-6 py-4 text-right">Ganancia</th>
                                <th className="px-6 py-4 text-right">Margen</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {datos.por_producto.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-10 text-center text-xs font-bold text-gray-400">
                                        No hubo ventas de productos en este período.
                                    </td>
                                </tr>
                            ) : datos.por_producto.map((p) => (
                                <tr key={p.producto_id} className="hover:bg-emerald-50/30 transition-colors">
                                    <td className="px-6 py-3">
                                        <p className="text-sm font-black text-emerald-950">{p.producto}</p>
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-0.5">{p.categoria}</p>
                                    </td>
                                    <td className="px-6 py-3 text-center text-sm font-bold text-gray-500">{p.unidades}</td>
                                    <td className="px-6 py-3 text-right text-sm font-bold text-emerald-950">{soles(p.ingresos)}</td>
                                    <td className="px-6 py-3 text-right text-sm font-bold text-gray-500">
                                        {p.sin_costo && p.costo === 0
                                            ? <span className="text-[10px] font-black uppercase tracking-widest text-amber-600">Sin costo</span>
                                            : soles(p.costo)}
                                    </td>
                                    <td className={`px-6 py-3 text-right text-sm font-black ${p.utilidad < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                        {soles(p.utilidad)}
                                    </td>
                                    <td className="px-6 py-3 text-right text-xs font-black text-gray-400">
                                        {p.sin_costo && p.costo === 0 ? '—' : `${p.margen_pct.toFixed(0)}%`}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {datos.mermas.length > 0 && (
                <div className="rounded-[2rem] border border-rose-100 bg-white overflow-hidden">
                    <h3 className="text-sm font-black text-rose-900 uppercase tracking-widest px-6 py-5 border-b border-rose-100 flex items-center gap-2">
                        <PackageMinus size={16} className="text-rose-500" />
                        Mercadería perdida — {soles(r.mermas_valorizadas)}
                    </h3>
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-rose-100 text-rose-300 text-[10px] font-black uppercase tracking-widest bg-rose-50/30 whitespace-nowrap">
                                    <th className="px-6 py-4">Fecha</th>
                                    <th className="px-6 py-4">Producto</th>
                                    <th className="px-6 py-4">Motivo</th>
                                    <th className="px-6 py-4 text-center">Cantidad</th>
                                    <th className="px-6 py-4 text-right">Costo</th>
                                    <th className="px-6 py-4">Registró</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {datos.mermas.map((m, i) => (
                                    <tr key={i} className="hover:bg-rose-50/20 transition-colors">
                                        <td className="px-6 py-3 text-xs font-bold text-gray-500 whitespace-nowrap">
                                            {new Date(m.fecha).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' })}
                                        </td>
                                        <td className="px-6 py-3 text-sm font-black text-emerald-950">{m.producto}</td>
                                        <td className="px-6 py-3 text-xs font-bold text-gray-500">{m.motivo}</td>
                                        <td className="px-6 py-3 text-center text-sm font-bold text-gray-500">{m.cantidad}</td>
                                        <td className="px-6 py-3 text-right text-sm font-black text-rose-600">{soles(m.costo_total)}</td>
                                        <td className="px-6 py-3 text-xs font-bold text-gray-400">{m.usuario}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

const TONOS = {
    neutro: 'text-emerald-950',
    emerald: 'text-emerald-600',
    rose: 'text-rose-600',
} as const;

const Tarjeta = ({ etiqueta, valor, tono = 'neutro' }: { etiqueta: string; valor: string; tono?: keyof typeof TONOS }) => (
    <div className="rounded-2xl border border-emerald-100 bg-white px-5 py-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700 leading-none">{etiqueta}</p>
        <p className={`text-2xl font-black tracking-tight leading-tight mt-2 ${TONOS[tono]}`}>{valor}</p>
    </div>
);

const Renglon = ({ etiqueta, valor }: { etiqueta: string; valor: number }) => (
    <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-gray-500">{etiqueta}</span>
        <span className={`text-sm font-black ${valor < 0 ? 'text-rose-600' : 'text-emerald-950'}`}>
            {valor < 0 ? '− ' : ''}{soles(Math.abs(valor))}
        </span>
    </div>
);

export default GananciasPanel;
