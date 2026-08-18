import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, ShoppingCart, Wallet, Ban, Package } from 'lucide-react';
import api from '../../../api/axios';
import NuevaCompraModal from './NuevaCompraModal';
import { soles } from './tipos';
import type { CompraApi } from './tipos';

const primerDiaDelMes = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};
const hoy = () => new Date().toISOString().slice(0, 10);

/**
 * Historial de compras a proveedor.
 *
 * Vive como sub-pestana de Inventario y no como pestana propia: comprar es una operacion
 * del almacen y la barra principal ya tiene siete botones. Solo la ve el administrador,
 * y ademas el backend rechaza estas rutas para cualquier otro rol.
 */
const ComprasModulo = () => {
    const [compras, setCompras] = useState<CompraApi[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');
    const [desde, setDesde] = useState(primerDiaDelMes());
    const [hasta, setHasta] = useState(hoy());
    const [creando, setCreando] = useState(false);
    const [anulando, setAnulando] = useState<number | null>(null);
    const [detalleAbierto, setDetalleAbierto] = useState<number | null>(null);

    const cargar = useCallback(async () => {
        setCargando(true);
        setError('');
        try {
            const res = await api.get(`/compras?desde=${desde}&hasta=${hasta}`);
            setCompras(res.data.compras || []);
            setTotal(res.data.total_periodo || 0);
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudieron cargar las compras.');
        } finally {
            setCargando(false);
        }
    }, [desde, hasta]);

    useEffect(() => { cargar(); }, [cargar]);

    const anular = async (id: number) => {
        try {
            await api.delete(`/compras/${id}`);
            setAnulando(null);
            await cargar();
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo anular la compra.');
            setAnulando(null);
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest block">Desde</label>
                        <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={inputClase} />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest block">Hasta</label>
                        <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={inputClase} />
                    </div>
                    <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-emerald-50/50 border border-emerald-100">
                        <span className="text-emerald-500"><Wallet size={16} /></span>
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700 leading-none">Comprado en el período</p>
                            <p className="text-xl font-black text-emerald-950 tracking-tight leading-tight mt-1">{soles(total)}</p>
                        </div>
                    </div>
                </div>

                <button
                    onClick={() => setCreando(true)}
                    className="h-12 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-widest rounded-2xl transition-all active:scale-95 flex items-center gap-2"
                >
                    <Plus size={16} /> Nueva compra
                </button>
            </div>

            {error && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">{error}</p>
            )}

            {cargando ? (
                <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-emerald-500" size={28} /></div>
            ) : compras.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center bg-white border border-dashed border-emerald-200 rounded-[2rem]">
                    <ShoppingCart className="text-emerald-300 mb-4" size={40} />
                    <h3 className="text-sm font-black text-emerald-900 uppercase tracking-widest">Todavía no hay compras</h3>
                    <p className="text-gray-500 text-xs font-bold mt-2 text-center max-w-sm">
                        Registra la mercadería que compras al proveedor y el sistema calculará solo el costo de cada
                        unidad, que es lo que hace posible saber cuánto ganas.
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-[2rem] border border-emerald-100 overflow-hidden shadow-sm">
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest whitespace-nowrap bg-emerald-50/30">
                                    <th className="px-6 py-5">Fecha</th>
                                    <th className="px-6 py-5">Proveedor</th>
                                    <th className="px-6 py-5">Documento</th>
                                    <th className="px-6 py-5 text-center">Productos</th>
                                    <th className="px-6 py-5 text-right">Total</th>
                                    <th className="px-6 py-5 text-center">Pago</th>
                                    <th className="px-6 py-5 text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {compras.map((c) => (
                                    <FilaCompra
                                        key={c.id}
                                        compra={c}
                                        abierta={detalleAbierto === c.id}
                                        confirmandoAnulacion={anulando === c.id}
                                        onAlternarDetalle={() => setDetalleAbierto(detalleAbierto === c.id ? null : c.id)}
                                        onPedirAnulacion={() => setAnulando(c.id)}
                                        onCancelarAnulacion={() => setAnulando(null)}
                                        onAnular={() => anular(c.id)}
                                    />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {creando && (
                <NuevaCompraModal
                    onCerrar={() => setCreando(false)}
                    onExito={async () => { setCreando(false); await cargar(); }}
                />
            )}
        </div>
    );
};

const inputClase =
    'h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-sm font-bold text-emerald-950 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all';

const FilaCompra = ({
    compra, abierta, confirmandoAnulacion, onAlternarDetalle, onPedirAnulacion, onCancelarAnulacion, onAnular,
}: {
    compra: CompraApi;
    abierta: boolean;
    confirmandoAnulacion: boolean;
    onAlternarDetalle: () => void;
    onPedirAnulacion: () => void;
    onCancelarAnulacion: () => void;
    onAnular: () => void;
}) => {
    const anulada = !!compra.anulada_en;

    if (confirmandoAnulacion) {
        return (
            <tr className="bg-rose-50/60">
                <td colSpan={7} className="px-6 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <p className="text-sm font-black text-rose-900">
                            ¿Anular la compra #{compra.id} por {soles(compra.total)}? Se descontarán del stock las
                            unidades que trajo, se recalculará el costo y, si se pagó de caja, el dinero se reintegra.
                            Las ventas ya hechas no se modifican.
                        </p>
                        <div className="flex gap-2">
                            <button onClick={onCancelarAnulacion} className="h-10 px-5 rounded-2xl bg-white border border-rose-200 text-rose-700 font-black text-[10px] uppercase tracking-widest hover:bg-rose-50 transition-all active:scale-95">
                                Cancelar
                            </button>
                            <button onClick={onAnular} className="h-10 px-5 rounded-2xl bg-rose-600 text-white font-black text-[10px] uppercase tracking-widest hover:bg-rose-700 transition-all active:scale-95">
                                Sí, anular
                            </button>
                        </div>
                    </div>
                </td>
            </tr>
        );
    }

    return (
        <>
            <tr className={`transition-colors ${anulada ? 'opacity-50' : 'hover:bg-emerald-50/30'}`}>
                <td className="px-6 py-4 whitespace-nowrap">
                    <p className="text-sm font-black text-emerald-950">
                        {new Date(compra.fecha).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-0.5">#{compra.id}</p>
                </td>
                <td className="px-6 py-4">
                    <p className="text-sm font-bold text-emerald-950">{compra.proveedor?.nombre || 'Sin especificar'}</p>
                    {anulada && <p className="text-[10px] font-black uppercase tracking-widest text-rose-600 mt-0.5">Anulada</p>}
                </td>
                <td className="px-6 py-4 text-sm font-bold text-gray-500">{compra.documento || '—'}</td>
                <td className="px-6 py-4 text-center">
                    <button onClick={onAlternarDetalle} className="text-sm font-black text-emerald-700 hover:text-emerald-900 transition-colors inline-flex items-center gap-1.5">
                        <Package size={14} /> {compra.detalles?.length ?? 0}
                    </button>
                </td>
                <td className="px-6 py-4 text-right whitespace-nowrap">
                    <span className="text-base font-black text-emerald-950">{soles(compra.total)}</span>
                </td>
                <td className="px-6 py-4 text-center">
                    {compra.pagado_de_caja ? (
                        <span className="px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap">
                            De caja
                        </span>
                    ) : (
                        <span className="px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border bg-gray-50 text-gray-500 border-gray-200 whitespace-nowrap">
                            Aparte
                        </span>
                    )}
                </td>
                <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                        {!anulada && (
                            <button
                                onClick={onPedirAnulacion} title="Anular compra"
                                className="w-9 h-9 rounded-xl bg-white border border-emerald-100 text-gray-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all flex items-center justify-center active:scale-95"
                            >
                                <Ban size={16} />
                            </button>
                        )}
                    </div>
                </td>
            </tr>

            {abierta && (
                <tr className="bg-emerald-50/30">
                    <td colSpan={7} className="px-6 py-4">
                        <div className="space-y-2">
                            {(compra.detalles || []).map((d) => (
                                <div key={d.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
                                    <span className="font-black text-emerald-950 min-w-[10rem]">{d.producto?.nombre || 'Producto eliminado'}</span>
                                    <span className="font-bold text-gray-500">
                                        {d.cantidad_paquetes} × {d.unidades_por_paquete} = {d.cantidad_unidades} u
                                    </span>
                                    <span className="font-bold text-emerald-700">{soles(d.costo_unitario)} c/u</span>
                                    <span className="font-black text-emerald-950 ml-auto">{soles(d.subtotal)}</span>
                                </div>
                            ))}
                            {compra.observacion && (
                                <p className="text-[11px] font-bold text-gray-500 pt-2 border-t border-emerald-100">{compra.observacion}</p>
                            )}
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
};

export default ComprasModulo;
