import { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Loader2, Save, X, AlertTriangle, ArrowRight } from 'lucide-react';
import api from '../../../api/axios';
import { usePermissions } from '../../../hooks/usePermissions';
import { requiereConversion } from './tipos';
import type { ItemInventario, TipoItem, ImpactoConversion } from './tipos';

interface Props {
    item?: ItemInventario | null;
    onCerrar: () => void;
    onExito: () => void;
    onAjustarStock?: (item: ItemInventario) => void;
}

const TIPOS: { id: TipoItem; etiqueta: string }[] = [
    { id: 'venta', etiqueta: 'Venta' },
    { id: 'alquiler', etiqueta: 'Alquiler' },
    { id: 'servicio', etiqueta: 'Servicio' },
];

const CATEGORIAS = ['General', 'Bebidas', 'Snacks', 'Sauna', 'Otros'];

const ProductoModal = ({ item, onCerrar, onExito, onAjustarStock }: Props) => {
    const { can } = usePermissions();
    const tipoOriginal: TipoItem = item?.tipo || (can('productos.crear') ? 'venta' : 'servicio');

    const [form, setForm] = useState({
        tipo: tipoOriginal,
        nombre: item?.nombre || '',
        precio: item?.precio || '',
        stock_inicial: item ? '0' : '0',
        costo_unitario: item?.costo_unitario != null ? String(item.costo_unitario) : '',
        unidades_por_paquete: item?.unidades_por_paquete ? String(item.unidades_por_paquete) : '1',
        duracion_minutos: item?.duracion_minutos?.toString() || '15',
        categoria: item?.categoria || 'General',
        requiere_preparacion: item?.requiere_preparacion || false,
    });
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [impacto, setImpacto] = useState<ImpactoConversion | null>(null);

    const editando = !!item;
    const esServicio = form.tipo === 'servicio';
    const puedeCambiarPrecio = !editando || (esServicio ? can('servicios.modificar_precio') : can('productos.modificar_precio'));
    const puedeConvertir = tipoOriginal === 'servicio' ? can('servicios.convertir') : can('productos.convertir');
    const tiposDisponibles = TIPOS.filter((t) => {
        if (!editando) {
            return t.id === 'servicio' ? can('servicios.crear') : can('productos.crear');
        }
        if (requiereConversion(tipoOriginal, t.id)) {
            return puedeConvertir;
        }
        return true;
    });
    // Cambiar entre venta y alquiler es solo un flag; cruzar a servicio mueve el
    // item de tabla y por eso hay que avisar antes de guardar.
    const convirtiendo = editando && requiereConversion(tipoOriginal, form.tipo);

    // Los conteos del aviso los da el backend: el frontend solo conoce el stock.
    useEffect(() => {
        if (!convirtiendo || !item) {
            setImpacto(null);
            return;
        }
        let vigente = true;
        api.get(`/inventario/${item.id}/impacto`, { params: { desde: tipoOriginal } })
            .then((res) => { if (vigente) setImpacto(res.data); })
            .catch(() => { if (vigente) setImpacto(null); });
        return () => { vigente = false; };
    }, [convirtiendo, item, tipoOriginal]);

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault();
        setGuardando(true);
        setError('');

        const datos: Record<string, any> = {
            tipo: form.tipo,
            nombre: form.nombre,
            precio: parseFloat(form.precio),
            categoria: form.categoria,
            requiere_preparacion: esServicio ? false : form.requiere_preparacion,
            duracion_minutos: esServicio ? parseInt(form.duracion_minutos, 10) || 0 : 0,
            unidades_por_paquete: esServicio ? undefined : parseInt(form.unidades_por_paquete, 10) || 1,
        };

        // El costo solo se manda al crear. Al editar lo mantiene el promedio ponderado de
        // las compras; sobrescribirlo desde la ficha desalinearía el valor del inventario
        // respecto de lo que realmente se pagó por él.
        if (!editando && !esServicio && form.costo_unitario !== '' && can('inventario.gestionar_costos')) {
            datos.costo_unitario = parseFloat(form.costo_unitario);
        }

        try {
            if (convirtiendo && item) {
                await api.post(`/inventario/${item.id}/convertir`, {
                    ...datos,
                    desde: tipoOriginal,
                    a: form.tipo,
                    stock_inicial: esServicio ? 0 : parseInt(form.stock_inicial, 10) || 0,
                });
            } else if (item) {
                // Sin stock_actual a proposito: el stock se mueve solo por
                // POST /inventario/{id}/stock, que incrementa en el servidor.
                // El backend lo trata como opcional y no toca el inventario.
                await api.put(`/inventario/${item.id}`, datos);
            } else {
                const stock = esServicio ? 0 : parseInt(form.stock_inicial, 10) || 0;
                await api.post('/inventario', { ...datos, stock_inicial: stock, stock_actual: stock });
            }
            onExito();
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo guardar. Revisa los datos e inténtalo de nuevo.');
        } finally {
            setGuardando(false);
        }
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto custom-scrollbar">
            <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-xl bg-white border border-emerald-100 rounded-[2rem] p-8 animate-in zoom-in-95 shadow-2xl my-auto" onClick={(e) => e.stopPropagation()}>
                <div className="mb-6 flex items-center justify-between gap-4">
                    <h2 className="text-2xl font-black text-emerald-950 tracking-tight">
                        {editando ? 'Editar' : 'Nuevo'} <span className="text-emerald-500 italic">ítem.</span>
                    </h2>
                    <button
                        onClick={onCerrar}
                        className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-gray-400 hover:text-emerald-900 transition-all shrink-0"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={enviar} className="space-y-5">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Tipo</label>
                        <div className="p-1.5 bg-emerald-50/50 rounded-2xl flex gap-1 border border-emerald-100">
                            {tiposDisponibles.map((t) => (
                                <button
                                    key={t.id} type="button"
                                    onClick={() => setForm({ ...form, tipo: t.id })}
                                    className={`flex-1 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                                        form.tipo === t.id
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                >
                                    {t.etiqueta}
                                </button>
                            ))}
                        </div>
                    </div>

                    {convirtiendo && (
                        <AvisoConversion desde={tipoOriginal} a={form.tipo} impacto={impacto} />
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Nombre</label>
                            <input
                                required value={form.nombre}
                                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                                className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-emerald-900 font-bold focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all placeholder:text-gray-400"
                                placeholder="Ej: Toalla Premium"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Precio (S/)</label>
                            <input
                                required type="number" step="0.5" min="0" value={form.precio}
                                disabled={!puedeCambiarPrecio}
                                onChange={(e) => setForm({ ...form, precio: e.target.value })}
                                className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-emerald-900 font-bold focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all disabled:bg-gray-50 disabled:text-gray-400"
                            />
                        </div>

                        {/* El costo se escribe una sola vez, al dar de alta. A partir de ahí
                            lo recalcula el promedio ponderado con cada compra registrada. */}
                        {!esServicio && can('inventario.ver_costos') && (
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">
                                    Costo por unidad (S/)
                                </label>
                                {(editando && !convirtiendo) || !can('inventario.gestionar_costos') ? (
                                    <div className="w-full h-12 bg-emerald-50/50 border border-emerald-100 rounded-2xl px-4 flex items-center">
                                        <span className="text-emerald-900 font-black">
                                            {item?.costo_unitario != null
                                                ? `S/ ${Number(item.costo_unitario).toFixed(2)}`
                                                : 'Sin costo aún'}
                                        </span>
                                    </div>
                                ) : (
                                    <input
                                        type="number" step="0.10" min="0" value={form.costo_unitario}
                                        onChange={(e) => setForm({ ...form, costo_unitario: e.target.value })}
                                        className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-emerald-900 font-bold focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all placeholder:text-gray-400"
                                        placeholder="Opcional"
                                    />
                                )}
                                <p className="text-[10px] font-bold text-gray-400 leading-snug">
                                    {editando && !convirtiendo
                                        ? 'Se recalcula solo con cada compra que registres.'
                                        : 'Si lo dejas vacío, se completará con tu primera compra de este producto.'}
                                </p>
                            </div>
                        )}

                        {esServicio ? (
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Duración (minutos)</label>
                                <input
                                    required type="number" min="0" value={form.duracion_minutos}
                                    onChange={(e) => setForm({ ...form, duracion_minutos: e.target.value })}
                                    className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-emerald-900 font-bold focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all"
                                />
                            </div>
                        ) : (
                            <>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Categoría</label>
                                    <select
                                        value={form.categoria}
                                        onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                                        className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-emerald-900 font-bold focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all cursor-pointer"
                                    >
                                        {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>

                                {/* Al crear o al convertir desde servicio no hay existencias previas, asi
                                    que se pide la carga inicial. Editando un producto el stock es de solo
                                    lectura: se mueve con el ajuste, que suma en el servidor. */}
                                {(!editando || convirtiendo) ? (
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Stock inicial</label>
                                        <input
                                            required type="number" min="0" value={form.stock_inicial}
                                            disabled={!can('inventario.ajustar_stock')}
                                            onChange={(e) => setForm({ ...form, stock_inicial: e.target.value })}
                                            className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-emerald-900 font-bold focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all disabled:bg-gray-50 disabled:text-gray-400"
                                        />
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Stock actual</label>
                                        <div className="w-full h-12 bg-emerald-50/50 border border-emerald-100 rounded-2xl px-4 flex items-center justify-between gap-3">
                                            <span className="text-emerald-900 font-black">
                                                {item?.requiere_preparacion ? 'Sin control' : `${Number(item?.inventario?.stock_actual ?? 0)} u.`}
                                            </span>
                                            {onAjustarStock && item && !item.requiere_preparacion && can('inventario.ajustar_stock') && (
                                                <button
                                                    type="button"
                                                    onClick={() => onAjustarStock(item)}
                                                    className="text-[10px] font-black uppercase tracking-widest text-emerald-600 hover:text-emerald-800 transition-all whitespace-nowrap"
                                                >
                                                    Ajustar
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {!esServicio && (
                        <label className="flex items-center gap-4 p-4 bg-emerald-50/40 border border-emerald-100 rounded-2xl cursor-pointer hover:bg-emerald-50 transition-all">
                            <input
                                type="checkbox" checked={form.requiere_preparacion}
                                onChange={(e) => setForm({ ...form, requiere_preparacion: e.target.checked })}
                                className="w-5 h-5 rounded-lg border-2 border-emerald-200 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <div>
                                <p className="text-[11px] font-black text-emerald-900 uppercase tracking-widest">Insumo de preparación</p>
                                <p className="text-gray-500 text-[11px] font-bold mt-0.5">Se prepara al momento, no lleva control de stock.</p>
                            </div>
                        </label>
                    )}

                    {error && (
                        <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit" disabled={guardando}
                        className={`w-full h-14 text-white font-black text-[11px] uppercase tracking-widest rounded-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 ${
                            convirtiendo ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                    >
                        {guardando
                            ? <Loader2 className="animate-spin" size={18} />
                            : convirtiendo
                                ? <><ArrowRight size={18} /> Convertir</>
                                : <><Save size={18} /> Guardar</>}
                    </button>
                </form>
            </div>
        </div>,
        document.body
    );
};

/**
 * Convertir entre producto y servicio no es reversible sin perder datos: el consumo
 * historico viaja, pero los alquileres y las ventas del producto no tienen donde
 * caer. Mejor decirlo antes que despues.
 */
const AvisoConversion = ({ desde, a, impacto }: { desde: TipoItem; a: TipoItem; impacto: ImpactoConversion | null }) => {
    const aServicio = a === 'servicio';

    const conserva = [
        impacto && impacto.consumos > 0 && `${impacto.consumos} consumo${impacto.consumos === 1 ? '' : 's'} ya registrado${impacto.consumos === 1 ? '' : 's'}`,
        impacto && impacto.historial > 0 && `${impacto.historial} cambio${impacto.historial === 1 ? '' : 's'} de precio`,
    ].filter(Boolean) as string[];

    const descarta = aServicio
        ? [
            impacto?.stock_actual != null && impacto.stock_actual > 0 && `el stock actual (${impacto.stock_actual} u.)`,
            impacto && impacto.alquileres > 0 && `${impacto.alquileres} alquiler${impacto.alquileres === 1 ? '' : 'es'} registrado${impacto.alquileres === 1 ? '' : 's'}`,
            impacto && impacto.ventas > 0 && `${impacto.ventas} detalle${impacto.ventas === 1 ? '' : 's'} de venta`,
        ].filter(Boolean) as string[]
        : [];

    return (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
            <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                <p className="text-[11px] font-black text-amber-900 uppercase tracking-widest">
                    {desde === 'servicio' ? 'Servicio' : 'Producto'} → {aServicio ? 'Servicio' : 'Producto'}
                </p>
            </div>

            {!impacto ? (
                <p className="text-xs font-bold text-amber-900">Revisando qué datos se verán afectados…</p>
            ) : (
                <div className="space-y-1 text-xs font-bold text-amber-900">
                    <p>
                        Este ítem cambia de tabla, así que se creará un registro nuevo.
                        {conserva.length > 0 && <> Se conserva: {conserva.join(' y ')}.</>}
                    </p>
                    {descarta.length > 0 && (
                        <p className="text-rose-800">Se descarta: {descarta.join(', ')}.</p>
                    )}
                    {!aServicio && <p>Indica el stock inicial con el que arranca como producto.</p>}
                </div>
            )}
        </div>
    );
};

export default ProductoModal;
