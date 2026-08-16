import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { X, Search, Package, Zap, Plus, Minus, Loader2, CheckCircle2, ShoppingCart, AlertCircle, Key, Users } from 'lucide-react';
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

const TODAS = 'Todos';

const AgregarConsumoModal = ({ visitaId, clienteNombre, llaves, totalPersonas, onClose, onSuccess }: AgregarConsumoModalProps) => {
    const [items, setItems] = useState<Item[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [categoriaActiva, setCategoriaActiva] = useState(TODAS);
    const [selected, setSelected] = useState<Record<string, SelectedEntry>>({});
    const [success, setSuccess] = useState(false);
    const [showComanda, setShowComanda] = useState(false);
    const [comandaData, setComandaData] = useState<{ itemNombre: string; cantidad: number }[] | null>(null);
    const [aviso, setAviso] = useState<string | null>(null);

    const searchInputRef = useRef<HTMLInputElement>(null);
    const avisoTimer = useRef<number | null>(null);

    useEffect(() => {
        fetchItems();
    }, []);

    // Limpiar el temporizador del aviso si el modal se cierra antes de que expire
    useEffect(() => {
        return () => {
            if (avisoTimer.current) window.clearTimeout(avisoTimer.current);
        };
    }, []);

    const mostrarAviso = (mensaje: string) => {
        setAviso(mensaje);
        if (avisoTimer.current) window.clearTimeout(avisoTimer.current);
        avisoTimer.current = window.setTimeout(() => setAviso(null), 2500);
    };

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

    const categorias = [TODAS, ...Array.from(new Set(items.map(i => i.categoria || 'General')))];

    const buscarItems = (texto: string) => {
        const termino = texto.toLowerCase();
        return items.filter(item => {
            const coincideBusqueda = item.nombre.toLowerCase().includes(termino) ||
                (item.categoria?.toLowerCase().includes(termino) ?? false);
            // Al buscar por texto se ignora la categoría activa: el cajero espera encontrarlo igual
            const coincideCategoria = categoriaActiva === TODAS || texto.trim() !== '' ||
                (item.categoria || 'General') === categoriaActiva;
            return coincideBusqueda && coincideCategoria;
        });
    };

    const filteredItems = buscarItems(searchTerm);

    const getKey = (item: Item) => `${item.tipo}-${item.id}`;

    const addItem = (item: Item) => {
        const key = getKey(item);
        const existing = selected[key];
        // Los servicios y los productos de preparación no descuentan stock: no tienen tope
        const limitadoPorStock = item.tipo === 'producto' && !item.requiere_preparacion;
        const stock = item.stock || 0;

        if (limitadoPorStock && stock <= 0) {
            mostrarAviso(`${item.nombre} no tiene stock disponible`);
            return;
        }

        if (limitadoPorStock && existing && existing.cantidad >= stock) {
            mostrarAviso(`Solo quedan ${stock} de ${item.nombre}`);
            return;
        }

        setSelected(prev => {
            const actual = prev[key];
            return actual
                ? { ...prev, [key]: { ...actual, cantidad: actual.cantidad + 1 } }
                : { ...prev, [key]: { item, cantidad: 1 } };
        });

        // Dejar el buscador limpio y enfocado para escribir el siguiente producto
        setSearchTerm('');
        setAviso(null);
        searchInputRef.current?.focus();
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
        searchInputRef.current?.focus();
    };

    const removeItem = (item: Item) => {
        const key = getKey(item);
        setSelected(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
        });
        searchInputRef.current?.focus();
    };

    const selectedEntries = Object.values(selected);
    const totalItems = selectedEntries.reduce((sum, e) => sum + e.cantidad, 0);
    const totalPrecio = selectedEntries.reduce((sum, e) => sum + parseFloat(e.item.precio) * e.cantidad, 0);

    /**
     * Enter en el buscador:
     * - con texto escrito, agrega el primer resultado; si no hay coincidencias solo avisa.
     *   Nunca confirma mientras haya algo escrito: al teclear rápido el Enter puede llegar
     *   antes de que React actualice el estado, y una confirmación accidental cobraría
     *   consumos al cliente equivocado.
     * - solo con el buscador vacío, confirma el consumo.
     */
    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();

        // Se lee del DOM, no del estado: es el único valor garantizado al día
        const texto = e.currentTarget.value.trim();

        if (texto) {
            const coincidencias = buscarItems(texto);
            if (coincidencias.length > 0) {
                addItem(coincidencias[0]);
            } else {
                mostrarAviso(`Sin resultados para "${texto}"`);
            }
            return;
        }

        if (selectedEntries.length > 0 && !saving) {
            handleAgregar();
        }
    };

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
                className="bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460] max-w-6xl w-full h-[85vh] rounded-[2rem] border border-cyan-500/20 shadow-[0_0_80px_-20px_rgba(0,255,255,0.15)] overflow-hidden animate-slide-up flex flex-col"
            >

                {/* Header */}
                <div className="px-6 py-4 border-b border-cyan-500/10 flex justify-between items-center shrink-0 bg-gradient-to-r from-cyan-500/5 to-transparent">
                    <div className="min-w-0">
                        <h2 className="text-xl font-black text-white tracking-tight leading-tight flex items-center gap-3">
                            <div className="w-8 h-8 shrink-0 bg-cyan-500/20 rounded-xl flex items-center justify-center border border-cyan-500/30">
                                <ShoppingCart size={16} className="text-cyan-400" />
                            </div>
                            Agregar Consumo
                        </h2>
                        <div className="flex items-center gap-3 mt-1 ml-11 text-[10px] font-black uppercase tracking-[0.2em] text-cyan-400">
                            <span className="truncate max-w-[280px]">{clienteNombre}</span>
                            {llaves && (
                                <span className="flex items-center gap-1 text-white/40 shrink-0">
                                    <Key size={11} /> {llaves}
                                </span>
                            )}
                            <span className="flex items-center gap-1 text-white/40 shrink-0">
                                <Users size={11} /> {totalPersonas || 1}
                            </span>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2.5 shrink-0 hover:bg-white/10 rounded-xl text-white/30 hover:text-white transition-all border border-white/5 hover:border-white/20">
                        <X size={20} />
                    </button>
                </div>

                {success ? (
                    <div className="flex-1 flex flex-col items-center justify-center animate-fade-in">
                        <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mb-4 border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.3)]">
                            <CheckCircle2 size={40} className="text-emerald-400" />
                        </div>
                        <p className="text-xl font-black text-white">¡Consumos agregados!</p>
                        <p className="text-emerald-400 text-xs font-bold uppercase tracking-widest mt-1">Registrado correctamente</p>
                    </div>
                ) : (
                    <div className="flex-1 flex flex-col lg:flex-row min-h-0">

                        {/* ---------- Columna izquierda: catálogo ---------- */}
                        <div className="flex-1 flex flex-col min-h-0 lg:border-r border-cyan-500/10">

                            <div className="px-6 pt-4 pb-3 space-y-3 shrink-0">
                                {/* Buscador */}
                                <div className="relative group">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-cyan-400 transition-colors duration-300" size={18} />
                                    <input
                                        ref={searchInputRef}
                                        autoFocus
                                        type="text"
                                        placeholder="Buscar producto o servicio..."
                                        className="w-full bg-white/5 border-2 border-white/10 rounded-xl py-3 pl-11 pr-4 text-white placeholder-white/25 focus:outline-none focus:border-cyan-500/50 focus:bg-white/10 focus:shadow-[0_0_20px_rgba(0,255,255,0.1)] transition-all duration-300 font-bold text-sm"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        onKeyDown={handleSearchKeyDown}
                                    />
                                </div>

                                {/* Aviso cuando se alcanza el tope de stock */}
                                {aviso && (
                                    <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl px-4 py-2.5 animate-fade-in">
                                        <AlertCircle size={14} className="shrink-0" />
                                        <span className="text-[11px] font-black uppercase tracking-widest">{aviso}</span>
                                    </div>
                                )}

                                {/* Filtros por categoría */}
                                {!loading && categorias.length > 2 && (
                                    <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-1">
                                        {categorias.map(cat => (
                                            <button
                                                key={cat}
                                                type="button"
                                                onClick={() => { setCategoriaActiva(cat); searchInputRef.current?.focus(); }}
                                                className={`px-3 py-1.5 shrink-0 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-all ${categoriaActiva === cat
                                                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                                                    : 'bg-white/5 border-white/10 text-white/40 hover:text-white/70 hover:border-white/20'
                                                    }`}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Grilla de productos */}
                            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-6 pb-4">
                                {loading ? (
                                    <div className="flex justify-center items-center h-full">
                                        <Loader2 className="animate-spin text-cyan-400 w-10 h-10" />
                                    </div>
                                ) : filteredItems.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-full text-white/20">
                                        <Search size={48} className="mb-3 opacity-50" strokeWidth={1.5} />
                                        <p className="font-bold text-lg">Sin resultados</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                                        {filteredItems.map((item) => {
                                            const key = getKey(item);
                                            const entry = selected[key];
                                            const isSelected = !!entry;
                                            const cantidad = entry?.cantidad || 0;
                                            const agotado = item.tipo === 'producto' && !item.requiere_preparacion && (item.stock || 0) <= 0;
                                            return (
                                                <button
                                                    key={key}
                                                    disabled={agotado}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        addItem(item);
                                                    }}
                                                    className={`flex flex-col items-center justify-start p-2.5 rounded-xl border-2 transition-all duration-200 active:scale-95 relative overflow-hidden w-full text-center disabled:opacity-40 disabled:grayscale disabled:cursor-not-allowed ${isSelected
                                                        ? 'bg-gradient-to-br from-cyan-500/30 to-cyan-600/20 border-cyan-400 shadow-[0_0_25px_rgba(0,255,255,0.15)]'
                                                        : 'bg-white/5 border-white/10 hover:border-white/20 hover:bg-white/10'
                                                        }`}
                                                >
                                                    <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center mb-1.5 transition-colors ${isSelected
                                                        ? 'bg-cyan-400/20 text-cyan-300 shadow-[0_0_15px_rgba(0,255,255,0.2)]'
                                                        : (item.tipo === 'servicio' ? 'bg-purple-500/15 text-purple-400' : 'bg-amber-500/15 text-amber-400')}`}>
                                                        {item.tipo === 'servicio' ? <Zap size={16} /> : <Package size={16} />}
                                                    </div>

                                                    <p className={`font-black text-[10px] leading-tight line-clamp-2 ${isSelected ? 'text-white' : 'text-white/70'}`}>
                                                        {item.nombre}
                                                    </p>

                                                    <p className={`font-black tracking-tight text-[13px] mt-1 ${isSelected ? 'text-cyan-300' : 'text-cyan-400/60'}`}>
                                                        S/ {parseFloat(item.precio).toFixed(2)}
                                                    </p>

                                                    {item.tipo === 'producto' && (
                                                        <span className={`mt-1 text-[7px] font-black px-1.5 py-0.5 rounded uppercase tracking-widest border ${agotado
                                                            ? 'bg-rose-500/10 text-rose-400/70 border-rose-500/20'
                                                            : 'bg-white/5 text-white/25 border-white/5'
                                                            }`}>
                                                            {item.requiere_preparacion ? 'Preparación' : (agotado ? 'Agotado' : `Disp: ${item.stock}`)}
                                                        </span>
                                                    )}

                                                    {/* Contador: la cantidad se ajusta en el ticket */}
                                                    {isSelected && (
                                                        <div className="absolute top-1.5 right-1.5 min-w-[22px] h-[22px] px-1.5 bg-cyan-400 text-[#0f3460] rounded-lg flex items-center justify-center shadow-[0_0_12px_rgba(0,255,255,0.4)]">
                                                            <span className="text-[11px] font-black leading-none">{cantidad}</span>
                                                        </div>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* ---------- Columna derecha: ticket fijo ---------- */}
                        <div className="w-full lg:w-[340px] shrink-0 flex flex-col min-h-0 max-h-[45%] lg:max-h-none bg-[#0f3460]/40 border-t lg:border-t-0 border-cyan-500/10">

                            <div className="px-4 py-3 border-b border-cyan-500/10 flex items-center justify-between shrink-0">
                                <div className="flex items-center gap-2 text-cyan-400">
                                    <ShoppingCart size={15} />
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Ticket</span>
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-widest text-white/40">
                                    {totalItems} {totalItems === 1 ? 'ítem' : 'ítems'}
                                </span>
                            </div>

                            {/* Líneas del ticket */}
                            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-2">
                                {selectedEntries.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-white/15 gap-2 py-8">
                                        <ShoppingCart size={36} strokeWidth={1.5} />
                                        <p className="text-[10px] font-black uppercase tracking-widest text-center px-4">
                                            Busca y elige productos
                                        </p>
                                    </div>
                                ) : (
                                    selectedEntries.map((entry) => (
                                        <div key={getKey(entry.item)} className="flex items-center gap-2 bg-white/5 p-2 rounded-xl border border-white/10">
                                            <button
                                                type="button"
                                                onClick={() => decreaseItem(entry.item)}
                                                className="w-7 h-7 shrink-0 bg-rose-500/80 text-white rounded-lg flex items-center justify-center active:scale-90 hover:bg-rose-500 transition-all"
                                                aria-label={`Quitar uno de ${entry.item.nombre}`}
                                            >
                                                <Minus size={13} strokeWidth={4} />
                                            </button>
                                            <span className="text-sm font-black text-white min-w-[18px] text-center">{entry.cantidad}</span>
                                            <button
                                                type="button"
                                                onClick={() => addItem(entry.item)}
                                                className="w-7 h-7 shrink-0 bg-cyan-500/80 text-white rounded-lg flex items-center justify-center active:scale-90 hover:bg-cyan-500 transition-all"
                                                aria-label={`Agregar uno de ${entry.item.nombre}`}
                                            >
                                                <Plus size={13} strokeWidth={4} />
                                            </button>

                                            <div className="flex-1 min-w-0 ml-1">
                                                <p className="text-[11px] font-black text-white/80 truncate">{entry.item.nombre}</p>
                                                <p className="text-[11px] font-black text-cyan-400">
                                                    S/ {(parseFloat(entry.item.precio) * entry.cantidad).toFixed(2)}
                                                </p>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => removeItem(entry.item)}
                                                className="w-7 h-7 shrink-0 flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors active:scale-90"
                                                aria-label={`Eliminar ${entry.item.nombre}`}
                                            >
                                                <X size={14} strokeWidth={3} />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Total + confirmar: anclados al pie */}
                            <div className="p-4 border-t border-cyan-500/10 shrink-0 space-y-3 bg-[#0f3460]/60">
                                <div className="flex items-baseline justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Total</span>
                                    <span className="text-2xl font-black text-white tracking-tighter">S/ {totalPrecio.toFixed(2)}</span>
                                </div>

                                <button
                                    disabled={selectedEntries.length === 0 || saving}
                                    onClick={handleAgregar}
                                    className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 disabled:from-white/5 disabled:to-white/5 disabled:text-white/20 disabled:border-white/5 disabled:shadow-none text-white font-black py-3.5 rounded-2xl shadow-[0_10px_40px_-10px_rgba(16,185,129,0.5)] hover:shadow-[0_15px_50px_-10px_rgba(16,185,129,0.6)] transition-all flex items-center justify-center gap-2 active:scale-[0.98] text-base tracking-tight border border-emerald-400/30"
                                >
                                    {saving ? <Loader2 className="animate-spin w-6 h-6" /> : (
                                        <>
                                            <CheckCircle2 size={18} />
                                            Confirmar {totalItems > 0 ? `(${totalItems})` : ''}
                                            {selectedEntries.length > 0 && (
                                                <kbd className="ml-1 text-[9px] font-black uppercase tracking-widest bg-black/20 border border-white/20 rounded-md px-1.5 py-0.5">Enter</kbd>
                                            )}
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};

export default AgregarConsumoModal;
