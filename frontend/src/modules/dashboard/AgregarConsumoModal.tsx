import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { X, Search, Package, Zap, Plus, Minus, Loader2, CheckCircle2, ShoppingCart } from 'lucide-react';
import ComandaTicket from './ComandaTicket';

interface Item {
    id: number;
    nombre: string;
    precio: string;
    tipo: 'producto' | 'servicio';
    stock?: number;
    categoria?: string;
    requiere_preparacion?: boolean;
}

interface SelectedEntry {
    item: Item;
    cantidad: number;
}

interface AgregarConsumoModalProps {
    visitaId: number;
    clienteNombre: string;
    llaves: string;
    totalPersonas?: number;
    onClose: () => void;
    onSuccess: () => void;
}

const AgregarConsumoModal = ({ visitaId, clienteNombre, llaves, totalPersonas, onClose, onSuccess }: AgregarConsumoModalProps) => {
    const [items, setItems] = useState<Item[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [selected, setSelected] = useState<Record<string, SelectedEntry>>({});
    const [success, setSuccess] = useState(false);
    const [showComanda, setShowComanda] = useState(false);
    const [comandaData, setComandaData] = useState<{ itemNombre: string; cantidad: number }[] | null>(null);

    useEffect(() => {
        fetchItems();
    }, []);

    const fetchItems = async () => {
        try {
            const res = await api.get('/inventario');

            const allItems = res.data
                .filter((item: any) => !item.nombre.toLowerCase().includes('multa'))
                .map((item: any) => ({
                    id: item.id,
                    nombre: item.nombre,
                    precio: item.precio,
                    tipo: item.tipo === 'servicio' ? 'servicio' : 'producto',
                    stock: item.inventario?.stock_actual || 0,
                    categoria: item.categoria || (item.tipo === 'servicio' ? 'Servicio' : 'General'),
                    requiere_preparacion: item.requiere_preparacion === true || item.requiere_preparacion === 1 || item.requiere_preparacion === '1'
                }));

            setItems(allItems);
        } catch (error) {
            console.error('Error al cargar items:', error);
        } finally {
            setLoading(false);
        }
    };

    const filteredItems = items.filter(item =>
        item.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.categoria?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const getKey = (item: Item) => `${item.tipo}-${item.id}`;

    const addItem = (item: Item) => {
        if (item.tipo === 'producto' && !item.requiere_preparacion && (item.stock || 0) <= 0) return;

        const key = getKey(item);
        setSelected(prev => {
            const existing = prev[key];
            if (existing) {
                if (item.tipo === 'producto' && !item.requiere_preparacion && existing.cantidad >= (item.stock || 0)) return prev;
                return { ...prev, [key]: { ...existing, cantidad: existing.cantidad + 1 } };
            }
            return { ...prev, [key]: { item, cantidad: 1 } };
        });
        setSearchTerm('');
    };

    const decreaseItem = (item: Item) => {
        const key = getKey(item);
        setSelected(prev => {
            const existing = prev[key];
            if (!existing) return prev;
            if (existing.cantidad <= 1) {
                const next = { ...prev };
                delete next[key];
                return next;
            }
            return { ...prev, [key]: { ...existing, cantidad: existing.cantidad - 1 } };
        });
    };

    const removeItem = (item: Item) => {
        const key = getKey(item);
        setSelected(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    const selectedEntries = Object.values(selected);
    const totalItems = selectedEntries.reduce((sum, e) => sum + e.cantidad, 0);
    const totalPrecio = selectedEntries.reduce((sum, e) => sum + parseFloat(e.item.precio) * e.cantidad, 0);

    const handleAgregar = async () => {
        if (selectedEntries.length === 0) return;
        setSaving(true);
        try {
            const productosParaComanda: { itemNombre: string; cantidad: number }[] = [];

            for (const entry of selectedEntries) {
                await api.post('/consumos', {
                    visita_id: visitaId,
                    producto_id: entry.item.tipo === 'producto' ? entry.item.id : null,
                    servicio_id: entry.item.tipo === 'servicio' ? entry.item.id : null,
                    cantidad: entry.cantidad
                });

                if (entry.item.tipo === 'producto' && entry.item.requiere_preparacion) {
                    productosParaComanda.push({
                        itemNombre: entry.item.nombre,
                        cantidad: entry.cantidad
                    });
                }
            }

            if (productosParaComanda.length > 0) {
                setComandaData(productosParaComanda);
                setShowComanda(true);
            } else {
                setSuccess(true);
                setTimeout(() => {
                    onSuccess();
                }, 1000);
            }
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al agregar consumo');
        } finally {
            setSaving(false);
        }
    };

    // If showing comanda ticket, render it for the first product (simplified)
    if (showComanda && comandaData && comandaData.length > 0) {
        return (
            <ComandaTicket
                items={comandaData.map(c => ({ cantidad: c.cantidad, nombre: c.itemNombre }))}
                clienteNombre={clienteNombre}
                llaves={llaves}
                totalPersonas={totalPersonas || 1}
                hora={new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                onClose={() => {
                    setShowComanda(false);
                    onSuccess();
                }}
                onPrintAndClose={() => {
                    setShowComanda(false);
                    onSuccess();
                }}
            />
        );
    }

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-[#064e3b]/80 animate-fade-in" onClick={onClose}>
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460] max-w-3xl w-full rounded-[2rem] border border-cyan-500/20 shadow-[0_0_80px_-20px_rgba(0,255,255,0.15)] overflow-hidden animate-slide-up flex flex-col max-h-[85vh]"
            >
                
                {/* Header */}
                <div className="px-6 py-4 border-b border-cyan-500/10 flex justify-between items-center shrink-0 bg-gradient-to-r from-cyan-500/5 to-transparent">
                    <div>
                        <h2 className="text-xl font-black text-white tracking-tight leading-tight flex items-center gap-3">
                            <div className="w-8 h-8 bg-cyan-500/20 rounded-xl flex items-center justify-center border border-cyan-500/30">
                                <ShoppingCart size={16} className="text-cyan-400" />
                            </div>
                            Agregar Consumo
                        </h2>
                        <p className="text-cyan-400 font-black text-[10px] uppercase tracking-[0.3em] mt-1 ml-11">{clienteNombre}</p>
                    </div>
                    <button onClick={onClose} className="p-2.5 hover:bg-white/10 rounded-xl text-white/30 hover:text-white transition-all border border-white/5 hover:border-white/20">
                        <X size={20} />
                    </button>
                </div>

                <div className="px-6 py-4 space-y-4 overflow-y-auto custom-scrollbar flex-1">
                    {success ? (
                        <div className="flex flex-col items-center justify-center py-16 animate-fade-in">
                            <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mb-4 border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.3)]">
                                <CheckCircle2 size={40} className="text-emerald-400" />
                            </div>
                            <p className="text-xl font-black text-white">Â¡Consumos agregados!</p>
                            <p className="text-emerald-400 text-xs font-bold uppercase tracking-widest mt-1">Registrado correctamente</p>
                        </div>
                    ) : (
                        <>
                            {/* Buscador */}
                            <div className="relative group">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-cyan-400 transition-colors duration-300" size={18} />
                                <input
                                    type="text"
                                    placeholder="Buscar producto o servicio..."
                                    className="w-full bg-white/5 border-2 border-white/10 rounded-xl py-3 pl-11 pr-4 text-white placeholder-white/25 focus:outline-none focus:border-cyan-500/50 focus:bg-white/10 focus:shadow-[0_0_20px_rgba(0,255,255,0.1)] transition-all duration-300 font-bold text-sm"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>

                            {/* Grid de productos */}
                            <div className="overflow-y-auto custom-scrollbar" style={{ maxHeight: '35vh' }}>
                                {loading ? (
                                    <div className="flex justify-center items-center h-[200px]">
                                        <Loader2 className="animate-spin text-cyan-400 w-10 h-10" />
                                    </div>
                                ) : (
                                    filteredItems.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center h-[200px] text-white/20">
                                            <Search size={48} className="mb-3 opacity-50" strokeWidth={1.5} />
                                            <p className="font-bold text-lg">Sin resultados</p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-3 gap-2.5 pb-2">
                                            {filteredItems.map((item) => {
                                                const key = getKey(item);
                                                const entry = selected[key];
                                                const isSelected = !!entry;
                                                const cantidad = entry?.cantidad || 0;
                                                return (
                                                    <button
                                                        key={key}
                                                        disabled={item.tipo === 'producto' && !item.requiere_preparacion && (item.stock || 0) <= 0}
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            addItem(item);
                                                        }}
                                                        className={`flex flex-col items-center justify-center p-3 rounded-2xl border-2 transition-all duration-200 active:scale-95 relative overflow-hidden w-full text-center disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed ${isSelected
                                                            ? 'bg-gradient-to-br from-cyan-500/30 to-cyan-600/20 border-cyan-400 shadow-[0_0_25px_rgba(0,255,255,0.15)]'
                                                            : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/10'
                                                            }`}
                                                    >
                                                        {/* Icono del tipo */}
                                                        <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center mb-2 transition-colors ${isSelected 
                                                            ? 'bg-cyan-400/20 text-cyan-300 shadow-[0_0_15px_rgba(0,255,255,0.2)]' 
                                                            : (item.tipo === 'servicio' ? 'bg-purple-500/15 text-purple-400' : 'bg-amber-500/15 text-amber-400')}`}>
                                                            {item.tipo === 'servicio' ? <Zap size={20} /> : <Package size={20} />}
                                                        </div>
                                                        
                                                        {/* Nombre y CategorÃ­a */}
                                                        <div className="flex flex-col gap-0.5">
                                                            <p className={`font-black text-[11px] leading-tight ${isSelected ? 'text-white' : 'text-white/70'}`}>{item.nombre}</p>
                                                            <p className={`text-[8px] font-black uppercase tracking-widest ${isSelected ? 'text-cyan-200' : 'text-cyan-500/40'}`}>{item.categoria}</p>
                                                        </div>
                                                        
                                                        {/* Precio */}
                                                        <p className={`font-black tracking-tight text-sm mt-1 ${isSelected ? 'text-cyan-300' : 'text-cyan-400/60'}`}>
                                                            S/ {parseFloat(item.precio).toFixed(2)}
                                                        </p>
                                                        
                                                        {/* Stock para productos no seleccionados */}
                                                        {item.tipo === 'producto' && !isSelected && (
                                                            <div className="mt-0.5">
                                                                <span className="text-[7px] font-black bg-white/5 text-white/25 px-1.5 py-0.5 rounded uppercase tracking-widest border border-white/5">
                                                                    Disp: {item.stock}
                                                                </span>
                                                            </div>
                                                        )}
                                                        
                                                        {/* Controles de cantidad cuando estÃ¡ seleccionado */}
                                                        {isSelected && (
                                                            <div className="flex items-center gap-2 mt-2 w-full justify-center" onClick={(e) => e.stopPropagation()}>
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.preventDefault();
                                                                        e.stopPropagation();
                                                                        decreaseItem(item);
                                                                    }}
                                                                    className="w-9 h-9 bg-rose-500/80 text-white rounded-xl flex items-center justify-center active:scale-90 hover:bg-rose-500 transition-all shadow-lg"
                                                                >
                                                                    <Minus size={16} strokeWidth={4} />
                                                                </button>
                                                                <span className="text-lg font-black text-white min-w-[30px] text-center">{cantidad}</span>
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.preventDefault();
                                                                        e.stopPropagation();
                                                                        addItem(item);
                                                                    }}
                                                                    className="w-9 h-9 bg-cyan-500/80 text-white rounded-xl flex items-center justify-center active:scale-90 hover:bg-cyan-500 transition-all shadow-lg"
                                                                >
                                                                    <Plus size={16} strokeWidth={4} />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )
                                )}
                            </div>

                            {/* Panel de seleccionados */}
                            {selectedEntries.length > 0 && (
                                <div className="bg-white/5 p-4 rounded-2xl border border-cyan-500/20 shadow-[0_0_30px_rgba(0,255,255,0.05)] space-y-3 shrink-0">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-cyan-400">
                                            <ShoppingCart size={16} />
                                            <span className="text-[10px] font-black uppercase tracking-[0.2em]">Seleccionados ({totalItems})</span>
                                        </div>
                                        <p className="text-lg font-black text-cyan-300 tracking-tighter">
                                            Total: <span className="text-white">S/ {totalPrecio.toFixed(2)}</span>
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2 max-h-[70px] overflow-y-auto custom-scrollbar">
                                        {selectedEntries.map((entry) => (
                                            <div key={getKey(entry.item)} className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-xl border border-white/10">
                                                <span className="text-[11px] font-black text-white/80">{entry.cantidad}x {entry.item.nombre}</span>
                                                <span className="text-[11px] font-black text-cyan-400">S/ {(parseFloat(entry.item.precio) * entry.cantidad).toFixed(2)}</span>
                                                <button
                                                    onClick={() => removeItem(entry.item)}
                                                    className="w-7 h-7 flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors active:scale-90 ml-1"
                                                >
                                                    <X size={14} strokeWidth={3} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* BotÃ³n confirmar */}
                            <button
                                disabled={selectedEntries.length === 0 || saving}
                                onClick={handleAgregar}
                                className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 disabled:from-white/5 disabled:to-white/5 disabled:text-white/20 disabled:border-white/5 disabled:shadow-none text-white font-black py-4 rounded-2xl shadow-[0_10px_40px_-10px_rgba(16,185,129,0.5)] hover:shadow-[0_15px_50px_-10px_rgba(16,185,129,0.6)] transition-all flex items-center justify-center gap-3 active:scale-[0.98] text-lg tracking-tight shrink-0 border border-emerald-400/30"
                            >
                                {saving ? <Loader2 className="animate-spin w-6 h-6" /> : (
                                    <>
                                        <CheckCircle2 size={20} />
                                        Confirmar {totalItems > 0 ? `(${totalItems})` : ''} Consumo{totalItems > 1 ? 's' : ''}
                                    </>
                                )}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default AgregarConsumoModal;

