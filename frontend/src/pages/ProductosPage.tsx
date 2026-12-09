// frontend/src/pages/ProductosPage.tsx
import { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Package,
    Plus,
    Search,
    Filter,
    Edit,
    ArrowUpDown,
    Store,
    ChefHat,
    Utensils,
    MinusCircle,
    Trash2,
    AlertTriangle,
    CheckCircle2,
    TrendingUp,
    DollarSign,
    Layers,
    Sparkles,
    X,
    Boxes,
    AlertCircle,
    Eye,
    Percent,
} from 'lucide-react';
import { Spinner, Badge, Button, DataTable, BusquedaDiferida } from '../components/ui';
import api from '../api/axios.config';
import toast from 'react-hot-toast';
import { useMutation } from '@tanstack/react-query';

// Modales
import { ProductoFormModal } from '../components/productos/ProductoFormModal';
import { AjusteStockModal } from '../components/productos/AjusteStockModal';
import { useConfirmacion } from '../components/ui';

/** Color estable por categoría: no depende del orden que envíe la API. */
function tonoCategoria(nombre: string): string {
    const n = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (n.includes('BEBIDA') && n.includes('PREPARADA')) return 'violeta';
    if (n.includes('BEBIDA')) return 'azul';
    if (n.includes('SNACK') || n.includes('COMIDA')) return 'ambar';
    if (n.includes('SERVICIO') || n.includes('ALQUILER')) return 'petroleo';
    if (n.includes('HIGIENE') || n.includes('CUIDADO')) return 'rosa';
    if (n.includes('ROPA') || n.includes('ACCESORIO')) return 'violeta';
    return 'neutro';
}

/** Color decorativo para avatares y chips de categorías */
function getCategoriaEstilo(nombre: string) {
    const n = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (n.includes('BEBIDA') && n.includes('PREPARADA')) {
        return {
            bg: 'bg-purple-500/10 dark:bg-purple-500/20',
            border: 'border-purple-500/30',
            text: 'text-purple-600 dark:text-purple-400',
            badgeBg: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
            gradient: 'from-purple-500 to-indigo-600',
        };
    }
    if (n.includes('BEBIDA')) {
        return {
            bg: 'bg-sky-500/10 dark:bg-sky-500/20',
            border: 'border-sky-500/30',
            text: 'text-sky-600 dark:text-sky-400',
            badgeBg: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
            gradient: 'from-sky-500 to-blue-600',
        };
    }
    if (n.includes('SNACK') || n.includes('COMIDA')) {
        return {
            bg: 'bg-amber-500/10 dark:bg-amber-500/20',
            border: 'border-amber-500/30',
            text: 'text-amber-600 dark:text-amber-400',
            badgeBg: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
            gradient: 'from-amber-500 to-orange-600',
        };
    }
    if (n.includes('SERVICIO') || n.includes('ALQUILER')) {
        return {
            bg: 'bg-teal-500/10 dark:bg-teal-500/20',
            border: 'border-teal-500/30',
            text: 'text-teal-600 dark:text-teal-400',
            badgeBg: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
            gradient: 'from-teal-500 to-emerald-600',
        };
    }
    if (n.includes('HIGIENE') || n.includes('CUIDADO')) {
        return {
            bg: 'bg-rose-500/10 dark:bg-rose-500/20',
            border: 'border-rose-500/30',
            text: 'text-rose-600 dark:text-rose-400',
            badgeBg: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
            gradient: 'from-rose-500 to-pink-600',
        };
    }
    return {
        bg: 'bg-emerald-500/10 dark:bg-emerald-500/20',
        border: 'border-emerald-500/30',
        text: 'text-emerald-600 dark:text-emerald-400',
        badgeBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
        gradient: 'from-emerald-500 to-teal-600',
    };
}

/** Montos grandes en forma corta para que quepan en una tarjeta de móvil. */
function formatearSolesCorto(valor: number): string {
    if (valor >= 1_000_000) {
        return `S/ ${new Intl.NumberFormat('es-PE', { notation: 'compact', maximumFractionDigits: 2 }).format(valor)}`;
    }
    return `S/ ${valor.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function ProductosPage() {
    const queryClient = useQueryClient();
    const confirmar = useConfirmacion();
    const [busquedaAplicada, setBusquedaAplicada] = useState('');
    const [filterCategory, setFilterCategory] = useState('ALL');
    const [filtroAlerta, setFiltroAlerta] = useState<'TODOS' | 'BAJO' | 'AGOTADO'>('TODOS');
    const { currentRole } = useAuthStore();
    const [activeLocation, setActiveLocation] = useState<'RECEPCION' | 'COCINA'>('RECEPCION');
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isAjusteOpen, setIsAjusteOpen] = useState(false);
    const [selectedProducto, setSelectedProducto] = useState<any>(null);

    // Resetear filtro al cambiar de ubicación
    useEffect(() => {
        setFilterCategory('ALL');
        setFiltroAlerta('TODOS');
    }, [activeLocation]);

    // 1. Obtener Productos
    const { data: productos, isLoading: isLoadingProds } = useQuery({
        queryKey: ['productos'],
        queryFn: async () => {
            const res = await api.get('/productos');
            return res.data.data;
        },
    });

    // 2. Obtener Categorías
    const { data: categorias } = useQuery({
        queryKey: ['categorias'],
        queryFn: async () => {
            const res = await api.get('/categorias');
            return res.data.data;
        },
    });

    // Productos base de la ubicación activa (para KPIs y cómputos de filtros)
    const baseProductos = useMemo(() => {
        if (!productos) return [];
        return productos.filter((p: any) => {
            if (p.categoria_id === 10) return false; // Excluir Migrados

            // Regla usuario COCINA
            if (currentRole?.nombre === 'COCINA') {
                if (p.categoria_id !== 1 && p.categoria_id !== 3 && p.categoria_id !== 13) return false;
                if (p.solo_fines_semana) {
                    const today = new Date().getDay();
                    const isWeekend = today === 0 || today === 6;
                    if (!isWeekend) return false;
                }
            }

            const prodLocation = p.ubicacion || 'RECEPCION';
            return prodLocation === activeLocation;
        });
    }, [productos, activeLocation, currentRole?.nombre]);

    // Estadísticas / KPIs de inventario
    const stats = useMemo(() => {
        let total = baseProductos.length;
        let controlados = 0;
        let stockBajo = 0;
        let agotados = 0;
        let valorTotal = 0;

        baseProductos.forEach((p: any) => {
            const sinControl = !Boolean(Number(p.controla_stock));
            const stockActual = Number(p.stock) || 0;
            const stockMin = Number(p.stock_minimo) || 0;
            const costoUnit = Number(p.costo) || Number(p.precio_venta) || 0;

            if (!sinControl) {
                controlados++;
                if (stockActual <= 0) {
                    agotados++;
                } else if (stockActual <= stockMin) {
                    stockBajo++;
                }
                valorTotal += stockActual * costoUnit;
            }
        });

        return {
            total,
            disponibles: controlados - stockBajo - agotados,
            stockBajo,
            agotados,
            valorTotal,
        };
    }, [baseProductos, activeLocation]);

    // Conteo por categoría para los chips de filtro
    const categoriaConteos = useMemo(() => {
        const counts: Record<string, number> = { ALL: baseProductos.length };
        baseProductos.forEach((p: any) => {
            const cid = String(p.categoria_id);
            counts[cid] = (counts[cid] || 0) + 1;
        });
        return counts;
    }, [baseProductos]);

    // Filtrado de la tabla
    const termino = busquedaAplicada.toLowerCase();
    const filteredProductos = useMemo(() => {
        return baseProductos.filter((p: any) => {
            const matchesSearch = p.nombre.toLowerCase().includes(termino) ||
                (p.codigo && p.codigo.toLowerCase().includes(termino));
            const matchesCategory = filterCategory === 'ALL' || String(p.categoria_id) === filterCategory;

            // Filtro por alerta de stock
            let matchesAlerta = true;
            const sinControl = !Boolean(Number(p.controla_stock));
            if (filtroAlerta === 'BAJO') {
                matchesAlerta = !sinControl && p.stock > 0 && p.stock <= p.stock_minimo;
            } else if (filtroAlerta === 'AGOTADO') {
                matchesAlerta = !sinControl && p.stock <= 0;
            }

            return matchesSearch && matchesCategory && matchesAlerta;
        });
    }, [baseProductos, termino, filterCategory, filtroAlerta]);

    const handleEdit = (producto: any) => {
        setSelectedProducto(producto);
        setIsFormOpen(true);
    };

    const handleAjuste = (producto: any) => {
        setSelectedProducto(producto);
        setIsAjusteOpen(true);
    };

    const handleNew = () => {
        setSelectedProducto(null);
        setIsFormOpen(true);
    };

    const deleteMutation = useMutation({
        mutationFn: (id: number) => api.post(`/productos/delete?id=${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['productos'] });
            queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
            toast.success('Producto eliminado correctamente');
        },
        onError: (error: any) => {
            toast.error(error.response?.data?.error || 'Error al eliminar producto');
        }
    });

    const handleDelete = async (producto: any) => {
        const { ok } = await confirmar({
            titulo: `Eliminar «${producto.nombre}»`,
            descripcion: 'Deja de aparecer en el catálogo. No se puede deshacer.',
            tono: 'peligro',
            textoConfirmar: 'Eliminar producto',
        });
        if (!ok) return;

        setSelectedProducto(producto);
        deleteMutation.mutate(producto.id);
    };

    if (isLoadingProds) {
        return (
            <div className="h-[60vh] flex flex-col items-center justify-center gap-3">
                <Spinner size="lg" />
                <p className="text-sm font-medium text-sauna-ink-secondary">Cargando catálogo e inventario...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-20">
            {/* HERO HEADER */}
            <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-5 text-white shadow-xl sm:p-6"
            >
                {/* Background decorative glow */}
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-teal-300/15 blur-3xl" />

                <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 shadow-inner backdrop-blur-md ring-1 ring-white/25 sm:h-14 sm:w-14">
                            {activeLocation === 'COCINA' ? (
                                <ChefHat className="h-7 w-7 text-amber-300" />
                            ) : (
                                <Boxes className="h-7 w-7 text-emerald-300" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
                                <h1 className="text-xl font-black leading-tight tracking-tight text-white sm:text-3xl">
                                    {activeLocation === 'COCINA' ? 'Inventario de Cocina' : 'Catálogo e Inventario'}
                                </h1>
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-emerald-100 backdrop-blur-sm">
                                    <Sparkles className="h-3 w-3 text-amber-300" />
                                    {activeLocation === 'COCINA' ? 'Costos & Insumos' : 'Recepción & Ventas'}
                                </span>
                            </div>
                            <p className="mt-1 hidden text-sm text-emerald-100/90 sm:block sm:text-base">
                                {activeLocation === 'COCINA'
                                    ? 'Monitoreo de insumos, costos, consumo y mermas culinarias.'
                                    : 'Control de existencias, precios de venta, alquileres y servicios.'}
                            </p>
                        </div>
                    </div>

                    {/* Controles del Hero: Selector de Ubicación + Botón Nuevo */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        {/* Selector de Ubicación */}
                        <div className="flex items-center rounded-xl bg-black/25 p-1 backdrop-blur-md ring-1 ring-white/15">
                            <button
                                type="button"
                                onClick={() => setActiveLocation('RECEPCION')}
                                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all sm:text-sm ${
                                    activeLocation === 'RECEPCION'
                                        ? 'bg-white text-emerald-950 shadow-md ring-1 ring-white/50'
                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                }`}
                            >
                                <Store className="h-4 w-4" />
                                <span>Recepción</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveLocation('COCINA')}
                                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all sm:text-sm ${
                                    activeLocation === 'COCINA'
                                        ? 'bg-amber-400 text-amber-950 shadow-md ring-1 ring-amber-300'
                                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                                }`}
                            >
                                <ChefHat className="h-4 w-4" />
                                <span>Cocina</span>
                            </button>
                        </div>

                        {/* Botón Nuevo Producto */}
                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={handleNew}
                            className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/30 transition-all hover:brightness-105"
                        >
                            <Plus className="h-4 w-4 stroke-[3]" />
                            <span>Nuevo {activeLocation === 'COCINA' ? 'Insumo' : 'Producto'}</span>
                        </motion.button>
                    </div>
                </div>
            </motion.div>

            {/* KPI STATS CARDS */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {/* 1. Total Artículos */}
                <motion.div
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => { setFiltroAlerta('TODOS'); setFilterCategory('ALL'); }}
                    className="cursor-pointer rounded-2xl border border-sauna-border bg-sauna-surface p-4 shadow-sm transition-all hover:border-emerald-500/50 hover:shadow-md"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">Total Ítems</span>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                            <Layers className="h-4 w-4" />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-black tracking-tight text-sauna-ink sm:text-3xl">{stats.total}</span>
                        <span className="text-xs font-medium text-sauna-ink-muted">{activeLocation === 'COCINA' ? 'insumos' : 'artículos'}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{stats.disponibles} con stock normal</span>
                    </div>
                </motion.div>

                {/* 2. Stock Bajo / Alerta */}
                <motion.div
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => setFiltroAlerta(filtroAlerta === 'BAJO' ? 'TODOS' : 'BAJO')}
                    className={`cursor-pointer rounded-2xl border p-4 shadow-sm transition-all hover:shadow-md ${
                        filtroAlerta === 'BAJO'
                            ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/30'
                            : 'border-sauna-border bg-sauna-surface hover:border-amber-500/50'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">Stock Bajo</span>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                            <AlertTriangle className="h-4 w-4" />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className={`text-2xl font-black tracking-tight sm:text-3xl ${stats.stockBajo > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-sauna-ink'}`}>
                            {stats.stockBajo}
                        </span>
                        <span className="text-xs font-medium text-sauna-ink-muted">por reponer</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        <span>≤ Stock mínimo asignado</span>
                    </div>
                </motion.div>

                {/* 3. Agotados */}
                <motion.div
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => setFiltroAlerta(filtroAlerta === 'AGOTADO' ? 'TODOS' : 'AGOTADO')}
                    className={`cursor-pointer rounded-2xl border p-4 shadow-sm transition-all hover:shadow-md ${
                        filtroAlerta === 'AGOTADO'
                            ? 'border-rose-500 bg-rose-500/10 ring-2 ring-rose-500/30'
                            : 'border-sauna-border bg-sauna-surface hover:border-rose-500/50'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">Agotados</span>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
                            <AlertCircle className="h-4 w-4" />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className={`text-2xl font-black tracking-tight sm:text-3xl ${stats.agotados > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-sauna-ink'}`}>
                            {stats.agotados}
                        </span>
                        <span className="text-xs font-medium text-sauna-ink-muted">sin existencias</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                        <span>Stock = 0 unidades</span>
                    </div>
                </motion.div>

                {/* 4. Valor del Inventario */}
                <motion.div
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.15 }}
                    className="min-w-0 rounded-2xl border border-sauna-border bg-sauna-surface p-4 shadow-sm transition-all hover:border-teal-500/50 hover:shadow-md"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">Valorización</span>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400">
                            <TrendingUp className="h-4 w-4" />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span
                            title={`S/ ${stats.valorTotal.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            className="cifras truncate text-sm font-black text-teal-600 dark:text-teal-400 min-[400px]:text-xl sm:text-3xl sm:tracking-tight"
                        >
                            {formatearSolesCorto(stats.valorTotal)}
                        </span>
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-xs font-medium text-sauna-ink-muted">
                        <span>Capital en stock activo</span>
                    </div>
                </motion.div>
            </div>

            {/* BARRA DE FILTROS Y CATEGORÍAS */}
            <div className="space-y-3.5">
                {/* Horizontal Category Chips */}
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">Categorías</span>
                    {(filterCategory !== 'ALL' || filtroAlerta !== 'TODOS') && (
                        <button
                            type="button"
                            onClick={() => {
                                setFilterCategory('ALL');
                                setFiltroAlerta('TODOS');
                            }}
                            className="flex items-center gap-1 text-xs font-semibold text-rose-500 transition-colors hover:text-rose-600"
                        >
                            <X className="h-3 w-3" />
                            Limpiar filtros
                        </button>
                    )}
                </div>

                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categorías de inventario">
                    {/* Botón TODO */}
                    <button
                        type="button"
                        onClick={() => setFilterCategory('ALL')}
                        aria-pressed={filterCategory === 'ALL'}
                        className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-sauna-green ${
                            filterCategory === 'ALL'
                                ? 'border-sauna-green bg-sauna-green text-sauna-on-accent'
                                : 'border-sauna-border bg-sauna-surface text-sauna-ink-secondary hover:border-sauna-green hover:bg-sauna-green-soft hover:text-sauna-green'
                        }`}
                    >
                        <span>Todos</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold transition-colors duration-150 ${
                            filterCategory === 'ALL' ? 'bg-sauna-on-accent/20 text-sauna-on-accent' : 'bg-sauna-control text-sauna-ink-muted'
                        }`}>
                            {categoriaConteos.ALL || 0}
                        </span>
                    </button>

                    {/* Chips de Categorías dinámicas */}
                    {categorias
                        ?.filter((cat: any) => {
                            if (currentRole?.nombre === 'COCINA') {
                                return cat.id === 1 || cat.id === 3 || cat.id === 13;
                            }
                            const catLoc = cat.ubicacion || 'RECEPCION';
                            if (activeLocation === 'RECEPCION' && cat.nombre.toUpperCase().includes('SERVICIO')) {
                                return true;
                            }
                            return catLoc === activeLocation;
                        })
                        .sort((a: any, b: any) => {
                            const order: Record<string, number> = {
                                'BEBIDAS': 1,
                                'BEBIDAS PREPARADAS': 2,
                                'BEBIDAS PREPARADAS Y MÁS': 2,
                                'SNACKS': 3,
                                'COMIDAS': 4,
                                'SERVICIOS': 5,
                                'ALQUILER': 6,
                                'HIGIENE Y CUIDADO': 7,
                                'ROPA Y ACCESORIOS': 8,
                            };
                            const nameA = a.nombre.toUpperCase();
                            const nameB = b.nombre.toUpperCase();
                            return (order[nameA] || 99) - (order[nameB] || 99);
                        })
                        .map((cat: any) => {
                            const isActive = filterCategory === String(cat.id);
                            const count = categoriaConteos[String(cat.id)] || 0;

                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setFilterCategory(String(cat.id))}
                                    aria-pressed={isActive}
                                    data-tono={tonoCategoria(cat.nombre)}
                                    className="categoria-inventario flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-transparent px-3.5 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-sauna-green"
                                >
                                    <span>{cat.nombre.replace(/\s*\(.*?\)\s*/g, '')}</span>
                                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                                        isActive ? 'bg-current/20' : 'bg-current/10'
                                    }`}>
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                </div>

                {/* BARRA DE BÚSQUEDA Y ESTADO */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <BusquedaDiferida onBuscar={setBusquedaAplicada}>
                        {(texto, setTexto) => (
                            <div className="relative flex-1 max-w-xl">
                                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sauna-ink-muted">
                                    <Search className="h-4 w-4" />
                                </div>
                                <input
                                    aria-label="Buscar en el inventario"
                                    className="min-h-11 w-full rounded-xl border border-sauna-border bg-sauna-surface py-2.5 pr-10 pl-10 text-sm font-medium text-sauna-ink shadow-sm outline-none placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                    placeholder={
                                        activeLocation === 'COCINA'
                                            ? 'Buscar insumo, carne, verdura por nombre o código...'
                                            : 'Buscar producto por nombre, código de barras...'
                                    }
                                    value={texto}
                                    onChange={(e) => setTexto(e.target.value)}
                                />
                                {texto ? (
                                    <button
                                        type="button"
                                        onClick={() => setTexto('')}
                                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-sauna-ink-muted hover:text-sauna-ink"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                ) : (
                                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-sauna-ink-muted">
                                        <Filter className="h-4 w-4" />
                                    </div>
                                )}
                            </div>
                        )}
                    </BusquedaDiferida>

                    {/* Badge contador de resultados */}
                    <div className="flex items-center gap-2 text-xs font-semibold text-sauna-ink-secondary">
                        <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
                        <span>Mostrando <strong>{filteredProductos.length}</strong> de {baseProductos.length} ítems</span>
                        {filtroAlerta !== 'TODOS' && (
                            <Badge variant={filtroAlerta === 'BAJO' ? 'warning' : 'error'} className="ml-1">
                                {filtroAlerta === 'BAJO' ? 'Filtro: Stock Bajo' : 'Filtro: Agotados'}
                            </Badge>
                        )}
                    </div>
                </div>
            </div>

            {/* TABLA DE PRODUCTOS REDISEÑADA */}
            <motion.section
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                aria-label="Productos del inventario"
                className="overflow-hidden rounded-2xl border border-sauna-border bg-sauna-surface shadow-sm"
            >
                <DataTable
                    rows={filteredProductos}
                    rowKey={(p: any) => p.id}
                    pageSize={50}
                    minWidth="760px"
                    tbodyClassName="divide-y divide-sauna-border"
                    rowClassName="transition-colors hover:bg-emerald-500/5 group"
                    empty={
                        <div className="py-16 text-center">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sauna-control text-sauna-ink-muted">
                                {activeLocation === 'COCINA' ? (
                                    <ChefHat className="h-7 w-7" />
                                ) : (
                                    <Package className="h-7 w-7" />
                                )}
                            </div>
                            <h3 className="mt-3 text-base font-bold text-sauna-ink">No se encontraron productos</h3>
                            <p className="mt-1 text-sm text-sauna-ink-muted">
                                No hay resultados en {activeLocation === 'COCINA' ? 'Cocina' : 'Recepción'} con los filtros actuales.
                            </p>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="mt-4"
                                onClick={() => {
                                    setFilterCategory('ALL');
                                    setFiltroAlerta('TODOS');
                                    setBusquedaAplicada('');
                                }}
                            >
                                Restablecer filtros
                            </Button>
                        </div>
                    }
                    columns={[
                        {
                            key: 'producto',
                            header: activeLocation === 'COCINA' ? 'Artículo / Insumo' : 'Producto',
                            mobile: 'title',
                            ordenar: (p: any) => p.nombre || null,
                            headerClassName: 'pl-6 font-bold text-sauna-ink',
                            cellClassName: 'pl-6 py-3.5',
                            cell: (p: any) => {
                                const catEstilo = getCategoriaEstilo(p.categoria_nombre || '');
                                return (
                                    <div className="flex items-center gap-3.5">
                                        {/* Avatar / Imagen */}
                                        <div className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border ${catEstilo.border} ${catEstilo.bg} shadow-inner`}>
                                            {p.imagen ? (
                                                <img src={p.imagen} alt={p.nombre} className="h-full w-full object-cover" />
                                            ) : activeLocation === 'COCINA' ? (
                                                <Utensils className={`h-5 w-5 ${catEstilo.text}`} />
                                            ) : (
                                                <Package className={`h-5 w-5 ${catEstilo.text}`} />
                                            )}
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="font-bold leading-snug text-sauna-ink">
                                                    {p.nombre}
                                                </p>
                                                {p.solo_fines_semana && (
                                                    <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                                        🗓️ Fines de Semana
                                                    </span>
                                                )}
                                            </div>

                                            <div className="mt-0.5 flex items-center gap-2 text-xs">
                                                {!(activeLocation === 'COCINA' && p.categoria_id === 3) && (
                                                    <span className="font-mono uppercase tracking-wider text-sauna-ink-muted">
                                                        {p.codigo || (activeLocation === 'COCINA' ? 'INSUMO' : 'SIN CÓDIGO')}
                                                    </span>
                                                )}
                                                {p.ubicacion && (
                                                    <span className="hidden text-[11px] font-medium text-sauna-ink-muted md:inline">
                                                        • {p.ubicacion}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            },
                        },
                        {
                            key: 'tipo',
                            mobile: 'hidden',
                            header: activeLocation === 'COCINA' ? 'Unidad' : 'Categoría / Tipo',
                            cellClassName: 'py-3.5',
                            cell: (p: any) => {
                                if (activeLocation === 'COCINA' && Boolean(Number(p.controla_stock))) {
                                    return (
                                        <Badge variant="neutral" className="font-mono text-xs font-bold">
                                            {p.unidad_medida || 'UND'}
                                        </Badge>
                                    );
                                }
                                const catEstilo = getCategoriaEstilo(p.categoria_nombre || '');
                                return (
                                    <div className="space-y-1">
                                        <span className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-bold ${catEstilo.badgeBg}`}>
                                            {p.categoria_nombre || 'Sin categoría'}
                                        </span>
                                        <div className="flex items-center gap-1 text-[11px] font-medium text-sauna-ink-muted uppercase">
                                            <span>{p.tipo}</span>
                                        </div>
                                    </div>
                                );
                            },
                        },
                        {
                            key: 'precio',
                            header: activeLocation === 'COCINA' ? 'Estado / Costo' : 'Precio / Costo',
                            ordenar: (p: any) => Number(p.precio_venta ?? p.precio_compra) || 0,
                            cellClassName: 'py-3.5',
                            cell: (p: any) => {
                                if (activeLocation === 'COCINA') {
                                    const stockActual = Number(p.stock) || 0;
                                    const stockMin = Number(p.stock_minimo) || 0;
                                    const costo = Number(p.costo) || 0;

                                    return (
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                {stockActual <= stockMin ? (
                                                    <Badge variant="error" dots>Crítico</Badge>
                                                ) : stockActual <= stockMin * 1.5 ? (
                                                    <Badge variant="warning" dots>Bajo</Badge>
                                                ) : (
                                                    <Badge variant="success" dots>Disponible</Badge>
                                                )}
                                            </div>
                                            {costo > 0 && (
                                                <p className="text-xs font-medium text-sauna-ink-muted">
                                                    Costo: S/ {costo.toFixed(2)}
                                                </p>
                                            )}
                                        </div>
                                    );
                                }

                                const precio = parseFloat(p.tipo === 'ALQUILER' ? p.precio_alquiler : p.precio_venta) || 0;
                                const costo = parseFloat(p.costo) || 0;
                                const tieneGanancia = precio > costo && costo > 0;
                                const margen = tieneGanancia ? Math.round(((precio - costo) / costo) * 100) : 0;

                                return (
                                    <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5">
                                            <span className={`cifras text-base font-black ${
                                                p.tipo === 'ALQUILER'
                                                    ? 'text-sky-600 dark:text-sky-400'
                                                    : 'text-emerald-600 dark:text-emerald-400'
                                            }`}>
                                                S/ {precio.toFixed(2)}
                                            </span>
                                            {p.tipo === 'ALQUILER' && (
                                                <span className="rounded bg-sky-100 px-1 text-[10px] font-bold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                                                    Alq.
                                                </span>
                                            )}
                                        </div>
                                        <div className="cifras flex items-center gap-1.5 text-xs text-sauna-ink-muted">
                                            {costo > 0 && <span>Costo: S/ {costo.toFixed(2)}</span>}
                                            {tieneGanancia && (
                                                <span className="inline-flex items-center text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                                    +{margen}%
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            },
                        },
                        {
                            key: 'cantidad',
                            header: 'Stock Actual',
                            align: 'center',
                            ordenar: (p: any) => Number(p.stock) || 0,
                            mobile: 'meta',
                            cellClassName: 'py-3.5',
                            cell: (p: any) => {
                                const sinControl = !Boolean(Number(p.controla_stock));

                                if (sinControl) {
                                    return (
                                        <div className="flex flex-col items-center gap-1">
                                            <span className="inline-flex items-center gap-1 rounded-full bg-sauna-control px-2.5 py-0.5 text-xs font-bold text-sauna-ink-secondary">
                                                <Sparkles className="h-3 w-3 text-amber-500" />
                                                Ilimitado
                                            </span>
                                            <span className="text-[10px] text-sauna-ink-muted">Sin inventario físico</span>
                                        </div>
                                    );
                                }

                                const stock = Number(p.stock) || 0;
                                const minStock = Number(p.stock_minimo) || 0;
                                const esCritico = stock <= minStock;
                                const esBajo = !esCritico && stock <= minStock * 1.5;

                                // Mini barra de progreso relativa
                                const maxReferencia = Math.max(minStock * 2.5, stock, 10);
                                const pct = Math.min(Math.round((stock / maxReferencia) * 100), 100);

                                return (
                                    <div className="flex flex-col items-center gap-1">
                                        <div className="flex items-baseline gap-1">
                                            <span className={`cifras text-xl font-black ${
                                                esCritico
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : esBajo
                                                        ? 'text-amber-600 dark:text-amber-400'
                                                        : 'text-sauna-ink'
                                            }`}>
                                                {stock}
                                            </span>
                                            <span className="text-xs font-semibold text-sauna-ink-muted">
                                                {activeLocation === 'COCINA' ? (p.unidad_medida || 'UND') : 'und'}
                                            </span>
                                        </div>

                                        {/* Barra visual de stock */}
                                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-sauna-control">
                                            <div
                                                className={`h-full rounded-full transition-all duration-300 ${
                                                    esCritico
                                                        ? 'bg-rose-500'
                                                        : esBajo
                                                            ? 'bg-amber-500'
                                                            : 'bg-emerald-500'
                                                }`}
                                                style={{ width: `${Math.max(pct, 5)}%` }}
                                            />
                                        </div>

                                        {minStock > 0 && (
                                            <span className="text-[10px] text-sauna-ink-muted">
                                                Mín: {minStock}
                                            </span>
                                        )}
                                    </div>
                                );
                            },
                        },
                        {
                            key: 'acciones',
                            header: 'Acciones',
                            align: 'right',
                            mobile: 'actions',
                            headerClassName: 'pr-6 font-bold text-sauna-ink',
                            cellClassName: 'pr-6 py-3.5',
                            cell: (p: any) => {
                                const sinStock = !Boolean(Number(p.controla_stock));

                                return (
                                    <div className="flex items-center justify-end gap-2 opacity-100 transition-opacity md:gap-1.5 md:opacity-80 md:group-hover:opacity-100">
                                        {/* Botón Abastecer / Ajustar Stock */}
                                        {!sinStock && (
                                            <motion.button
                                                whileHover={{ scale: 1.05 }}
                                                whileTap={{ scale: 0.95 }}
                                                onClick={() => handleAjuste(p)}
                                                title="Ajustar o abastecer stock"
                                                className="flex min-h-10 items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-600 transition-all hover:bg-emerald-600 hover:text-white md:min-h-8 md:px-2.5 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-600"
                                            >
                                                <ArrowUpDown className="h-3.5 w-3.5" />
                                                <span>
                                                    {activeLocation === 'COCINA' ? 'Abastecer' : 'Stock'}
                                                </span>
                                            </motion.button>
                                        )}

                                        {/* Botón Salida Cocina */}
                                        {activeLocation === 'COCINA' && Boolean(Number(p.controla_stock)) && (
                                            <motion.button
                                                whileHover={{ scale: 1.05 }}
                                                whileTap={{ scale: 0.95 }}
                                                onClick={() => handleAjuste(p)}
                                                title="Registrar merma o consumo"
                                                className="flex min-h-10 items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-600 transition-all hover:bg-amber-600 hover:text-white md:min-h-8 md:px-2.5 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-600"
                                            >
                                                <MinusCircle className="h-3.5 w-3.5" />
                                                <span>Salida</span>
                                            </motion.button>
                                        )}

                                        {/* Botón Editar */}
                                        <motion.button
                                            whileHover={{ scale: 1.05 }}
                                            whileTap={{ scale: 0.95 }}
                                            onClick={() => handleEdit(p)}
                                            title="Editar producto"
                                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 md:h-8 md:w-8 bg-sky-500/10 text-sky-600 transition-all hover:bg-sky-600 hover:text-white dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-600"
                                        >
                                            <Edit className="h-3.5 w-3.5" />
                                        </motion.button>

                                        {/* Botón Eliminar */}
                                        <motion.button
                                            whileHover={{ scale: 1.05 }}
                                            whileTap={{ scale: 0.95 }}
                                            onClick={() => handleDelete(p)}
                                            title="Eliminar producto"
                                            disabled={deleteMutation.isPending && selectedProducto?.id === p.id}
                                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/30 md:h-8 md:w-8 bg-rose-500/10 text-rose-600 transition-all hover:bg-rose-600 hover:text-white disabled:opacity-50 dark:bg-rose-500/20 dark:text-rose-300 dark:hover:bg-rose-600"
                                        >
                                            {deleteMutation.isPending && selectedProducto?.id === p.id ? (
                                                <Spinner size="sm" />
                                            ) : (
                                                <Trash2 className="h-3.5 w-3.5" />
                                            )}
                                        </motion.button>
                                    </div>
                                );
                            },
                        },
                    ]}
                />
            </motion.section>

            {/* MODALES */}
            {isFormOpen && (
                <ProductoFormModal
                    isOpen={isFormOpen}
                    onClose={() => setIsFormOpen(false)}
                    producto={selectedProducto}
                    onSuccess={() => {
                        queryClient.invalidateQueries({ queryKey: ['productos'] });
                        queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
                        setIsFormOpen(false);
                    }}
                    categorias={categorias}
                    activeLocation={activeLocation}
                />
            )}

            {isAjusteOpen && selectedProducto && (
                <AjusteStockModal
                    isOpen={isAjusteOpen}
                    onClose={() => setIsAjusteOpen(false)}
                    producto={selectedProducto}
                    onSuccess={() => {
                        queryClient.invalidateQueries({ queryKey: ['productos'] });
                        queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
                        setIsAjusteOpen(false);
                    }}
                />
            )}
        </div>
    );
}
