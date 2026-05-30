import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { Package, Plus, Minus, Search, Edit2, TrendingUp, AlertTriangle, Loader2, Save, X, Clock, Trash2, History, Filter, DollarSign, Archive, Layers } from 'lucide-react';

interface Producto {
    id: number;
    nombre: string;
    precio: string;
    categoria: string;
    descripcion: string;
    tipo?: string;
    es_alquiler?: boolean;
    requiere_preparacion?: boolean;
    inventario?: {
        stock_actual: number;
        stock_minimo: number;
    };
}

const InventarioModulo = () => {
    const [productos, setProductos] = useState<Producto[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [editingProduct, setEditingProduct] = useState<Producto | null>(null);
    const [historyProduct, setHistoryProduct] = useState<Producto | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [activeTab, setActiveTab] = useState<'items' | 'history'>('items');
    const [stockAdjust, setStockAdjust] = useState<{ product: Producto; mode: 'increment' | 'decrement' } | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

    const fetchProductos = async () => {
        setLoading(true);
        try {
            const res = await api.get('/inventario');
            setProductos(res.data);
        } catch (error) {
            console.error('Error al cargar inventario:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProductos();
    }, []);

    const filteredProductos = productos.filter(p =>
        p.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.categoria?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleUpdateStock = async (id: number, cantidad: number) => {
        try {
            await api.post(`/inventario/${id}/stock`, {
                cantidad: cantidad,
                tipo: 'set'
            });
            fetchProductos();
        } catch (error) {
            alert('Error al actualizar stock');
        }
    };

    const handleDelete = async (id: number, nombre: string, tipo: string | undefined) => {
        const itemTipo = tipo === 'alquiler' || tipo === 'venta' ? 'producto' : (tipo || 'producto');
        try {
            await api.delete(`/inventario/${id}?tipo=${itemTipo}`);
            setConfirmDeleteId(null);
            fetchProductos();
        } catch (error: any) {
            alert('No se pudo eliminar: ' + (error.response?.data?.message || 'Error de conexión'));
        }
    };

        const getCategoryStyles = (category: string, type?: string) => {
        const cat = category?.toLowerCase() || 'general';
        if (type === 'servicio') return { border: 'border-indigo-200', text: 'text-indigo-600', iconBg: 'bg-indigo-50 text-indigo-600' };
        if (type === 'alquiler') return { border: 'border-rose-200', text: 'text-rose-600', iconBg: 'bg-rose-50 text-rose-600' };
        
        switch (cat) {
            case 'bebidas': return { border: 'border-sky-200', text: 'text-sky-600', iconBg: 'bg-sky-50 text-sky-600' };
            case 'snacks': return { border: 'border-amber-200', text: 'text-amber-600', iconBg: 'bg-amber-50 text-amber-600' };
            case 'sauna': return { border: 'border-violet-200', text: 'text-violet-600', iconBg: 'bg-violet-50 text-violet-600' };
            default: return { border: 'border-emerald-200', text: 'text-emerald-600', iconBg: 'bg-emerald-50 text-emerald-600' };
        }
    };

    return (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Professional Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-white/[0.05]">
                <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">Control de Activos e Insumos</span>
                    </div>
                    <div>
                        <h1 className="text-2xl lg:text-3xl font-black text-gray-900 tracking-tight leading-none">
                            Inventario & <span className="text-emerald-500 italic">Almacén.</span>
                        </h1>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-center w-full lg:w-auto">
                    <div className="relative group w-full sm:w-96">
                        <Search className={`absolute left-5 top-1/2 -translate-y-1/2 text-emerald-500 transition-all ${loading ? 'animate-pulse' : ''}`} size={22} />
                        <input 
                            type="text" 
                            placeholder="ðŸ”  Buscar..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-12 bg-white/20 border-2 border-emerald-500/50 rounded-2xl pl-12 pr-6 text-white text-base font-black focus:outline-none focus:bg-white/25 focus:border-emerald-400 transition-all placeholder:text-white placeholder:font-black placeholder:not-italic shadow-xl shadow-emerald-500/10 "
                            style={{ fontStyle: 'normal' }}
                        />
                    </div>
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="w-full sm:w-auto h-12 px-8 rounded-2xl bg-white text-black font-black text-[11px] uppercase tracking-widest hover:bg-emerald-500 hover:text-white transition-all flex items-center justify-center gap-2 shadow-2xl active:scale-95 whitespace-nowrap"
                    >
                        <Plus size={16} />
                        Nuevo Registro
                    </button>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex overflow-x-auto custom-scrollbar bg-white/10 p-1.5 rounded-2xl border border-white/20 w-full max-w-full md:w-max gap-2 shrink-0  shadow-xl">
                {[
                    { id: 'items', label: 'Catálogo', icon: <Layers size={18} /> },
                    { id: 'history', label: 'Movimientos', icon: <History size={18} /> }
                ].map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}
                        className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider transition-all whitespace-nowrap shrink-0 ${
                            activeTab === tab.id 
                            ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/40' 
                            : 'text-white/60 hover:bg-white/10 hover:text-white'
                        }`}
                    >
                        {tab.icon}
                        {tab.label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-24 space-y-6">
                    <div className="w-16 h-16 border-4 border-white/5 border-t-emerald-500 rounded-full animate-spin" />
                    <p className="text-white/20 font-black text-[10px] tracking-[0.4em] uppercase">Sincronizando Almacén</p>
                </div>
            ) : activeTab === 'items' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5">
                    {filteredProductos.map((prod: any, index: number) => {
                        const style = getCategoryStyles(prod.categoria, prod.tipo);
                        return (
                            <div key={(prod.tipo || 'item') + prod.id} className="group relative">
                                <div className={`h-full bg-[#d1fae5] border ${style.border} rounded-2xl p-5 flex flex-col justify-between relative shadow-sm hover:shadow-md transition-shadow`}>
                                    
                                    
                                    <div className="relative z-10">
                                        <div className="flex items-start justify-between mb-4">
                                            <div className={`w-12 h-12 rounded-xl bg-gradient-to-br border flex items-center justify-center transition-all duration-500 shadow-inner group-hover:scale-110 ${style.iconBg} ${style.border} ${style.text}`}>
                                                {prod.tipo === 'servicio' ? <Clock size={24} /> : <Package size={24} />}
                                            </div>
                                            <div className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${
                                                (prod.inventario?.stock_actual || 0) <= (prod.inventario?.stock_minimo || 5) && prod.tipo !== 'servicio' && !prod.requiere_preparacion
                                                    ? 'bg-rose-500 text-white border-white/20 shadow-lg shadow-rose-500/40 animate-pulse' 
                                                    : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                                            }`}>
                                                {prod.tipo === 'servicio' || prod.requiere_preparacion ? 'Activo' : 
                                                 (prod.inventario?.stock_actual || 0) <= (prod.inventario?.stock_minimo || 5) ? 'Bajo' : 'OK'}
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <h3 className="text-lg font-black text-gray-900 tracking-tight leading-tight truncate" title={prod.nombre}>{prod.nombre}</h3>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <div className="px-3 py-1.5 bg-white/80 border border-white text-gray-600 rounded-lg flex items-center gap-1.5 ">
                                                    <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest leading-none">{prod.tipo === 'servicio' ? 'DUR' : 'STK'}</span>
                                                    <span className="text-xs font-black text-gray-800 leading-none" >
                                                        {prod.tipo === 'servicio' ? (prod.duracion_minutos ? `${prod.duracion_minutos}m` : 'N/A') : 
                                                         prod.requiere_preparacion ? '∞' : prod.inventario?.stock_actual || 0}
                                                    </span>
                                                </div>
                                                <div className="px-3 py-1.5 bg-white border border-emerald-100/50 text-gray-800 rounded-lg flex items-center gap-1.5 shadow-sm">
                                                    <span className="text-sm font-black text-gray-900" >S/ {parseFloat(prod.precio).toFixed(2)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Integrated Actions Row - Flex Wrap to avoid cutoffs on touch screens */}
                                    <div className="mt-5 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-2 transition-all duration-500 relative z-10">
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                onClick={() => setEditingProduct(prod)}
                                                className="w-10 h-10 rounded-xl bg-white hover:bg-sky-50 text-gray-400 hover:text-sky-500 transition-all border border-white hover:border-sky-200 flex items-center justify-center shadow-sm active:scale-95"
                                                title="Editar"
                                            >
                                                <Edit2 size={18} />
                                            </button>
                                            <button
                                                onClick={() => setHistoryProduct(prod)}
                                                className="w-10 h-10 rounded-xl bg-white hover:bg-amber-50 text-gray-400 hover:text-amber-500 transition-all border border-white hover:border-amber-200 flex items-center justify-center shadow-sm active:scale-95"
                                                title="Historial de Precios"
                                            >
                                                <History size={18} />
                                            </button>
                                            <button
                                                onClick={() => setConfirmDeleteId(prod.id)}
                                                className="w-10 h-10 rounded-xl bg-white hover:bg-rose-50 text-gray-400 hover:text-rose-500 transition-all border border-white hover:border-rose-200 flex items-center justify-center shadow-sm active:scale-95"
                                                title="Eliminar"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                        
                                        {prod.tipo !== 'servicio' && !prod.requiere_preparacion && (
                                            <div className="flex gap-2 h-10">
                                                <button 
                                                    onClick={() => setStockAdjust({ product: prod, mode: 'decrement' })}
                                                    className="w-10 h-10 rounded-xl bg-white hover:bg-rose-50 text-gray-400 hover:text-rose-500 transition-all flex items-center justify-center border border-white hover:border-rose-200 active:scale-95 shadow-sm"
                                                    title="Restar Stock"
                                                >
                                                    <Minus size={20} />
                                                </button>
                                                <button 
                                                    onClick={() => setStockAdjust({ product: prod, mode: 'increment' })}
                                                    className="px-3 h-10 rounded-xl bg-white hover:bg-emerald-50 text-gray-500 hover:text-emerald-600 transition-all flex items-center gap-2 justify-center border border-white hover:border-emerald-200 shadow-sm"
                                                    title="Agregar / Sumar Stock Fácilmente"
                                                >
                                                    <Plus size={18} />
                                                    <span className="text-[10px] font-black uppercase tracking-wider whitespace-nowrap">Aumentar Stock</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                            {/* Delete Confirmation Overlay (Compact) */}
                            {confirmDeleteId === prod.id && (
                                <div className="absolute inset-0 z-50 bg-[#120505]/95  rounded-[2.5rem] p-8 flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-300">
                                    <div className="w-14 h-14 bg-rose-500/10 rounded-full flex items-center justify-center text-rose-500 mb-4 scale-in">
                                        <Trash2 size={24} />
                                    </div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-white/80 mb-6">¿Eliminar permanentemente?</p>
                                    <div className="flex gap-3 w-full">
                                        <button onClick={() => setConfirmDeleteId(null)} className="flex-1 h-12 rounded-xl bg-white/5 text-white/40 font-black text-[9px] uppercase tracking-widest hover:text-white">Cancelar</button>
                                        <button onClick={() => handleDelete(prod.id, prod.nombre, prod.tipo)} className="flex-1 h-12 rounded-xl bg-rose-600 text-white font-black text-[9px] uppercase tracking-widest hover:bg-rose-500 shadow-lg shadow-rose-600/20">Sí, Borrar</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
                    {filteredProductos.length === 0 && (
                        <div className="col-span-full py-20 flex flex-col items-center justify-center bg-white/[0.02] border border-dashed border-white/10 rounded-[3rem]">
                            <Package className="text-white/10 mb-6" size={48} />
                            <h3 className="text-lg font-black text-gray-400 tracking-widest uppercase">Sin Existencias</h3>
                            <p className="text-gray-400 text-xs font-bold mt-2">No hay registros que coincidan con la búsqueda.</p>
                        </div>
                    )}
                </div>
            ) : (
                <GlobalHistoryTable />
            )}

            <InventoryStatsPanel />

            {(showAddModal || editingProduct) && (
                <ProductModal
                    item={editingProduct}
                    onClose={() => { setShowAddModal(false); setEditingProduct(null); }}
                    onSuccess={() => { setShowAddModal(false); setEditingProduct(null); fetchProductos(); }}
                />
            )}

            {historyProduct && (
                <PriceHistoryModal item={historyProduct} onClose={() => setHistoryProduct(null)} />
            )}

            {stockAdjust && (
                <StockAdjustModal
                    product={stockAdjust.product}
                    mode={stockAdjust.mode}
                    onClose={() => setStockAdjust(null)}
                    onSuccess={() => { setStockAdjust(null); fetchProductos(); }}
                />
            )}
        </div>
    );
};

function ProductModal({ item, onClose, onSuccess }: { item?: Producto | null, onClose: () => void, onSuccess: () => void }) {
    const [form, setForm] = useState({
        tipo: item?.tipo || 'venta',
        nombre: item?.nombre || '',
        precio: item?.precio || '',
        stock_inicial: item?.inventario?.stock_actual?.toString() || '0',
        agregar_stock: '', // Nuevo campo para sumar stock fÃ¡cilmente
        duracion_minutos: (item as any)?.duracion_minutos?.toString() || '15',
        categoria: item?.categoria || 'General',
        requiere_preparacion: (item as any)?.requiere_preparacion || false
    });
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const data = {
                ...form,
                precio: parseFloat(form.precio),
                stock_inicial: form.tipo !== 'servicio' ? parseInt(form.stock_inicial) : 0,
                stock_actual: form.tipo !== 'servicio' ? parseInt(form.stock_inicial) : 0,
                duracion_minutos: form.tipo === 'servicio' ? parseInt(form.duracion_minutos) : 0
            };
            if (item) {
                // Si el usuario escribió en el nuevo campo de agregar_stock, lo sumamos al stock actual matemÃ¡ticamente.
                if (form.agregar_stock && parseInt(form.agregar_stock) > 0) {
                    data.stock_actual = (item.inventario?.stock_actual || 0) + parseInt(form.agregar_stock);
                } else {
                    data.stock_actual = item.inventario?.stock_actual || 0; // Se mantiene si no hay aumento
                }
                await api.put(`/inventario/${item.id}`, data);
            }
            else await api.post('/inventario', data);
            onSuccess();
        } catch (error) { alert('Fallo al sincronizar registro'); }
        finally { setSaving(false); }
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto custom-scrollbar">
            <div className="absolute inset-0 bg-slate-900/40  animate-in fade-in" onClick={onClose} />
            <div className="relative w-full max-w-xl bg-white/95 border border-white rounded-[3rem] p-10 overflow-hidden animate-in zoom-in-95 shadow-2xl shadow-emerald-900/10 active:cursor-default my-auto" onClick={e => e.stopPropagation()}>
                <div className="mb-10 flex items-center justify-between">
                    <div>
                        <h2 className="text-3xl font-black text-slate-900 tracking-tighter">{item ? 'Refinar' : 'Nuevo'} <span className="text-emerald-500 italic">Registro.</span></h2>
                        <p className="text-slate-400 text-[9px] font-black uppercase tracking-[0.4em] mt-2">Especificaciones Técnicas del Ãtem</p>
                    </div>
                    <button onClick={onClose} className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-all"><X size={24} /></button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="p-1.5 bg-slate-100 rounded-2xl flex gap-1 border border-slate-200">
                        {['venta', 'alquiler', 'servicio'].map((t) => (
                            <button
                                key={t} type="button" disabled={!!item}
                                onClick={() => setForm({ ...form, tipo: t })}
                                className={`flex-1 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${form.tipo === t
                                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                                    : 'text-slate-400 hover:text-slate-600 hover:bg-white/50 disabled:opacity-30'
                                }`}
                            >
                                {t}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre Descriptivo</label>
                            <input
                                required value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}
                                className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-slate-800 font-bold focus:border-emerald-500 focus:bg-white outline-none transition-all placeholder:text-slate-300"
                                placeholder="Ej: Toalla Premium"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Valor Unitario (S/)</label>
                            <input
                                required type="number" step="0.5" value={form.precio} onChange={e => setForm({ ...form, precio: e.target.value })}
                                className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-slate-800 font-bold focus:border-emerald-500 focus:bg-white outline-none transition-all"
                            />
                        </div>
                        {form.tipo !== 'servicio' ? (
                            item ? (
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Stock Actual (En Sistema)</label>
                                        <div className="w-full h-14 bg-slate-100 border border-slate-200 rounded-2xl px-5 flex items-center text-slate-400 font-black text-lg">
                                            {item.inventario?.stock_actual || 0} u.
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-emerald-500 uppercase tracking-widest ml-1">Sumar Nuevo Stock</label>
                                        <input
                                            type="number" value={form.agregar_stock} onChange={e => setForm({ ...form, agregar_stock: e.target.value })}
                                            className="w-full h-14 bg-emerald-50 border border-emerald-200 rounded-2xl px-5 text-emerald-800 font-black focus:border-emerald-500 focus:bg-white outline-none transition-all placeholder:text-emerald-300 shadow-inner"
                                            placeholder="+0 u."
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Carga Inicial</label>
                                    <input
                                        required type="number" value={form.stock_inicial} onChange={e => setForm({ ...form, stock_inicial: e.target.value })}
                                        className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-slate-800 font-bold focus:border-emerald-500 focus:bg-white outline-none transition-all"
                                    />
                                </div>
                            )
                        ) : (
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Duración (Minutos)</label>
                                <input
                                    required type="number" value={form.duracion_minutos} onChange={e => setForm({ ...form, duracion_minutos: e.target.value })}
                                    className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-slate-800 font-bold focus:border-emerald-500 focus:bg-white outline-none transition-all"
                                />
                            </div>
                        )}
                        <div className="space-y-2">
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Clasificación</label>
                            <select
                                className="w-full h-14 bg-slate-50 border border-slate-200 rounded-2xl px-5 text-slate-800 font-bold focus:border-emerald-500 focus:bg-white outline-none transition-all appearance-none cursor-pointer"
                                value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })}
                            >
                                <option value="General">General</option>
                                <option value="Bebidas">Bebidas</option>
                                <option value="Snacks">Snacks</option>
                                <option value="Sauna">Sauna</option>
                                <option value="Otros">Otros</option>
                            </select>
                        </div>
                    </div>

                    {form.tipo !== 'servicio' && (
                        <label className="flex items-center gap-4 p-5 bg-slate-50 border border-slate-100 rounded-2xl cursor-pointer group hover:bg-white transition-all shadow-sm">
                            <input
                                type="checkbox" checked={form.requiere_preparacion} onChange={e => setForm({ ...form, requiere_preparacion: e.target.checked })}
                                className="w-6 h-6 rounded-lg border-2 border-slate-200 bg-white text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                            />
                            <div className="space-y-0.5">
                                <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest">Insumo de Preparación</p>
                                <p className="text-slate-400 text-[8px] font-bold uppercase tracking-tight italic">Ignorar control de stock (Infinito)</p>
                            </div>
                        </label>
                    )}

                    <button
                        type="submit" disabled={saving}
                        className="w-full h-20 bg-emerald-500 text-white font-black text-[11px] uppercase tracking-[0.4em] rounded-[2rem] hover:bg-emerald-400 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-4 mt-4 shadow-2xl shadow-emerald-500/20"
                    >
                        {saving ? <Loader2 className="animate-spin" /> : <><Save size={20} /> Validar y Guardar</>}
                    </button>
                </form>
            </div>
        </div>,
        document.body
    );
}

function PriceHistoryModal({ item, onClose }: { item: Producto, onClose: () => void }) {
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const res = await api.get(`/inventario/historial/${item.id}?tipo=${item.tipo}`);
                setHistory(res.data);
            } catch (error) { console.error('Error fetching history:', error); }
            finally { setLoading(false); }
        };
        fetchHistory();
    }, [item]);

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60  animate-in fade-in" onClick={onClose} />
            <div className="relative w-full max-w-2xl bg-white border border-white rounded-[3.5rem] p-12 space-y-10 animate-in zoom-in-95 shadow-2xl">
                <div className="text-center">
                    <History className="text-emerald-500 mx-auto mb-6" size={48} />
                    <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic">Log de <span className="text-emerald-500">Precios.</span></h3>
                    <p className="text-slate-400 text-[9px] font-black uppercase tracking-[0.4em] mt-3">Trazabilidad histórica de {item.nombre}</p>
                </div>

                <div className="max-h-[400px] overflow-y-auto custom-scrollbar pr-4">
                    <div className="grid gap-4">
                        {loading ? (
                            <div className="py-20 text-center"><Loader2 className="animate-spin mx-auto text-emerald-500/20" size={32} /></div>
                        ) : history.length === 0 ? (
                            <p className="py-20 text-center text-[10px] font-black uppercase text-slate-400 tracking-[0.3em] bg-slate-50 border border-dashed border-slate-200 rounded-3xl">Sin fluctuaciones registradas</p>
                        ) : (
                            history.map((h) => (
                                <div key={h.id} className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-6 hover:bg-white transition-all shadow-sm">
                                    <div className="space-y-1.5">
                                        <p className="text-xs font-black text-slate-700">{new Date(h.created_at).toLocaleDateString()} â€” {new Date(h.created_at).toLocaleTimeString()}</p>
                                        <div className="flex items-center gap-2">
                                            <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-[9px] text-slate-500 font-black">{h.user?.name?.[0] || 'A'}</div>
                                            <p className="text-[9px] font-black uppercase text-slate-400">{h.user?.name || 'Sistema'}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 text-right">
                                        {parseFloat(h.precio_anterior) !== parseFloat(h.precio_nuevo) ? (
                                            <>
                                                <span className="text-sm font-black text-slate-300 line-through">S/ {parseFloat(h.precio_anterior).toFixed(2)}</span>
                                                <span className="text-xl font-black text-emerald-600">S/ {parseFloat(h.precio_nuevo).toFixed(2)}</span>
                                            </>
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-500 font-bold text-[9px] uppercase tracking-widest whitespace-nowrap border border-emerald-100">Precio Inicial</span>
                                                <span className="text-xl font-black text-emerald-600 whitespace-nowrap">S/ {parseFloat(h.precio_nuevo).toFixed(2)}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <button onClick={onClose} className="w-full h-16 bg-slate-100 border border-slate-200 rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-900 hover:bg-white transition-all">Cerrar Log</button>
            </div>
        </div>,
        document.body
    );
}

function GlobalHistoryTable() {
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const res = await api.get('/inventario/historial');
                setHistory(res.data);
            } catch (error) { console.error(error); }
            finally { setLoading(false); }
        };
        fetchHistory();
    }, []);

    if (loading) return (
        <div className="flex flex-col items-center justify-center py-24 space-y-6">
            <div className="w-16 h-16 border-4 border-white/5 border-t-emerald-500 rounded-full animate-spin" />
            <p className="text-white/20 font-black text-[10px] tracking-[0.4em] uppercase">Sincronizando Historial Global</p>
        </div>
    );

    return (
        <div className="space-y-8 animate-in slide-in-from-bottom-10 duration-700">
            <div className="grid gap-4">
                {history.length === 0 ? (
                    <div className="py-40 text-center bg-white/10 border-2 border-dashed border-white/20 rounded-[3rem]">
                        <Archive className="text-white/40 mx-auto mb-6" size={48} />
                        <p className="text-sm font-black uppercase tracking-[0.3em] text-white/50">Base de datos de movimientos vacía</p>
                    </div>
                ) : (
                    history.map((h) => (
                        <div key={h.id} className="p-6 rounded-2xl bg-[#d1fae5] border border-emerald-200 hover:shadow-md transition-all flex flex-col md:flex-row items-center justify-between gap-6 group/row shadow-sm">
                            <div className="flex items-center gap-5">
                                <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center text-emerald-600 group-hover/row:text-emerald-500 transition-colors shadow-sm">
                                    <Clock size={24} />
                                </div>
                                <div className="space-y-2">
                                    <p className="text-xl font-black text-gray-900 tracking-tight">{h.item_nombre}</p>
                                    <div className="flex items-center gap-3">
                                        <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border bg-white ${h.target_type === 'servicio' ? 'text-violet-600 border-violet-100' : 'text-emerald-600 border-emerald-100'}`}>
                                            {h.target_type}
                                        </span>
                                        <span className="text-xs font-bold text-emerald-700">{new Date(h.created_at).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-8">
                                {parseFloat(h.precio_anterior) !== parseFloat(h.precio_nuevo) && (
                                    <div className="text-right space-y-1">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">Precio Anterior</p>
                                        <p className="text-lg font-black text-rose-500 line-through tracking-tighter uppercase whitespace-nowrap">S/ {parseFloat(h.precio_anterior).toFixed(2)}</p>
                                    </div>
                                )}
                                <div className="text-right space-y-1">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                                        {parseFloat(h.precio_anterior) === parseFloat(h.precio_nuevo) ? 'Precio Inicial' : 'Nuevo Valor'}
                                    </p>
                                    <p className="text-2xl font-black text-gray-900 tracking-tighter whitespace-nowrap">S/ {parseFloat(h.precio_nuevo).toFixed(2)}</p>
                                </div>
                                <div className="hidden lg:flex items-center gap-3 pl-6 border-l border-emerald-200">
                                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-emerald-600 font-black text-sm shadow-sm">
                                        {h.user?.name?.[0] || 'A'}
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-900">{h.user?.name || 'SISTEMA'}</p>
                                        <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-emerald-600 leading-none">AUTH_OP_04</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function InventoryStatsPanel() {
    const [stats, setStats] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const res = await api.get('/inventario/stats');
                setStats(res.data);
            } catch (error) { console.error(error); }
            finally { setLoading(false); }
        };
        fetchStats();
    }, []);

    if (loading || !stats) return null;

    return (
        <div className="mt-16 p-10 bg-white/15 border-2 border-white/20 rounded-3xl relative overflow-hidden group  shadow-2xl">
            <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10">
                {[
                    { label: 'Valor Total Stock', value: `S/ ${parseFloat(stats.valor_total).toLocaleString('es-PE', { minimumFractionDigits: 2 })}`, color: 'text-white' },
                    { label: 'Unidades en Alquiler', value: stats.en_alquiler, color: 'text-emerald-400' },
                    { label: 'Bajas Económicas', value: `S/ ${parseFloat(stats.bajas_mes).toFixed(2)}`, color: 'text-rose-400' },
                    { label: 'Stock Bajo', value: stats.stock_bajo, color: 'text-amber-400' },
                    { label: 'Agotados', value: stats.agotados, color: 'text-rose-500' }
                ].map((stat, i) => (
                    <div key={i} className="space-y-3">
                        <p className="text-xs font-black uppercase tracking-widest text-white/80 whitespace-normal leading-relaxed" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>{stat.label}</p>
                        <p className={`text-3xl font-black ${stat.color} tracking-tighter`} style={{ textShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>{stat.value}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}

function StockAdjustModal({ product, mode, onClose, onSuccess }: { product: Producto, mode: 'increment' | 'decrement', onClose: () => void, onSuccess: () => void }) {
    const [cantidad, setCantidad] = useState('');
    const [saving, setSaving] = useState(false);
    const isIncrement = mode === 'increment';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = parseInt(cantidad);
        if (!amt || amt <= 0) return;
        setSaving(true);
        try {
            await api.post(`/inventario/${product.id}/stock`, { cantidad: amt, tipo: mode });
            onSuccess();
        } catch (error) { alert('Error al procesar movimiento'); }
        finally { setSaving(false); }
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60  animate-in fade-in" onClick={onClose} />
            <div className="relative w-full max-w-sm bg-white border border-white rounded-[3rem] p-12 space-y-10 animate-in slide-in-from-top-10 shadow-2xl">
                <div className="text-center">
                    <div className={`w-20 h-20 rounded-3xl mx-auto mb-6 flex items-center justify-center border shadow-xl ${isIncrement ? 'bg-emerald-50 text-white border-emerald-400 shadow-emerald-500/20' : 'bg-rose-600 text-white border-rose-400 shadow-rose-600/20'}`}>
                        {isIncrement ? <Plus size={40} /> : <Minus size={40} />}
                    </div>
                    <h3 className="text-2xl font-black text-slate-900 tracking-tighter italic whitespace-nowrap">{isIncrement ? 'Sumar' : 'Restar'} <span className={isIncrement ? 'text-emerald-500' : 'text-rose-500'}>Stock Automáticamente.</span></h3>
                    <p className="text-slate-400 text-[9px] font-black uppercase tracking-[0.4em] mt-3">Agregando unidades para: {product.nombre}</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="space-y-2">
                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest text-center block">Cantidad de unidades</label>
                        <input
                            required type="number" autoFocus value={cantidad} onChange={e => setCantidad(e.target.value)}
                            className="w-full h-20 bg-slate-50 border border-slate-200 rounded-2xl text-5xl font-black text-center text-slate-800 focus:border-emerald-500 focus:bg-white outline-none transition-all placeholder:text-slate-200"
                            placeholder="0"
                        />
                    </div>
                    <button type="submit" disabled={saving} className={`w-full h-20 font-black text-[14px] md:text-base uppercase tracking-widest rounded-2xl transition-all shadow-xl active:scale-95 ${isIncrement ? 'bg-emerald-500 text-white shadow-emerald-500/20' : 'bg-rose-600 text-white shadow-rose-600/20'}`}>
                        {saving ? 'Sincronizando...' : 'Confirmar Ajuste'}
                    </button>
                    <button type="button" onClick={onClose} className="w-full text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-800 transition-all">Cancelar Operación</button>
                </form>
            </div>
        </div>,
        document.body
    );
}

export default InventarioModulo;


