import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { X, Search, Package, Plus, Minus, Loader2, CheckCircle2, ShoppingCart, User, CreditCard, Wallet } from 'lucide-react';

interface Product {
    id: number;
    nombre: string;
    precio: string;
    stock: number;
    categoria?: string;
    requiere_preparacion?: boolean;
}

interface CartItem extends Product {
    cantidad: number;
}

interface VentaDirectaModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const VentaDirectaModal = ({ onClose, onSuccess }: VentaDirectaModalProps) => {
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [cart, setCart] = useState<CartItem[]>([]);
    const [medioPago, setMedioPago] = useState<'efectivo' | 'yape' | 'mixto'>('efectivo');
    const [montoEfectivo, setMontoEfectivo] = useState<string>('');
    const [montoYape, setMontoYape] = useState<string>('');
    const [pagoCon, setPagoCon] = useState<string>('');
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        fetchProducts();
    }, []);

    const fetchProducts = async () => {
        try {
            const res = await api.get('/inventario');
            const mappedProds = res.data
                .filter((p: any) => p.tipo !== 'servicio')
                .map((p: any) => ({
                    id: p.id,
                    nombre: p.nombre,
                    precio: p.precio,
                    stock: p.inventario?.stock_actual || 0,
                    categoria: p.categoria || (p.tipo === 'servicio' ? 'Servicio' : 'General'),
                    requiere_preparacion: p.requiere_preparacion === true || p.requiere_preparacion === 1 || p.requiere_preparacion === '1',
                    tipo: 'producto'
                }));
            setProducts(mappedProds);
        } catch (error) {
            console.error('Error al cargar productos:', error);
        } finally {
            setLoading(false);
        }
    };

    const addToCart = (product: Product) => {
        if (product.stock <= 0 && !product.requiere_preparacion) return;

        setCart(prev => {
            const existing = prev.find(i => i.id === product.id);
            if (existing) {
                if (existing.cantidad >= product.stock && !product.requiere_preparacion) return prev;
                return prev.map(i => i.id === product.id ? { ...i, cantidad: i.cantidad + 1 } : i);
            }
            return [...prev, { ...product, cantidad: 1 }];
        });
    };

    const removeFromCart = (productId: number) => {
        setCart(prev => prev.filter(i => i.id !== productId));
    };

    const updateQuantity = (productId: number, delta: number) => {
        setCart(prev => prev.map(i => {
            if (i.id === productId) {
                const maxStock = i.requiere_preparacion ? 999 : i.stock;
                const newQty = Math.max(1, Math.min(i.cantidad + delta, maxStock));
                return { ...i, cantidad: newQty };
            }
            return i;
        }));
    };

    const total = cart.reduce((acc, item) => acc + (parseFloat(item.precio) * item.cantidad), 0);

    const isPaymentValid = () => {
        if (total <= 0) return false;
        if (medioPago === 'efectivo' || medioPago === 'yape') {
            return parseFloat(pagoCon) >= total;
        }
        if (medioPago === 'mixto') {
            const efectivo = parseFloat(montoEfectivo) || 0;
            const yape = parseFloat(montoYape) || 0;
            return Math.abs(efectivo + yape - total) < 0.01;
        }
        return false;
    };

    const handleConfirmSale = async () => {
        if (cart.length === 0) return;
        
        if (!isPaymentValid()) {
            if (medioPago === 'mixto') {
                alert('La suma de efectivo y yape debe coincidir con el total');
            } else {
                alert('Monto recibido insuficiente');
            }
            return;
        }

        setSaving(true);
        try {
            await api.post('/ventas/directa', {
                items: cart.map(i => ({
                    producto_id: i.id,
                    cantidad: i.cantidad,
                    precio_unitario: i.precio
                })),
                medio_pago: medioPago,
                monto_efectivo: medioPago === 'mixto' ? parseFloat(montoEfectivo) : (medioPago === 'efectivo' ? total : 0),
                monto_yape: medioPago === 'mixto' ? parseFloat(montoYape) : (medioPago === 'yape' ? total : 0),
            });
            setSuccess(true);
            setTimeout(() => {
                onSuccess();
            }, 1500);
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al procesar la venta');
        } finally {
            setSaving(false);
        }
    };

    const filteredProducts = products.filter(p =>
        p.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.categoria?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 lg:p-12 bg-[#064e3b]/80  animate-fade-in">
            <div className="bg-white border border-sky-100 w-full max-w-[1200px] h-full lg:h-[80vh] rounded-[3rem] shadow-2xl overflow-hidden flex flex-col lg:flex-row animate-slide-up">

                {/* Left Side: Product Selection */}
                <div className="flex-1 flex flex-col min-w-0 border-r border-sky-100">
                    <div className="p-8 border-b border-sky-100 flex justify-between items-center bg-sky-50">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-sky-500 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-sky-500/20">
                                <ShoppingCart size={24} />
                            </div>
                            <div>
                                <h2 className="text-2xl font-black text-sky-950 tracking-tight">Venta Directa (POS)</h2>
                                <p className="text-[10px] text-sky-400 font-black uppercase tracking-[0.2em] mt-1">Sin Ingreso a Sauna</p>
                            </div>
                        </div>
                        <button onClick={onClose} className="lg:hidden p-2 hover:bg-sky-100 rounded-xl text-sky-300 hover:text-sky-600 transition-all">
                            <X size={24} />
                        </button>
                    </div>

                    <div className="p-8 space-y-6 flex-1 overflow-hidden flex flex-col">
                        <div className="relative group">
                            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-sky-300 group-focus-within:text-sky-500 transition-colors" size={20} />
                            <input
                                type="text"
                                placeholder="Buscar productos por nombre..."
                                className="w-full bg-sky-50 border border-sky-100 rounded-2xl py-4 pl-14 pr-6 text-sky-950 placeholder-sky-200 focus:outline-none focus:border-sky-500 transition-all font-black tracking-tight"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>

                        <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                            {loading ? (
                                <div className="flex flex-col items-center justify-center h-full text-sky-300">
                                    <Loader2 className="w-8 h-8 animate-spin mb-4" />
                                    <p className="text-[10px] font-black uppercase tracking-widest">Cargando Inventario</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {filteredProducts.length === 0 ? (
                                        <div className="col-span-full py-20 text-center bg-sky-500/[0.02] border-2 border-dashed border-sky-100 rounded-[2.5rem]">
                                            <div className="w-16 h-16 bg-sky-100/30 rounded-2xl flex items-center justify-center text-sky-200 mx-auto mb-4">
                                                <Package size={32} strokeWidth={1} />
                                            </div>
                                            <h3 className="text-lg font-black text-sky-950 uppercase tracking-tighter">Sin coincidencias</h3>
                                            <p className="text-[10px] text-sky-400 font-black uppercase tracking-widest mt-1">Prueba con otro nombre o categorÃ­a</p>
                                        </div>
                                    ) : (
                                        filteredProducts.map(product => (
                                            <button
                                                key={product.id}
                                                disabled={product.stock <= 0 && !product.requiere_preparacion}
                                                onClick={() => addToCart(product)}
                                                className="bg-sky-50 border border-sky-100 rounded-3xl p-5 flex items-center gap-4 hover:bg-sky-100 hover:border-sky-500 transition-all text-left group active:scale-[0.98] disabled:opacity-30 disabled:grayscale"
                                            >
                                                <div className="w-14 h-14 bg-sky-500/10 rounded-2xl flex items-center justify-center text-sky-500 transition-transform group-hover:scale-110 border border-sky-500/10 relative">
                                                    <Package size={24} />
                                                    {product.categoria && (
                                                        <span className="absolute -top-2 -right-2 bg-sky-500 text-white text-[7px] font-black px-1.5 py-0.5 rounded-full shadow-lg">
                                                            {product.categoria.substring(0, 3).toUpperCase()}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <h4 className="text-sm font-black text-sky-950 truncate uppercase tracking-tighter">{product.nombre}</h4>
                                                    <div className="flex items-center justify-between mt-1">
                                                        <span className="text-sky-500 font-black text-lg">S/ {parseFloat(product.precio).toFixed(2)}</span>
                                                        <span className="text-[10px] font-black text-sky-400 uppercase tracking-widest">
                                                            Stock: {product.requiere_preparacion ? 'INFINITO' : product.stock}
                                                        </span>
                                                    </div>
                                                </div>
                                            </button>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
                {/* Right Side: Cart and Payment */}
                <div className="w-full lg:w-[400px] bg-sky-50/50 flex flex-col border-l border-sky-100">
                    <div className="flex items-center justify-between p-8 border-b border-sky-100 shrink-0 bg-sky-50/50">
                        <h3 className="text-lg font-black text-sky-950 uppercase tracking-tighter">Tu Pedido</h3>
                        <button onClick={onClose} className="hidden lg:flex w-10 h-10 items-center justify-center bg-sky-100/50 hover:bg-red-500/10 rounded-xl text-sky-300 hover:text-red-500 transition-all">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-8 flex flex-col">
                        <div className="space-y-4 mb-8">
                            {cart.length === 0 ? (
                                <div className="flex flex-col items-center justify-center p-8 text-sky-100">
                                    <ShoppingCart size={40} strokeWidth={1} className="mb-4" />
                                    <p className="text-[10px] font-black uppercase tracking-widest text-center text-sky-200">Selecciona productos<br />para comenzar</p>
                                </div>
                            ) : (
                                cart.map(item => (
                                    <div key={item.id} className="bg-white rounded-2xl p-4 border border-sky-100 flex flex-col gap-3 animate-fade-in shadow-sm">
                                        <div className="flex justify-between items-start">
                                            <span className="text-xs font-black text-sky-950 uppercase tracking-tighter line-clamp-1 flex-1">{item.nombre}</span>
                                            <span className="text-xs font-black text-sky-500 ml-4">S/ {(parseFloat(item.precio) * item.cantidad).toFixed(2)}</span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => updateQuantity(item.id, -1)} className="w-10 h-10 bg-sky-50 hover:bg-sky-100 rounded-xl flex items-center justify-center text-sky-600 transition-colors"><Minus size={16} /></button>
                                                <span className="text-sm font-black text-sky-950 w-6 text-center">{item.cantidad}</span>
                                                <button onClick={() => updateQuantity(item.id, 1)} className="w-10 h-10 bg-sky-500 rounded-xl flex items-center justify-center text-white transition-all hover:bg-sky-400 active:scale-90"><Plus size={16} /></button>
                                            </div>
                                            <button onClick={() => removeFromCart(item.id)} className="w-10 h-10 rounded-xl flex items-center justify-center text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors"><X size={16} /></button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="space-y-6 pt-6 border-t border-sky-100 mt-auto">
                            <div className="space-y-3">
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-sky-400">MÃ©todo de Pago</p>
                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        onClick={() => setMedioPago('efectivo')}
                                        className={`h-12 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${medioPago === 'efectivo' ? 'bg-sky-500 border-sky-400 text-white shadow-lg shadow-sky-500/20' : 'bg-sky-50 border-sky-100 text-sky-300 hover:bg-sky-100 hover:text-sky-500'}`}
                                    >
                                        <Wallet size={16} />
                                        <span className="text-[8px] font-black uppercase">Efectivo</span>
                                    </button>
                                    <button
                                        onClick={() => setMedioPago('yape')}
                                        className={`h-12 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${medioPago === 'yape' ? 'bg-sky-600 border-sky-500 text-white shadow-lg shadow-sky-500/20' : 'bg-sky-50 border-sky-100 text-sky-300 hover:bg-sky-100 hover:text-sky-500'}`}
                                    >
                                        <CreditCard size={16} />
                                        <span className="text-[8px] font-black uppercase">Yape</span>
                                    </button>
                                    <button
                                        onClick={() => setMedioPago('mixto')}
                                        className={`h-12 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${medioPago === 'mixto' ? 'bg-sky-400 border-sky-300 text-white shadow-lg shadow-sky-400/20' : 'bg-sky-50 border-sky-100 text-sky-300 hover:bg-sky-100 hover:text-sky-500'}`}
                                    >
                                        <Plus size={16} />
                                        <span className="text-[8px] font-black uppercase">Mixto</span>
                                    </button>
                                </div>
                            </div>

                            {medioPago === 'mixto' && (
                                <div className="grid grid-cols-2 gap-3 animate-fade-in">
                                    <div className="space-y-1">
                                        <label className="text-[8px] font-black text-sky-400 uppercase">Efectivo S/</label>
                                        <input type="number" value={montoEfectivo} onChange={(e) => setMontoEfectivo(e.target.value)} className="w-full bg-white border border-sky-100 rounded-xl p-3 text-xs text-sky-950 focus:outline-none focus:border-sky-500" placeholder="0.00" />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[8px] font-black text-sky-400 uppercase">Yape S/</label>
                                        <input type="number" value={montoYape} onChange={(e) => setMontoYape(e.target.value)} className="w-full bg-white border border-sky-100 rounded-xl p-3 text-xs text-sky-950 focus:outline-none focus:border-sky-500" placeholder="0.00" />
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-between items-end mb-4">
                                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-sky-400">Total a Cobrar</span>
                                <span className="text-3xl font-black text-sky-950 italic tracking-tighter">S/ {total.toFixed(2)}</span>
                            </div>

                            {(medioPago === 'efectivo' || medioPago === 'yape') && (
                                <div className="bg-sky-50 rounded-2xl p-5 border border-sky-100 space-y-4 animate-fade-in mb-4">
                                    <div className="flex justify-between items-center mb-2">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-sky-400">
                                            {medioPago === 'yape' ? 'ConfirmaciÃ³n de Yape' : 'Calculadora de Vuelto'}
                                        </p>
                                    </div>
                                    
                                    {medioPago === 'efectivo' && (
                                        <div className="flex gap-2 w-full">
                                            {[10, 20, 50, 100].map(m => (
                                                <button
                                                    key={m}
                                                    onClick={() => setPagoCon(m.toString())}
                                                    className="flex-1 flex flex-col items-center justify-center h-14 bg-white hover:bg-sky-500 hover:text-white hover:border-sky-500 rounded-2xl font-black border-2 border-sky-100 transition-all shadow-sm group active:scale-95"
                                                >
                                                    <span className="text-[10px] text-sky-300 group-hover:text-white/80 font-black uppercase leading-none mb-0.5">S/</span>
                                                    <span className="text-base text-sky-500 group-hover:text-white font-black leading-none">{m}</span>
                                                </button>
                                            ))}
                                            <button
                                                onClick={() => setPagoCon(total.toFixed(2))}
                                                className="flex-[1.5] h-14 bg-emerald-500 text-white hover:bg-emerald-600 rounded-2xl font-black border-2 border-emerald-400 transition-all shadow-md active:scale-95 flex items-center justify-center text-[10px] uppercase tracking-widest"
                                            >
                                                Exacto
                                            </button>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1">
                                            <label className="text-[8px] font-black text-sky-300 uppercase">Paga con S/</label>
                                            <input
                                                type="number"
                                                value={pagoCon}
                                                onChange={(e) => setPagoCon(e.target.value)}
                                                className="w-full bg-white border border-sky-100 rounded-xl p-3 text-lg font-black text-sky-950 focus:outline-none focus:border-sky-500 transition-all placeholder:text-sky-100"
                                                placeholder="0.00"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[8px] font-black text-sky-300 uppercase">Vuelto S/</label>
                                            <div className="w-full bg-sky-500/10 border border-sky-500/20 rounded-xl p-3 text-lg font-black text-sky-500 flex items-center h-[52px]">
                                                {parseFloat(pagoCon) >= total ? (parseFloat(pagoCon) - total).toFixed(2) : '0.00'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {success ? (
                                <div className="w-full h-16 bg-sky-500 rounded-2xl flex items-center justify-center gap-3 animate-pulse shadow-lg shadow-sky-500/20">
                                    <CheckCircle2 size={24} className="text-white" />
                                    <span className="font-black text-white uppercase text-[10px] tracking-widest">Venta Completada</span>
                                </div>
                            ) : (
                                <button
                                    onClick={handleConfirmSale}
                                    disabled={cart.length === 0 || saving || !isPaymentValid()}
                                    className="w-full h-16 bg-sky-950 text-white hover:bg-sky-900 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-2xl transition-all disabled:opacity-20 active:scale-[0.98] flex items-center justify-center gap-3 mt-4"
                                >
                                    {saving ? <Loader2 className="animate-spin" /> : 'Finalizar Venta'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default VentaDirectaModal;



