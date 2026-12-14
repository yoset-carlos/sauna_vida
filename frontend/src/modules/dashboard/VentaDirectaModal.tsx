import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../api/axios';
import {
    X,
    Search,
    Package,
    Plus,
    Minus,
    Loader2,
    CheckCircle2,
    ShoppingCart,
    Banknote,
    Smartphone,
    ArrowLeftRight,
    AlertCircle,
    Trash2,
    Coins,
    Zap,
    ShoppingBag,
} from 'lucide-react';
import { Modal, Boton, BotonIcono, Insignia, TONOS, tonoDeTipo, cx } from '../../ui';

interface Product {
    id: number;
    nombre: string;
    precio: string;
    stock: number;
    stockMinimo: number;
    categoria: string;
    requiere_preparacion: boolean;
    tipo: string;
}

interface CartItem extends Product {
    cantidad: number;
}

interface VentaDirectaModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const TODAS_CATEGORIAS = 'Todos';
const BILLETES_RAPIDOS = [10, 20, 50, 100];

const VentaDirectaModal = ({ onClose, onSuccess }: VentaDirectaModalProps) => {
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [categoriaActiva, setCategoriaActiva] = useState<string>(TODAS_CATEGORIAS);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [medioPago, setMedioPago] = useState<'efectivo' | 'yape' | 'mixto'>('efectivo');
    const [montoEfectivo, setMontoEfectivo] = useState<string>('');
    const [montoYape, setMontoYape] = useState<string>('');
    const [pagoCon, setPagoCon] = useState<string>('');
    const [aviso, setAviso] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const searchInputRef = useRef<HTMLInputElement>(null);
    const avisoTimerRef = useRef<number | null>(null);

    useEffect(() => {
        fetchProducts();
        return () => {
            if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
        };
    }, []);

    const mostrarAviso = (mensaje: string) => {
        setAviso(mensaje);
        if (avisoTimerRef.current) window.clearTimeout(avisoTimerRef.current);
        avisoTimerRef.current = window.setTimeout(() => setAviso(null), 3200);
    };

    const fetchProducts = async () => {
        try {
            const res = await api.get('/inventario');
            const mappedProds: Product[] = res.data
                .filter((p: any) => p.tipo !== 'servicio' && !String(p.nombre || '').toLowerCase().includes('multa'))
                .map((p: any) => ({
                    id: p.id,
                    nombre: p.nombre,
                    precio: p.precio,
                    stock: Number(p.inventario?.stock_actual ?? 0),
                    stockMinimo: Number(p.inventario?.stock_minimo ?? 5),
                    categoria: p.categoria || (p.tipo === 'alquiler' ? 'Alquiler' : 'General'),
                    requiere_preparacion: p.requiere_preparacion === true || p.requiere_preparacion === 1 || p.requiere_preparacion === '1',
                    tipo: p.tipo || 'venta',
                }))
                // Ley de Fitts y escaneo visual: disponibles primero, agotados al final
                .sort((a: Product, b: Product) => {
                    const aDisp = a.requiere_preparacion || a.stock > 0 ? 1 : 0;
                    const bDisp = b.requiere_preparacion || b.stock > 0 ? 1 : 0;
                    if (aDisp !== bDisp) return bDisp - aDisp;
                    return a.nombre.localeCompare(b.nombre, 'es');
                });
            setProducts(mappedProds);
        } catch (error) {
            console.error('Error al cargar productos:', error);
            mostrarAviso('No se pudo cargar el catálogo de productos.');
        } finally {
            setLoading(false);
        }
    };

    // Conteo por categoría para las píldoras de filtro rápido (Ley de Hick)
    const categorias = useMemo(() => {
        const conteos = new Map<string, number>();
        for (const p of products) {
            conteos.set(p.categoria, (conteos.get(p.categoria) || 0) + 1);
        }
        return [
            { nombre: TODAS_CATEGORIAS, conteo: products.length },
            ...Array.from(conteos.entries()).map(([nombre, conteo]) => ({ nombre, conteo })),
        ];
    }, [products]);

    const buscarProductos = (texto: string) => {
        const termino = texto.trim().toLowerCase();
        return products.filter((p) => {
            const coincideTexto =
                !termino ||
                p.nombre.toLowerCase().includes(termino) ||
                p.categoria.toLowerCase().includes(termino);
            // Si el cajero escribe en el buscador, busca en todo el catálogo sin quedar atrapado en una categoría
            const coincideCategoria =
                categoriaActiva === TODAS_CATEGORIAS || termino !== '' || p.categoria === categoriaActiva;
            return coincideTexto && coincideCategoria;
        });
    };

    const filteredProducts = useMemo(
        () => buscarProductos(searchTerm),
        [products, searchTerm, categoriaActiva]
    );

    const cartMap = useMemo(() => {
        const map = new Map<number, number>();
        for (const item of cart) map.set(item.id, item.cantidad);
        return map;
    }, [cart]);

    const total = useMemo(
        () => cart.reduce((acc, item) => acc + parseFloat(item.precio) * item.cantidad, 0),
        [cart]
    );

    const totalUnidades = useMemo(
        () => cart.reduce((acc, item) => acc + item.cantidad, 0),
        [cart]
    );

    // Mantener el reparto mixto coherente cuando cambia el total del pedido
    useEffect(() => {
        if (medioPago !== 'mixto') return;
        if (total <= 0) {
            setMontoEfectivo('');
            setMontoYape('');
            return;
        }
        const ef = parseFloat(montoEfectivo) || 0;
        if (ef > 0 && ef <= total) {
            setMontoYape((total - ef).toFixed(2));
        }
    }, [total, medioPago]);

    const addToCart = (product: Product) => {
        if (product.stock <= 0 && !product.requiere_preparacion) {
            mostrarAviso(`«${product.nombre}» está agotado.`);
            return;
        }

        const existente = cart.find((i) => i.id === product.id);
        if (existente && !product.requiere_preparacion && existente.cantidad >= product.stock) {
            mostrarAviso(`Solo hay ${product.stock} unid. disponibles de «${product.nombre}».`);
            return;
        }

        setCart((prev) => {
            const found = prev.find((i) => i.id === product.id);
            if (found) {
                return prev.map((i) => (i.id === product.id ? { ...i, cantidad: i.cantidad + 1 } : i));
            }
            return [...prev, { ...product, cantidad: 1 }];
        });
        setAviso(null);
    };

    const removeFromCart = (productId: number) => {
        setCart((prev) => prev.filter((i) => i.id !== productId));
    };

    const updateQuantity = (productId: number, delta: number) => {
        const target = cart.find((i) => i.id === productId);
        if (!target) return;

        if (delta < 0 && target.cantidad <= 1) {
            removeFromCart(productId);
            return;
        }

        if (delta > 0 && !target.requiere_preparacion && target.cantidad >= target.stock) {
            mostrarAviso(`Tope de stock alcanzado (${target.stock} unid.).`);
            return;
        }

        setCart((prev) =>
            prev.map((i) => {
                if (i.id === productId) {
                    const maxStock = i.requiere_preparacion ? 999 : i.stock;
                    return { ...i, cantidad: Math.max(1, Math.min(i.cantidad + delta, maxStock)) };
                }
                return i;
            })
        );
    };

    const vaciarCarrito = () => {
        setCart([]);
        setPagoCon('');
        setMontoEfectivo('');
        setMontoYape('');
        setAviso(null);
        searchInputRef.current?.focus();
    };

    const cambiarMedioPago = (nuevo: 'efectivo' | 'yape' | 'mixto') => {
        setMedioPago(nuevo);
        setAviso(null);
        if (nuevo === 'mixto' && total > 0 && !montoEfectivo && !montoYape) {
            const mitad = Math.floor(total / 2);
            setMontoEfectivo(mitad > 0 ? mitad.toFixed(2) : '');
            setMontoYape((total - mitad).toFixed(2));
        }
    };

    const handleCambioEfectivoMixto = (valor: string) => {
        setMontoEfectivo(valor);
        const num = parseFloat(valor);
        if (!isNaN(num) && num >= 0 && num <= total) {
            setMontoYape((total - num).toFixed(2));
        } else if (valor === '') {
            setMontoYape(total > 0 ? total.toFixed(2) : '');
        }
    };

    const handleCambioYapeMixto = (valor: string) => {
        setMontoYape(valor);
        const num = parseFloat(valor);
        if (!isNaN(num) && num >= 0 && num <= total) {
            setMontoEfectivo((total - num).toFixed(2));
        } else if (valor === '') {
            setMontoEfectivo(total > 0 ? total.toFixed(2) : '');
        }
    };

    // En efectivo: si no se escribe "Recibido", se asume pago exacto para cobrar en 1 clic.
    // Si se escribe un monto, valida que cubra el total para calcular vuelto sin errores.
    const recibidoTieneValor = pagoCon.trim() !== '';
    const recibidoNum = recibidoTieneValor ? parseFloat(pagoCon) || 0 : total;
    const vuelto = recibidoNum - total;

    const sumaMixto = (parseFloat(montoEfectivo) || 0) + (parseFloat(montoYape) || 0);
    const diferenciaMixto = total - sumaMixto;

    const isPaymentValid = () => {
        if (total <= 0 || cart.length === 0) return false;
        if (medioPago === 'yape') return true;
        if (medioPago === 'efectivo') {
            return !recibidoTieneValor || recibidoNum >= total - 0.005;
        }
        if (medioPago === 'mixto') {
            const ef = parseFloat(montoEfectivo) || 0;
            const yp = parseFloat(montoYape) || 0;
            return ef >= 0 && yp >= 0 && Math.abs(ef + yp - total) < 0.01;
        }
        return false;
    };

    const handleConfirmSale = async () => {
        if (cart.length === 0 || saving) return;

        if (!isPaymentValid()) {
            if (medioPago === 'mixto') {
                mostrarAviso(`Efectivo + Yape debe sumar S/ ${total.toFixed(2)}.`);
            } else {
                mostrarAviso('El monto recibido es menor al total a cobrar.');
            }
            return;
        }

        setSaving(true);
        setAviso(null);
        try {
            await api.post('/ventas/directa', {
                items: cart.map((i) => ({
                    producto_id: i.id,
                    cantidad: i.cantidad,
                    precio_unitario: i.precio,
                })),
                medio_pago: medioPago,
                monto_efectivo:
                    medioPago === 'mixto'
                        ? parseFloat(montoEfectivo) || 0
                        : medioPago === 'efectivo'
                          ? total
                          : 0,
                monto_yape:
                    medioPago === 'mixto'
                        ? parseFloat(montoYape) || 0
                        : medioPago === 'yape'
                          ? total
                          : 0,
            });
            setSuccess(true);
            setTimeout(() => {
                onSuccess();
            }, 1200);
        } catch (error: any) {
            mostrarAviso(error.response?.data?.message || 'Error al procesar la venta directa.');
        } finally {
            setSaving(false);
        }
    };

    /**
     * Flujo rápido por teclado para cajero:
     * - Escape con texto en el buscador limpia primero la búsqueda sin cerrar el modal.
     * - Enter con texto agrega el primer producto disponible y limpia el buscador.
     * - Enter con el buscador vacío confirma la venta si el pedido está listo.
     */
    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Escape' && searchTerm.trim() !== '') {
            e.stopPropagation();
            setSearchTerm('');
            return;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();

        const texto = e.currentTarget.value.trim();
        if (texto) {
            const coincidencias = buscarProductos(texto);
            const disponible = coincidencias.find((p) => p.requiere_preparacion || p.stock > 0);
            if (disponible) {
                addToCart(disponible);
                setSearchTerm('');
            } else if (coincidencias.length > 0) {
                mostrarAviso(`«${coincidencias[0].nombre}» no tiene stock disponible.`);
            } else {
                mostrarAviso(`Sin resultados para «${texto}».`);
            }
            return;
        }

        if (cart.length > 0 && isPaymentValid() && !saving) {
            handleConfirmSale();
        }
    };

    const disponiblesCount = useMemo(
        () => products.filter((p) => p.requiere_preparacion || p.stock > 0).length,
        [products]
    );

    return (
        <Modal
            onCerrar={onClose}
            ancho="full"
            tono="editar"
            sinRelleno
            bloqueado={saving}
            icono={<ShoppingCart size={20} />}
            titulo="Venta Rápida de Barra (POS)"
            subtitulo={
                <span className="inline-flex flex-wrap items-center gap-2">
                    <span className="text-amber-700 font-extrabold">Venta directa sin cuenta de sauna</span>
                    <span className="text-gray-300">•</span>
                    <span className="text-gray-500">{disponiblesCount} productos disponibles</span>
                </span>
            }
        >
            {success ? (
                <div className="h-[72vh] max-h-[720px] flex flex-col items-center justify-center p-8 text-center animate-fade-in bg-gradient-to-b from-emerald-50/70 via-white to-white">
                    <div className="w-20 h-20 rounded-3xl bg-emerald-100 border-2 border-emerald-300 text-emerald-600 flex items-center justify-center mb-5 shadow-lg shadow-emerald-600/15 animate-zoom-in">
                        <CheckCircle2 size={42} strokeWidth={2.5} />
                    </div>
                    <Insignia tono="crear" punto clase="mb-3">
                        Movimiento registrado en caja
                    </Insignia>
                    <h3 className="text-2xl font-black text-emerald-950 tracking-tight">
                        ¡Venta completada con éxito!
                    </h3>
                    <p className="text-3xl font-black text-emerald-600 tracking-tight tabular-nums mt-2">
                        S/ {total.toFixed(2)}
                    </p>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mt-2">
                        {totalUnidades} {totalUnidades === 1 ? 'unidad' : 'unidades'} · Pago{' '}
                        {medioPago === 'yape' ? 'Yape / Plin' : medioPago}
                        {medioPago === 'efectivo' && recibidoTieneValor && vuelto > 0.009
                            ? ` · Vuelto S/ ${vuelto.toFixed(2)}`
                            : ''}
                    </p>
                </div>
            ) : (
                <div className="h-[78vh] max-h-[760px] flex flex-col lg:flex-row min-h-0 bg-superficie-suave/40">
                    {/* ═══ COLUMNA IZQUIERDA: CATÁLOGO DE PRODUCTOS ═══ */}
                    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white lg:border-r border-emerald-100">
                        {/* Barra de búsqueda + filtros por categoría */}
                        <div className="px-5 pt-4 pb-3 border-b border-emerald-100/80 bg-gradient-to-b from-amber-50/40 to-white space-y-3 shrink-0">
                            <div className="relative group">
                                <Search
                                    className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-500 group-focus-within:text-emerald-600 transition-colors pointer-events-none"
                                    size={19}
                                />
                                <input
                                    ref={searchInputRef}
                                    autoFocus
                                    type="text"
                                    placeholder="Buscar bebida, snack o producto por nombre..."
                                    className="w-full h-12 bg-white border-2 border-emerald-200 rounded-2xl pl-11 pr-24 text-sm font-bold text-emerald-950 placeholder:text-gray-400 outline-none transition-all focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 shadow-sm"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    onKeyDown={handleSearchKeyDown}
                                />
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                                    {searchTerm && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSearchTerm('');
                                                searchInputRef.current?.focus();
                                            }}
                                            aria-label="Limpiar búsqueda"
                                            className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-rose-50 text-gray-500 hover:text-rose-600 flex items-center justify-center transition-colors"
                                        >
                                            <X size={14} strokeWidth={2.5} />
                                        </button>
                                    )}
                                    <kbd className="hidden sm:inline-flex items-center px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[9px] font-black uppercase tracking-wider text-amber-700">
                                        Enter
                                    </kbd>
                                </div>
                            </div>

                            {/* Píldoras de categoría (Ley de Hick) */}
                            {!loading && categorias.length > 2 && (
                                <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-0.5">
                                    {categorias.map((cat) => {
                                        const activa = categoriaActiva === cat.nombre && searchTerm.trim() === '';
                                        return (
                                            <button
                                                key={cat.nombre}
                                                type="button"
                                                onClick={() => {
                                                    setCategoriaActiva(cat.nombre);
                                                    setSearchTerm('');
                                                    searchInputRef.current?.focus();
                                                }}
                                                className={cx(
                                                    'inline-flex items-center gap-1.5 px-3.5 h-8 shrink-0 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 border',
                                                    activa
                                                        ? 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20'
                                                        : 'bg-white text-emerald-900 border-emerald-200 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-800'
                                                )}
                                            >
                                                <span>{cat.nombre}</span>
                                                <span
                                                    className={cx(
                                                        'px-1.5 py-0.2 rounded-md text-[9px] tabular-nums',
                                                        activa ? 'bg-white/25 text-white' : 'bg-emerald-50 text-emerald-700'
                                                    )}
                                                >
                                                    {cat.conteo}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Aviso contextual en línea (reemplaza alert() intrusivo) */}
                            {aviso && (
                                <div
                                    role="alert"
                                    className="flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-3.5 py-2 animate-fade-in"
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <AlertCircle size={15} className="shrink-0 text-rose-600" />
                                        <span className="text-xs font-extrabold truncate">{aviso}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setAviso(null)}
                                        className="text-rose-400 hover:text-rose-700 shrink-0"
                                        aria-label="Cerrar aviso"
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Grilla de productos táctil (Ley de Fitts + Von Restorff) */}
                        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5">
                            {loading ? (
                                <div className="flex flex-col items-center justify-center h-full gap-3 text-emerald-600">
                                    <Loader2 className="w-9 h-9 animate-spin text-amber-500" />
                                    <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">
                                        Cargando catálogo de barra...
                                    </p>
                                </div>
                            ) : filteredProducts.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full py-12 px-6 text-center bg-emerald-50/40 border-2 border-dashed border-emerald-200 rounded-3xl">
                                    <div className="w-14 h-14 bg-white border border-emerald-200 rounded-2xl flex items-center justify-center text-emerald-500 mb-3 shadow-sm">
                                        <Package size={28} strokeWidth={1.8} />
                                    </div>
                                    <h3 className="text-base font-black text-emerald-950">
                                        No encontramos productos
                                    </h3>
                                    <p className="text-xs font-semibold text-gray-500 mt-1 max-w-xs">
                                        Prueba con otro término o limpia los filtros activos.
                                    </p>
                                    {(searchTerm || categoriaActiva !== TODAS_CATEGORIAS) && (
                                        <Boton
                                            tono="editar"
                                            variante="suave"
                                            tamano="sm"
                                            clase="mt-4"
                                            onClick={() => {
                                                setSearchTerm('');
                                                setCategoriaActiva(TODAS_CATEGORIAS);
                                                searchInputRef.current?.focus();
                                            }}
                                        >
                                            Ver todo el catálogo
                                        </Boton>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {filteredProducts.map((product) => {
                                        const enCarrito = cartMap.get(product.id) || 0;
                                        const seleccionado = enCarrito > 0;
                                        const agotado = !product.requiere_preparacion && product.stock <= 0;
                                        const stockBajo =
                                            !product.requiere_preparacion &&
                                            !agotado &&
                                            product.stock <= Math.max(3, product.stockMinimo);
                                        const tonoItem = tonoDeTipo(product.tipo);

                                        return (
                                            <button
                                                key={product.id}
                                                type="button"
                                                disabled={agotado}
                                                onClick={() => addToCart(product)}
                                                className={cx(
                                                    'group relative flex flex-col justify-between p-4 rounded-2xl border-2 text-left transition-all duration-200',
                                                    'active:scale-[0.98] outline-none focus-visible:ring-4 focus-visible:ring-amber-500/25',
                                                    agotado
                                                        ? 'bg-gray-50/80 border-gray-200 opacity-55 cursor-not-allowed'
                                                        : seleccionado
                                                          ? 'bg-gradient-to-br from-emerald-50/90 via-white to-white border-emerald-500 shadow-md shadow-emerald-900/5'
                                                          : 'bg-white border-emerald-100 hover:border-amber-300 hover:bg-amber-50/25 hover:shadow-md hover:-translate-y-0.5 shadow-sm'
                                                )}
                                            >
                                                {/* Contador flotante si ya está en el pedido */}
                                                {seleccionado && (
                                                    <span className="absolute -top-2 -right-2 min-w-[28px] h-7 px-2 rounded-xl bg-emerald-600 text-white text-xs font-black tabular-nums flex items-center justify-center shadow-md shadow-emerald-600/25 border-2 border-white animate-zoom-in">
                                                        ×{enCarrito}
                                                    </span>
                                                )}

                                                <div className="flex items-start gap-3 w-full">
                                                    <div
                                                        className={cx(
                                                            'w-11 h-11 shrink-0 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105',
                                                            agotado
                                                                ? 'bg-gray-100 text-gray-400 border border-gray-200'
                                                                : seleccionado
                                                                  ? 'bg-emerald-600 text-white shadow-sm'
                                                                  : TONOS[tonoItem].insignia
                                                        )}
                                                    >
                                                        {product.requiere_preparacion ? (
                                                            <Zap size={19} />
                                                        ) : (
                                                            <Package size={19} />
                                                        )}
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-gray-500 truncate">
                                                            {product.categoria}
                                                        </span>
                                                        <h4 className="text-sm font-black text-emerald-950 leading-snug line-clamp-2 mt-0.5">
                                                            {product.nombre}
                                                        </h4>
                                                    </div>
                                                </div>

                                                <div className="flex items-end justify-between gap-2 pt-3 mt-3 border-t border-emerald-100/70 w-full">
                                                    <div>
                                                        <span className="block text-[9px] font-extrabold uppercase tracking-widest text-gray-400">
                                                            Precio
                                                        </span>
                                                        <span
                                                            className={cx(
                                                                'text-lg font-black tracking-tight tabular-nums leading-none',
                                                                agotado
                                                                    ? 'text-gray-400'
                                                                    : seleccionado
                                                                      ? 'text-emerald-700'
                                                                      : 'text-emerald-950'
                                                            )}
                                                        >
                                                            S/ {parseFloat(product.precio).toFixed(2)}
                                                        </span>
                                                    </div>

                                                    {product.requiere_preparacion ? (
                                                        <Insignia tamano="sm" tono="editar">
                                                            Preparación
                                                        </Insignia>
                                                    ) : agotado ? (
                                                        <Insignia tamano="sm" tono="eliminar" punto>
                                                            Agotado
                                                        </Insignia>
                                                    ) : stockBajo ? (
                                                        <Insignia tamano="sm" tono="editar" punto>
                                                            Quedan {product.stock}
                                                        </Insignia>
                                                    ) : (
                                                        <Insignia tamano="sm" tono="crear">
                                                            Disp: {product.stock}
                                                        </Insignia>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ═══ COLUMNA DERECHA: TICKET POS Y COBRO INMEDIATO ═══ */}
                    <div className="w-full lg:w-[420px] shrink-0 flex flex-col min-h-0 max-h-[52%] lg:max-h-none bg-emerald-50/50 border-t lg:border-t-0 border-emerald-100">
                        {/* Cabecera del carrito */}
                        <div className="px-5 py-3.5 border-b border-emerald-100 bg-white flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2">
                                <ShoppingBag size={16} className="text-amber-600" />
                                <h3 className="text-xs font-black uppercase tracking-widest text-emerald-950">
                                    Pedido Actual
                                </h3>
                                <Insignia tamano="sm" tono={totalUnidades > 0 ? 'editar' : 'neutro'}>
                                    {totalUnidades} {totalUnidades === 1 ? 'unid.' : 'unids.'}
                                </Insignia>
                            </div>

                            {cart.length > 0 && (
                                <button
                                    type="button"
                                    onClick={vaciarCarrito}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors active:scale-95"
                                >
                                    <Trash2 size={12} />
                                    Vaciar
                                </button>
                            )}
                        </div>

                        {/* Lista de productos en el pedido */}
                        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-2.5">
                            {cart.length === 0 ? (
                                <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center p-6 rounded-2xl border-2 border-dashed border-emerald-200/80 bg-white/70">
                                    <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-500 flex items-center justify-center mb-2.5">
                                        <ShoppingCart size={22} strokeWidth={2} />
                                    </div>
                                    <p className="text-xs font-black text-emerald-950">
                                        Tu carrito está vacío
                                    </p>
                                    <p className="text-[11px] font-semibold text-gray-500 mt-0.5 max-w-[210px]">
                                        Toca un producto del catálogo o búscalo y presiona Enter.
                                    </p>
                                </div>
                            ) : (
                                cart.map((item) => {
                                    const subtotal = parseFloat(item.precio) * item.cantidad;
                                    const topeAlcanzado = !item.requiere_preparacion && item.cantidad >= item.stock;
                                    return (
                                        <div
                                            key={item.id}
                                            className="bg-white rounded-2xl p-3 border border-emerald-100 shadow-sm flex items-center justify-between gap-2.5 animate-fade-in"
                                        >
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <BotonIcono
                                                    tono="eliminar"
                                                    tamano="sm"
                                                    titulo={`Restar uno de ${item.nombre}`}
                                                    icono={<Minus size={14} strokeWidth={3} />}
                                                    onClick={() => updateQuantity(item.id, -1)}
                                                />
                                                <span className="w-7 text-center text-sm font-black text-emerald-950 tabular-nums">
                                                    {item.cantidad}
                                                </span>
                                                <BotonIcono
                                                    tono="crear"
                                                    tamano="sm"
                                                    disabled={topeAlcanzado}
                                                    titulo={
                                                        topeAlcanzado
                                                            ? 'Sin más stock disponible'
                                                            : `Sumar uno de ${item.nombre}`
                                                    }
                                                    icono={<Plus size={14} strokeWidth={3} />}
                                                    onClick={() => updateQuantity(item.id, 1)}
                                                />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-black text-emerald-950 truncate leading-tight">
                                                    {item.nombre}
                                                </p>
                                                <p className="text-[11px] font-bold text-gray-500 tabular-nums mt-0.5">
                                                    S/ {parseFloat(item.precio).toFixed(2)} c/u
                                                </p>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-sm font-black text-emerald-700 tabular-nums">
                                                    S/ {subtotal.toFixed(2)}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => removeFromCart(item.id)}
                                                    aria-label={`Quitar ${item.nombre}`}
                                                    title="Quitar del pedido"
                                                    className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors active:scale-90"
                                                >
                                                    <X size={14} strokeWidth={2.5} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* Panel inferior fijo: Medio de pago + Vuelto + Total + Cobrar */}
                        <div className="shrink-0 bg-white border-t border-emerald-200 p-4 space-y-3.5 shadow-[0_-8px_24px_rgba(6,78,59,0.05)]">
                            {/* Selector segmentado con código semántico real */}
                            <div className="space-y-1.5">
                                <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
                                    Método de Pago
                                </span>
                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        aria-pressed={medioPago === 'efectivo'}
                                        onClick={() => cambiarMedioPago('efectivo')}
                                        className={cx(
                                            'h-11 rounded-xl border font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95',
                                            medioPago === 'efectivo'
                                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/20'
                                                : 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                        )}
                                    >
                                        <Banknote size={15} />
                                        <span>Efectivo</span>
                                    </button>

                                    <button
                                        type="button"
                                        aria-pressed={medioPago === 'yape'}
                                        onClick={() => cambiarMedioPago('yape')}
                                        className={cx(
                                            'h-11 rounded-xl border font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95',
                                            medioPago === 'yape'
                                                ? 'bg-violet-600 text-white border-violet-600 shadow-md shadow-violet-600/20'
                                                : 'bg-violet-50/70 text-violet-800 border-violet-200 hover:bg-violet-100'
                                        )}
                                    >
                                        <Smartphone size={15} />
                                        <span>Yape / Plin</span>
                                    </button>

                                    <button
                                        type="button"
                                        aria-pressed={medioPago === 'mixto'}
                                        onClick={() => cambiarMedioPago('mixto')}
                                        className={cx(
                                            'h-11 rounded-xl border font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95',
                                            medioPago === 'mixto'
                                                ? 'bg-sky-600 text-white border-sky-600 shadow-md shadow-sky-600/20'
                                                : 'bg-sky-50/70 text-sky-800 border-sky-200 hover:bg-sky-100'
                                        )}
                                    >
                                        <ArrowLeftRight size={15} />
                                        <span>Mixto</span>
                                    </button>
                                </div>
                            </div>

                            {/* Controles dinámicos según el medio de pago */}
                            {medioPago === 'efectivo' && total > 0 && (
                                <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-3 space-y-2.5 animate-fade-in">
                                    {/* Billetes rápidos */}
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setPagoCon('')}
                                            className={cx(
                                                'px-2.5 h-9 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all active:scale-95 shrink-0',
                                                !recibidoTieneValor || Math.abs(recibidoNum - total) < 0.01
                                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                    : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                            )}
                                        >
                                            Exacto
                                        </button>
                                        {BILLETES_RAPIDOS.map((billete) => {
                                            const activo = recibidoTieneValor && Math.abs(recibidoNum - billete) < 0.01;
                                            const menorAlTotal = billete < total;
                                            return (
                                                <button
                                                    key={billete}
                                                    type="button"
                                                    disabled={menorAlTotal}
                                                    onClick={() => setPagoCon(billete.toString())}
                                                    className={cx(
                                                        'flex-1 h-9 rounded-xl text-xs font-black tabular-nums border transition-all active:scale-95',
                                                        activo
                                                            ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                                                            : 'bg-white text-emerald-950 border-emerald-200 hover:border-sky-400 hover:bg-sky-50 disabled:opacity-35 disabled:pointer-events-none'
                                                    )}
                                                >
                                                    S/{billete}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Recibido y Vuelto */}
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-wider text-emerald-800 mb-1">
                                                Recibido S/
                                            </label>
                                            <div className="relative">
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.10"
                                                    value={pagoCon}
                                                    onChange={(e) => setPagoCon(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter' && isPaymentValid() && !saving) {
                                                            e.preventDefault();
                                                            handleConfirmSale();
                                                        }
                                                    }}
                                                    placeholder={total.toFixed(2)}
                                                    className="w-full h-11 bg-white border border-emerald-200 rounded-xl px-3 pr-8 text-base font-black text-emerald-950 tabular-nums placeholder:text-gray-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                                                />
                                                {recibidoTieneValor && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPagoCon('')}
                                                        aria-label="Restablecer a pago exacto"
                                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-rose-600"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-wider text-emerald-800 mb-1">
                                                {vuelto < -0.005 ? 'Falta S/' : 'Vuelto S/'}
                                            </label>
                                            <div
                                                className={cx(
                                                    'h-11 rounded-xl px-3 border flex items-center justify-between font-black text-base tabular-nums transition-colors',
                                                    vuelto < -0.005
                                                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                                                        : vuelto > 0.005
                                                          ? 'bg-sky-50 border-sky-300 text-sky-800'
                                                          : 'bg-emerald-100/70 border-emerald-200 text-emerald-800'
                                                )}
                                            >
                                                <Coins size={15} className="shrink-0 opacity-75" />
                                                <span>
                                                    {vuelto < -0.005
                                                        ? Math.abs(vuelto).toFixed(2)
                                                        : Math.max(0, vuelto).toFixed(2)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {medioPago === 'yape' && total > 0 && (
                                <div className="flex items-center justify-between gap-3 bg-violet-50 border border-violet-200 rounded-2xl px-4 py-3 animate-fade-in">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-8 h-8 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                                            <Smartphone size={16} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-black text-violet-950 truncate">
                                                Cobro digital exacto
                                            </p>
                                            <p className="text-[10px] font-bold text-violet-700 truncate">
                                                Confirma la recepción en Yape o Plin
                                            </p>
                                        </div>
                                    </div>
                                    <span className="text-base font-black text-violet-800 tabular-nums shrink-0">
                                        S/ {total.toFixed(2)}
                                    </span>
                                </div>
                            )}

                            {medioPago === 'mixto' && total > 0 && (
                                <div className="bg-sky-50/60 border border-sky-200 rounded-2xl p-3 space-y-2.5 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <label className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-800 mb-1">
                                                <Banknote size={12} /> Efectivo S/
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.10"
                                                value={montoEfectivo}
                                                onChange={(e) => handleCambioEfectivoMixto(e.target.value)}
                                                placeholder="0.00"
                                                className="w-full h-10 bg-white border border-emerald-200 rounded-xl px-3 text-sm font-black text-emerald-950 tabular-nums outline-none focus:border-emerald-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-violet-800 mb-1">
                                                <Smartphone size={12} /> Yape S/
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.10"
                                                value={montoYape}
                                                onChange={(e) => handleCambioYapeMixto(e.target.value)}
                                                placeholder="0.00"
                                                className="w-full h-10 bg-white border border-violet-200 rounded-xl px-3 text-sm font-black text-emerald-950 tabular-nums outline-none focus:border-violet-500"
                                            />
                                        </div>
                                    </div>

                                    <div
                                        className={cx(
                                            'flex items-center justify-between px-3 py-1.5 rounded-xl text-[11px] font-black',
                                            Math.abs(diferenciaMixto) < 0.01
                                                ? 'bg-emerald-100/80 text-emerald-800'
                                                : 'bg-rose-100/80 text-rose-700'
                                        )}
                                    >
                                        <span>
                                            {Math.abs(diferenciaMixto) < 0.01
                                                ? 'Reparto cuadrado'
                                                : diferenciaMixto > 0
                                                  ? 'Falta asignar'
                                                  : 'Excede el total'}
                                        </span>
                                        <span className="tabular-nums">
                                            {Math.abs(diferenciaMixto) < 0.01
                                                ? `S/ ${total.toFixed(2)}`
                                                : `S/ ${Math.abs(diferenciaMixto).toFixed(2)}`}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {/* Resumen de Total + Botón primario de Cobro */}
                            <div className="pt-1 space-y-2.5">
                                <div className="flex items-baseline justify-between px-1">
                                    <span className="text-[11px] font-black uppercase tracking-[0.18em] text-gray-500">
                                        Total a Cobrar
                                    </span>
                                    <span className="text-3xl font-black text-emerald-950 tracking-tight tabular-nums leading-none">
                                        S/ {total.toFixed(2)}
                                    </span>
                                </div>

                                <Boton
                                    tono="crear"
                                    tamano="lg"
                                    ancho
                                    cargando={saving}
                                    disabled={cart.length === 0 || !isPaymentValid()}
                                    onClick={handleConfirmSale}
                                    icono={<CheckCircle2 size={18} />}
                                    clase="shadow-lg shadow-emerald-600/20"
                                >
                                    <span>
                                        {total > 0 ? `Cobrar S/ ${total.toFixed(2)}` : 'Finalizar Venta'}
                                    </span>
                                    {cart.length > 0 && isPaymentValid() && !searchTerm.trim() && (
                                        <kbd className="ml-1 text-[9px] font-black uppercase tracking-widest bg-white/20 border border-white/30 rounded-md px-1.5 py-0.5">
                                            Enter
                                        </kbd>
                                    )}
                                </Boton>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
};

export default VentaDirectaModal;
