import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { usePermissions } from '../../hooks/usePermissions';
import { useConfirmarOperacion } from '../../context/ConfirmacionOperativaContext';
import { coincideDesglose } from './caja/importes';
import { X, Save, Loader2, AlertCircle, TrendingUp, TrendingDown, Trash2, RefreshCcw, Search, Package, Zap, User, Plus, Info, Edit2 } from 'lucide-react';

interface Movimiento {
    id: number | string;
    real_id?: number | null;
    monto: string;
    tipo: 'ingreso' | 'egreso';
    descripcion: string;
    medio_pago: string;
    monto_efectivo?: string;
    monto_yape?: string;
    created_at: string;
    editable?: boolean;
    cliente_nombre?: string;
    origen_id?: number;
    origen_tipo?: 'pago' | 'venta' | 'manual';
}

interface ConsumoItem {
    id: number;
    nombre: string;
    precio: string;
    tipo: 'producto' | 'servicio' | 'consumo' | 'venta_detalle' | 'entrada';
    item_id?: number | string;
}

interface EditarMovimientoModalProps {
    movimiento: Movimiento;
    onClose: () => void;
    onSuccess: () => void;
}

const EditarMovimientoModal = ({ movimiento, onClose, onSuccess }: EditarMovimientoModalProps) => {
    const { can } = usePermissions();
    const confirmarOperacion = useConfirmarOperacion();
    const isReajuste = movimiento.editable === false;
    const idReal = movimiento.real_id ?? String(movimiento.id).replace(/^m_/, '');

    const [form, setForm] = useState({
        monto: movimiento.monto,
        descripcion: movimiento.descripcion,
        medio_pago: movimiento.medio_pago,
        monto_efectivo: movimiento.monto_efectivo || '',
        monto_yape: movimiento.monto_yape || '',
        tipo: movimiento.tipo
    });

    // Reajuste form
    const [reajusteForm, setReajusteForm] = useState({
        monto: '',
        tipo: 'ingreso' as 'ingreso' | 'egreso',
        descripcion: movimiento.descripcion.startsWith('REAJUSTE') 
            ? movimiento.descripcion 
            : `REAJUSTE: ${movimiento.descripcion}${movimiento.cliente_nombre ? ` (${movimiento.cliente_nombre})` : ''}`,
        medio_pago: movimiento.medio_pago,
        monto_efectivo: '',
        monto_yape: ''
    });

    // Consumos selector
    const [consumoItems, setConsumoItems] = useState<ConsumoItem[]>([]);
    const [consumoSearch, setConsumoSearch] = useState('');
    const [consumoLoading, setConsumoLoading] = useState(false);
    const [selectedConsumos, setSelectedConsumos] = useState<{item: ConsumoItem, cantidad: number}[]>([]);

    const [loading, setLoading] = useState(false);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Toggle for Reajuste mode
    const [reajusteMode, setReajusteMode] = useState<'items' | 'cambiar_pago'>('items');
    const [cambioPagoForm, setCambioPagoForm] = useState({
        medio_pago: movimiento.medio_pago,
        monto_efectivo: movimiento.monto_efectivo || '',
        monto_yape: movimiento.monto_yape || ''
    });

    // Original items for discount
    const [origenItems, setOrigenItems] = useState<any[]>([]);
    const [origenLoading, setOrigenLoading] = useState(false);

    // Load products/services for reajuste
    useEffect(() => {
        if (isReajuste) {
            setConsumoLoading(true);
            api.get('/inventario').then(res => {
                const items = res.data
                    .filter((item: any) => !item.nombre.toLowerCase().includes('multa'))
                    .map((item: any) => ({
                        id: item.id,
                        nombre: item.nombre,
                        precio: item.precio,
                        tipo: item.tipo === 'servicio' ? 'servicio' : 'producto',
                    }));
                setConsumoItems(items);
            }).catch(console.error).finally(() => setConsumoLoading(false));

            // Load original transaction items if is an automatic movement
            if (movimiento.origen_id && movimiento.origen_tipo !== 'manual') {
                setOrigenLoading(true);
                api.get(`/movimientos/detalle-origen?tipo=${movimiento.origen_tipo}&id=${movimiento.origen_id}`)
                    .then(res => setOrigenItems(res.data))
                    .catch(console.error)
                    .finally(() => setOrigenLoading(false));
            }
        }
    }, [isReajuste]);

    // Recalculate total when consumos change
    useEffect(() => {
        if (selectedConsumos.length > 0) {
            const total = selectedConsumos.reduce((sum, c) => sum + parseFloat(c.item.precio) * c.cantidad, 0);
            const desc = selectedConsumos.map(c => `${c.cantidad} ${c.item.nombre}`).join(', ');
            
            setReajusteForm(prev => ({
                ...prev,
                monto: total.toFixed(2),
                descripcion: `REAJUSTE: ${desc}${movimiento.cliente_nombre ? ` (${movimiento.cliente_nombre})` : ''}`
            }));
        }
    }, [selectedConsumos]);

    const addConsumo = (item: ConsumoItem) => {
        setSelectedConsumos(prev => {
            const existing = prev.find(c => c.item.id === item.id && c.item.tipo === item.tipo);
            if (existing) {
                return prev.map(c => c.item.id === item.id && c.item.tipo === item.tipo ? {...c, cantidad: c.cantidad + 1} : c);
            }
            return [...prev, {item, cantidad: 1}];
        });
    };

    const removeConsumo = (item: ConsumoItem) => {
        setSelectedConsumos(prev => {
            const existing = prev.find(c => c.item.id === item.id && c.item.tipo === item.tipo);
            if (existing && existing.cantidad > 1) {
                return prev.map(c => c.item.id === item.id && c.item.tipo === item.tipo ? {...c, cantidad: c.cantidad - 1} : c);
            }
            return prev.filter(c => !(c.item.id === item.id && c.item.tipo === item.tipo));
        });
    };

    const filteredConsumos = consumoItems.filter(i => i.nombre.toLowerCase().includes(consumoSearch.toLowerCase()));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (form.medio_pago === 'mixto' && !coincideDesglose(form.monto, form.monto_efectivo, form.monto_yape)) {
            setError('Efectivo y Yape deben sumar exactamente el monto total.');
            return;
        }
        const confirmacion = await confirmarOperacion({
            titulo: 'Editar movimiento manual',
            descripcion: 'Se conservará la trazabilidad del cambio con tu usuario, fecha y motivo.',
        });
        if (!confirmacion) return;
        setLoading(true);
        setError(null);
        try {
            await api.put(`/movimientos/${idReal}`, {
                monto: parseFloat(form.monto),
                descripcion: form.descripcion,
                tipo: form.tipo,
                medio_pago: form.medio_pago,
                monto_efectivo: form.medio_pago === 'mixto' ? parseFloat(form.monto_efectivo) : null,
                monto_yape: form.medio_pago === 'mixto' ? parseFloat(form.monto_yape) : null,
                motivo: confirmacion.motivo,
            });
            onSuccess();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al actualizar el movimiento');
        } finally {
            setLoading(false);
        }
    };

    const handleReajuste = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reajusteForm.monto || parseFloat(reajusteForm.monto) <= 0) {
            setError('Selecciona al menos un consumo o ingresa un monto');
            return;
        }
        setLoading(true);
        setError(null);
        try {
            await api.post('/movimientos', {
                monto: parseFloat(reajusteForm.monto),
                tipo: reajusteForm.tipo,
                descripcion: reajusteForm.descripcion,
                medio_pago: reajusteForm.medio_pago,
                monto_efectivo: reajusteForm.medio_pago === 'mixto' ? parseFloat(reajusteForm.monto_efectivo) : null,
                monto_yape: reajusteForm.medio_pago === 'mixto' ? parseFloat(reajusteForm.monto_yape) : null,
                items_reajuste: selectedConsumos.map(c => ({
                    id: c.item.id,
                    tipo: c.item.tipo,
                    cantidad: c.cantidad
                }))
            });
            onSuccess();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al crear el reajuste');
        } finally {
            setLoading(false);
        }
    };

    const handleCambiarPago = async (e?: any) => {
        if (e?.preventDefault) e.preventDefault();
        const confirmacion = await confirmarOperacion({
            titulo: 'Cambiar medio de pago',
            descripcion: 'El importe se conserva. Se registrará el motivo y el responsable del cambio.',
        });
        if (!confirmacion) return;
        setLoading(true);
        setError(null);
        try {
            await api.put('/movimientos/cambio-metodo-pago', {
                origen_tipo: movimiento.origen_tipo || 'manual',
                origen_id: movimiento.origen_id || idReal,
                medio_pago: cambioPagoForm.medio_pago,
                monto_efectivo: cambioPagoForm.medio_pago === 'mixto' ? parseFloat(cambioPagoForm.monto_efectivo) : null,
                monto_yape: cambioPagoForm.medio_pago === 'mixto' ? parseFloat(cambioPagoForm.monto_yape) : null,
                motivo: confirmacion.motivo,
            });
            onSuccess();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al cambiar el método de pago');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        const confirmacion = await confirmarOperacion({
            titulo: 'Anular movimiento manual',
            descripcion: 'El movimiento quedará anulado con importe cero conservando su registro histórico y auditoría.',
        });
        if (!confirmacion) return;
        setDeleteLoading(true);
        setError(null);
        try {
            await api.delete(`/movimientos/${idReal}`, { data: { motivo: confirmacion.motivo } });
            onSuccess();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al anular el movimiento');
        } finally {
            setDeleteLoading(false);
        }
    };

    // --- REAJUSTE MODE ---
    if (isReajuste) {
        const totalConsumos = selectedConsumos.reduce((sum, c) => sum + parseFloat(c.item.precio) * c.cantidad, 0);

        return ReactDOM.createPortal(
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onClose} />
                <div className="relative w-full max-w-lg bg-white border border-gray-200 rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                    {/* Header */}
                    <div className="p-6 border-b border-gray-100 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600 border border-amber-100">
                                <RefreshCcw size={24} />
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-gray-900 tracking-tighter">Reajuste</h2>
                                <p className="text-gray-400 font-black uppercase tracking-[0.2em] text-[9px] mt-0.5">COMPENSAR MOVIMIENTO</p>
                            </div>
                        </div>
                        <button onClick={onClose} className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-gray-100 transition-all border border-gray-200">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
                        {/* Movimiento Original */}
                        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2">Movimiento Original</p>
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-bold text-gray-700">{movimiento.descripcion}</p>
                                <p className={`text-lg font-black ${movimiento.tipo === 'ingreso' ? 'text-emerald-600' : 'text-rose-500'}`}>
                                    {movimiento.tipo === 'ingreso' ? '+' : '-'} S/ {parseFloat(movimiento.monto).toFixed(2)}
                                </p>
                            </div>
                        </div>

                        {error && (
                            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl flex items-center gap-3">
                                <AlertCircle size={16} className="shrink-0" />
                                <p className="text-[10px] font-black uppercase tracking-widest">{error}</p>
                            </div>
                        )}

                        {/* Mode Selector */}
                        <div className="flex bg-gray-100 rounded-2xl p-1 mb-4 h-12 relative overflow-hidden ring-1 ring-gray-200">
                            <div 
                                className="absolute left-1 top-1 bottom-1 w-[calc(50%-4px)] bg-white rounded-xl shadow-sm transition-transform duration-300 ease-out"
                                style={{ transform: reajusteMode === 'cambiar_pago' ? 'translateX(calc(100% + 4px))' : 'translateX(0)' }}
                            />
                            <button
                                onClick={() => setReajusteMode('items')}
                                className={`flex-1 relative z-10 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-colors ${reajusteMode === 'items' ? 'text-amber-600' : 'text-gray-400 hover:text-gray-600'}`}
                            >
                                <RefreshCcw size={14} /> Reajuste de Items
                            </button>
                            <button
                                onClick={() => setReajusteMode('cambiar_pago')}
                                className={`flex-1 relative z-10 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-colors ${reajusteMode === 'cambiar_pago' ? 'text-sky-600' : 'text-gray-400 hover:text-gray-600'}`}
                            >
                                <Edit2 size={14} /> Cambiar Método Pago
                            </button>
                        </div>

                        {reajusteMode === 'items' ? (
                            <>
                                {/* Tipo de reajuste */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Tipo de Reajuste</label>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button type="button" onClick={() => setReajusteForm({...reajusteForm, tipo: 'ingreso'})}
                                            className={`h-11 rounded-xl border font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
                                                reajusteForm.tipo === 'ingreso' ? 'bg-emerald-600 text-white border-emerald-500 shadow-lg' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                            }`}>
                                            <TrendingUp size={14} /> Agregar
                                        </button>
                                        <button type="button" onClick={() => setReajusteForm({...reajusteForm, tipo: 'egreso'})}
                                            className={`h-11 rounded-xl border font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
                                                reajusteForm.tipo === 'egreso' ? 'bg-rose-600 text-white border-rose-500 shadow-lg' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                            }`}>
                                            <TrendingDown size={14} /> Descontar
                                        </button>
                                    </div>
                                </div>

                                {/* Ítems Originales para Descuento */}
                                {reajusteForm.tipo === 'egreso' && (
                                    origenLoading ? (
                                        <div className="p-6 flex flex-col items-center justify-center bg-rose-50 rounded-2xl border border-rose-100 gap-3">
                                            <Loader2 className="animate-spin text-rose-500" />
                                            <p className="text-[9px] font-black text-rose-400 uppercase tracking-widest">Buscando detalle de la venta...</p>
                                        </div>
                                    ) : origenItems.length > 0 ? (
                                        <div className="space-y-2 animate-in fade-in slide-in-from-top-4">
                                            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-500 ml-1">Seleccionar ítem para descontar de esta venta</label>
                                            <div className="grid grid-cols-1 gap-2">
                                                {origenItems.map(item => (
                                                    <button key={item.id} type="button" 
                                                        onClick={() => addConsumo({
                                                            id: item.id, 
                                                            nombre: item.nombre, 
                                                            precio: item.precio, 
                                                            tipo: item.tipo as any
                                                        })}
                                                        className="flex items-center justify-between p-3 bg-white border border-rose-100 rounded-xl hover:bg-rose-50 transition-all active:scale-95 group shadow-sm">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-500 group-hover:scale-110 transition-transform">
                                                                <Package size={14} />
                                                            </div>
                                                            <div className="text-left">
                                                                <p className="text-[11px] font-black text-gray-700 leading-none">{item.nombre}</p>
                                                                <p className="text-[9px] font-bold text-gray-400 uppercase mt-1">{item.cantidad} unidades originales</p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs font-black text-rose-600">S/ {parseFloat(item.precio).toFixed(2)}</span>
                                                            <div className="w-5 h-5 rounded-md bg-rose-500 text-white flex items-center justify-center">
                                                                <Plus size={12} strokeWidth={3} />
                                                            </div>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl">
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">
                                                {movimiento.origen_id ? 'No se encontraron ítems detallados.' : 'Origen de transacción no identificado (Venta antigua).'}
                                            </p>
                                            <p className="text-[9px] font-bold text-gray-400 text-center mt-1">Usa el monto manual abajo para aplicar el descuento.</p>
                                        </div>
                                    )
                                )}

                                {/* Olvidó Cliente */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">¿Olvidó agregar un cliente?</label>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button type="button" 
                                            onClick={() => {
                                                const item = consumoItems.find(i => i.nombre === 'Entrada Adulto');
                                                if (item) addConsumo(item);
                                            }}
                                            className="h-14 rounded-2xl border-2 border-sky-100 bg-sky-50 hover:bg-sky-100 text-sky-700 transition-all flex flex-col items-center justify-center gap-0.5 group active:scale-95 text-center"
                                        >
                                            <div className="flex items-center gap-2">
                                                <User size={16} className="group-hover:scale-110 transition-transform" />
                                                <span className="text-[10px] font-black uppercase tracking-widest">Adulto</span>
                                            </div>
                                            <span className="text-[9px] font-bold opacity-60">AGREGAR ENTRADA</span>
                                        </button>
                                        <button type="button" 
                                            onClick={() => {
                                                const item = consumoItems.find(i => i.nombre === 'Entrada Niño');
                                                if (item) addConsumo(item);
                                            }}
                                            className="h-14 rounded-2xl border-2 border-amber-100 bg-amber-50 hover:bg-amber-100 text-amber-700 transition-all flex flex-col items-center justify-center gap-0.5 group active:scale-95 text-center"
                                        >
                                            <div className="flex items-center gap-2">
                                                <User size={14} className="group-hover:scale-110 transition-transform" />
                                                <span className="text-[10px] font-black uppercase tracking-widest">Niño</span>
                                            </div>
                                            <span className="text-[9px] font-bold opacity-60">AGREGAR ENTRADA</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Selector de Consumos */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Seleccionar Consumos Faltantes</label>
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" size={16} />
                                        <input
                                            type="text" placeholder="Buscar producto o servicio..."
                                            className="w-full bg-gray-50 border border-gray-200 rounded-xl h-10 pl-10 pr-4 text-sm font-bold text-gray-700 focus:border-amber-400 focus:bg-white outline-none transition-all"
                                            value={consumoSearch}
                                            onChange={e => setConsumoSearch(e.target.value)}
                                        />
                                    </div>
                                    <div className="max-h-40 overflow-y-auto custom-scrollbar bg-gray-50 rounded-2xl border border-gray-100 divide-y divide-gray-100">
                                        {consumoLoading ? (
                                            <div className="p-6 flex justify-center"><Loader2 className="animate-spin text-amber-500" size={24} /></div>
                                        ) : filteredConsumos.length === 0 ? (
                                            <div className="p-4 text-center text-gray-400 text-xs font-bold">Sin resultados</div>
                                        ) : (
                                            filteredConsumos.map(item => {
                                                const sel = selectedConsumos.find(c => c.item.id === item.id && c.item.tipo === item.tipo);
                                                return (
                                                    <div key={`${item.tipo}-${item.id}`}
                                                        className={`flex items-center justify-between px-4 py-2.5 hover:bg-white transition-colors cursor-pointer ${sel ? 'bg-amber-50' : ''}`}
                                                        onClick={() => addConsumo(item)}>
                                                        <div className="flex items-center gap-3">
                                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.tipo === 'servicio' ? 'bg-violet-50 text-violet-500' : 'bg-sky-50 text-sky-500'}`}>
                                                                {item.tipo === 'servicio' ? <Zap size={14} /> : <Package size={14} />}
                                                            </div>
                                                            <div>
                                                                <p className="text-xs font-black text-gray-700">{item.nombre}</p>
                                                                <p className="text-[9px] font-bold text-gray-400 uppercase">{item.tipo}</p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-sm font-black text-gray-700">S/ {parseFloat(item.precio).toFixed(2)}</span>
                                                            {sel && (
                                                                <span className="bg-amber-500 text-white text-[10px] font-black w-6 h-6 rounded-lg flex items-center justify-center">{sel.cantidad}</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {/* Consumos seleccionados */}
                                {selectedConsumos.length > 0 && (
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Consumos Añadidos</label>
                                        <div className="space-y-1.5">
                                            {selectedConsumos.map(c => (
                                                <div key={`${c.item.tipo}-${c.item.id}`} className="flex items-center justify-between p-3 bg-amber-50 rounded-xl border border-amber-100">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-black text-gray-700">{c.cantidad} {c.item.nombre}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-black text-amber-600">S/ {(parseFloat(c.item.precio) * c.cantidad).toFixed(2)}</span>
                                                        <button type="button" onClick={() => removeConsumo(c.item)}
                                                            className="w-7 h-7 rounded-lg bg-rose-50 text-rose-500 flex items-center justify-center hover:bg-rose-100 transition-all">
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            <div className="flex items-center justify-between pt-2 border-t border-amber-100">
                                                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Total Reajuste</span>
                                                <span className="text-lg font-black text-amber-600">S/ {totalConsumos.toFixed(2)}</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Monto Manual (si no se seleccionan consumos) */}
                                {selectedConsumos.length === 0 && (
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">O ingresa un monto manual (S/)</label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-black text-lg pointer-events-none">S/</span>
                                            <input
                                                type="number" step="0.01"
                                                className="w-full bg-gray-50 border border-gray-200 rounded-xl h-14 pl-12 pr-4 text-2xl font-black text-gray-800 focus:border-amber-500 focus:bg-white outline-none transition-all"
                                                placeholder="0.00"
                                                value={reajusteForm.monto}
                                                onChange={e => setReajusteForm({...reajusteForm, monto: e.target.value})}
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Descripción */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Motivo del Reajuste</label>
                                    <textarea
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm text-gray-800 font-bold focus:border-amber-500 focus:bg-white outline-none transition-all min-h-[60px] resize-none"
                                        placeholder="Ej: Faltó cobrar limonada..."
                                        value={reajusteForm.descripcion}
                                        onChange={e => setReajusteForm({...reajusteForm, descripcion: e.target.value})}
                                    />
                                </div>

                                {/* Medio de Pago */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Medio de Pago</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {['efectivo', 'yape', 'mixto'].map(m => (
                                            <button key={m} type="button" onClick={() => setReajusteForm({...reajusteForm, medio_pago: m})}
                                                className={`h-10 rounded-xl border font-black text-[9px] uppercase tracking-widest transition-all ${
                                                    reajusteForm.medio_pago === m ? 'bg-amber-500 text-white border-amber-400 shadow-md' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                                }`}>
                                                {m}
                                            </button>
                                        ))}
                                    </div>
                                    
                                    {reajusteForm.medio_pago === 'mixto' && (
                                        <div className="grid grid-cols-2 gap-3 mt-3 animate-in fade-in slide-in-from-top-2">
                                            <div className="space-y-1">
                                                <label className="text-[8px] font-black text-gray-400 uppercase ml-1">Efectivo (S/)</label>
                                                <input type="number" step="0.01" className="w-full bg-white border border-gray-200 rounded-xl h-10 px-3 text-sm font-black text-gray-700 outline-none focus:border-amber-500 transition-all"
                                                    placeholder="0.00" value={reajusteForm.monto_efectivo} onChange={e => setReajusteForm({...reajusteForm, monto_efectivo: e.target.value})} />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[8px] font-black text-gray-400 uppercase ml-1">Yape (S/)</label>
                                                <input type="number" step="0.01" className="w-full bg-white border border-gray-200 rounded-xl h-10 px-3 text-sm font-black text-gray-700 outline-none focus:border-amber-500 transition-all"
                                                    placeholder="0.00" value={reajusteForm.monto_yape} onChange={e => setReajusteForm({...reajusteForm, monto_yape: e.target.value})} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
                                <div className="p-6 bg-sky-50 rounded-2xl border border-sky-100 flex gap-4 items-start">
                                    <Info className="text-sky-500 shrink-0 mt-0.5" size={18} />
                                    <div>
                                        <p className="text-[11px] font-black text-sky-950 uppercase tracking-wide leading-tight mb-2">Corrige un método de pago equivocado</p>
                                        <p className="text-[10px] font-bold text-sky-700 leading-relaxed">
                                            Usa esta opción si te equivocaste al registrar cómo pagó el cliente (ej. marcaste Efectivo pero era Yape). Esto ajustará automáticamente el arqueo de tu caja sin modificar el detalle de la venta original.
                                        </p>
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Elegir Nuevo Medio de Pago</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {['efectivo', 'yape', 'mixto'].map(m => (
                                            <button key={m} type="button" onClick={() => setCambioPagoForm({...cambioPagoForm, medio_pago: m})}
                                                className={`h-14 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest transition-all ${
                                                    cambioPagoForm.medio_pago === m ? 'bg-sky-500 text-white border-sky-400 shadow-xl shadow-sky-500/20 scale-[1.02]' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                                }`}>
                                                {m}
                                            </button>
                                        ))}
                                    </div>

                                    {cambioPagoForm.medio_pago === 'mixto' && (
                                        <div className="grid grid-cols-2 gap-3 mt-4 animate-in fade-in slide-in-from-top-2 p-4 bg-gray-50 border border-gray-200 rounded-2xl">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-black text-gray-400 uppercase ml-1">Efectivo (S/)</label>
                                                <input type="number" step="0.01" className="w-full bg-white border border-gray-200 rounded-xl h-12 px-3 text-base font-black text-gray-700 outline-none focus:border-sky-500 transition-all shadow-sm"
                                                    placeholder="0.00" value={cambioPagoForm.monto_efectivo} onChange={e => setCambioPagoForm({...cambioPagoForm, monto_efectivo: e.target.value})} />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-black text-gray-400 uppercase ml-1">Yape (S/)</label>
                                                <input type="number" step="0.01" className="w-full bg-white border border-gray-200 rounded-xl h-12 px-3 text-base font-black text-gray-700 outline-none focus:border-sky-500 transition-all shadow-sm"
                                                    placeholder="0.00" value={cambioPagoForm.monto_yape} onChange={e => setCambioPagoForm({...cambioPagoForm, monto_yape: e.target.value})} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer Button */}
                    <div className="p-6 border-t border-gray-100 shrink-0">
                        {reajusteMode === 'items' ? (
                            <button onClick={handleReajuste} disabled={loading || (selectedConsumos.length === 0 && (!reajusteForm.monto || parseFloat(reajusteForm.monto) <= 0))}
                                className="w-full h-14 bg-amber-500 text-white font-black text-[11px] uppercase tracking-[0.3em] rounded-2xl hover:bg-amber-600 transition-all active:scale-95 shadow-xl flex items-center justify-center gap-3 disabled:opacity-40 disabled:cursor-not-allowed">
                                {loading ? <Loader2 className="animate-spin" /> : <><RefreshCcw size={18} /> Aplicar Reajuste</>}
                            </button>
                        ) : (
                            <button onClick={handleCambiarPago} disabled={loading}
                                className="w-full h-14 bg-sky-500 text-white font-black text-[11px] uppercase tracking-[0.3em] rounded-2xl hover:bg-sky-600 transition-all active:scale-95 shadow-xl shadow-sky-500/30 flex items-center justify-center gap-3 disabled:opacity-40 disabled:cursor-not-allowed">
                                {loading ? <Loader2 className="animate-spin" /> : <><Save size={18} /> Guardar Nuevo Método</>}
                            </button>
                        )}
                    </div>
                </div>
            </div>,
            document.body
        );
    }

    // --- EDIT MODE (Manual Movements) ---
    const isIngreso = form.tipo === 'ingreso';
    const accentColor = isIngreso ? 'emerald' : 'rose';
    const Icon = isIngreso ? TrendingUp : TrendingDown;

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onClose} />
            <div className={`relative w-full max-w-md bg-white border border-gray-200 rounded-[3rem] p-10 overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200`}>
                <div className={`absolute top-0 right-0 w-48 h-48 bg-${accentColor}-500/10 blur-[80px] -mr-12 -mt-12 pointer-events-none`}></div>
                
                <div className="mb-8 flex items-center justify-between relative z-10">
                    <div className="flex items-center gap-4">
                        <div className={`w-14 h-14 bg-${accentColor}-50 rounded-2xl flex items-center justify-center text-${accentColor}-600 border border-${accentColor}-100 shadow-lg`}>
                            <Icon size={28} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-gray-900 tracking-tighter">Editar <span className={`text-${accentColor}-600`}>{isIngreso ? 'Ingreso' : 'Egreso'}</span></h2>
                            <p className="text-gray-400 font-black uppercase tracking-[0.2em] text-[9px] mt-1">MODIFICAR REGISTRO DE CAJA</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-gray-100 transition-all border border-gray-200">
                        <X size={20} />
                    </button>
                </div>

                {error && (
                    <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl flex items-center gap-3">
                        <AlertCircle size={18} className="shrink-0" />
                        <p className="text-[10px] font-black uppercase tracking-widest">{error}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Monto (S/)</label>
                        <div className="relative">
                            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 font-black text-lg pointer-events-none">S/</span>
                            <input
                                required type="number" step="0.01" autoFocus
                                className={`w-full bg-gray-50 border border-gray-200 rounded-2xl h-16 pl-14 pr-6 text-3xl font-black text-gray-800 focus:border-${accentColor}-500 focus:bg-white focus:ring-4 focus:ring-${accentColor}-500/10 outline-none transition-all`}
                                placeholder="0.00"
                                value={form.monto}
                                onChange={e => setForm({ ...form, monto: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Concepto / Descripción</label>
                        <textarea
                            required
                            className={`w-full bg-gray-50 border border-gray-200 rounded-2xl p-4 text-sm text-gray-800 font-bold focus:border-${accentColor}-500 focus:bg-white focus:ring-4 focus:ring-${accentColor}-500/10 outline-none transition-all min-h-[80px] resize-none uppercase`}
                            placeholder="Ej: Pago de Luz, Proveedor, etc."
                            value={form.descripcion}
                            onChange={e => setForm({ ...form, descripcion: e.target.value })}
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">Medio de Pago</label>
                        <div className="grid grid-cols-3 gap-2">
                            {['efectivo', 'yape', 'mixto'].map(m => (
                                <button key={m} type="button" onClick={() => setForm({ ...form, medio_pago: m })}
                                    className={`h-10 rounded-xl border font-black text-[9px] uppercase tracking-widest transition-all ${
                                        form.medio_pago === m
                                            ? `bg-${accentColor}-600 text-white border-${accentColor}-500 shadow-md`
                                            : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                    }`}>
                                    {m}
                                </button>
                            ))}
                        </div>
                        
                        {form.medio_pago === 'mixto' && (
                            <div className={`grid grid-cols-2 gap-3 mt-3 animate-in fade-in slide-in-from-top-2`}>
                                <div className="space-y-1">
                                    <label className="text-[8px] font-black text-gray-400 uppercase ml-2">Efectivo (S/)</label>
                                    <input type="number" step="0.01" className={`w-full bg-gray-50 border border-gray-200 rounded-xl h-12 px-4 text-base font-black text-gray-800 outline-none focus:border-${accentColor}-500 transition-all`}
                                        placeholder="0.00" value={form.monto_efectivo} onChange={e => setForm({...form, monto_efectivo: e.target.value})} />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[8px] font-black text-gray-400 uppercase ml-2">Yape (S/)</label>
                                    <input type="number" step="0.01" className={`w-full bg-gray-50 border border-gray-200 rounded-xl h-12 px-4 text-base font-black text-gray-800 outline-none focus:border-${accentColor}-500 transition-all`}
                                        placeholder="0.00" value={form.monto_yape} onChange={e => setForm({...form, monto_yape: e.target.value})} />
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col gap-3 mt-4">
                        {can('caja.editar_movimiento') && (
                            <button type="submit" disabled={loading || deleteLoading}
                                className={`w-full h-14 bg-${accentColor}-600 text-white font-black text-[10px] uppercase tracking-[0.3em] rounded-2xl hover:bg-${accentColor}-500 transition-all active:scale-95 shadow-xl flex items-center justify-center gap-3 disabled:opacity-50`}>
                                {loading ? <Loader2 className="animate-spin" /> : <><Save size={18} /> Guardar Cambios</>}
                            </button>
                        )}

                        {can('caja.anular_movimiento') && (
                            <button type="button" onClick={handleDelete} disabled={loading || deleteLoading}
                                className="w-full h-12 bg-white text-rose-500 font-black text-[10px] uppercase tracking-widest rounded-2xl border border-rose-100 hover:bg-rose-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                                {deleteLoading ? <Loader2 className="animate-spin w-4 h-4" /> : <><Trash2 size={14} /> Anular Movimiento</>}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default EditarMovimientoModal;
