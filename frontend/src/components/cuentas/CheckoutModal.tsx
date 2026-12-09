// frontend/src/components/cuentas/CheckoutModal.tsx
import { useState, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Wallet,
    X,
    CheckCircle,
    CheckCircle2,
    AlertTriangle,
    Key,
    Package,
    Plus,
    Trash2,
    Users,
    Smartphone,
    Receipt,
    Coins,
    QrCode,
    Sparkles,
    Check,
    ArrowRight,
    Tag,
} from 'lucide-react';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { BoletaModal } from '../boletas/BoletaModal';
import { useConfirmacion } from '../ui';
import { useDialogoModal } from '../../hooks/useDialogoModal';

interface Props {
    ingreso: any;
    onClose: () => void;
    initialPayValues?: {
        efectivo?: number;
        yape?: number;
    };
}

export function CheckoutModal({ ingreso: initialIngreso, onClose, initialPayValues }: Props) {
    const [efectivo, setEfectivo] = useState(initialPayValues?.efectivo?.toString() || '0');
    const [yape, setYape] = useState(initialPayValues?.yape?.toString() || '0');
    const [penalidad, setPenalidad] = useState('0');
    const confirmar = useConfirmacion();
    const [descuento, setDescuento] = useState('0');

    // Estado para rastrear items perdidos con detalles
    const [pendingIncidence, setPendingIncidence] = useState<{ tipo: string; nombre: string; precio: string }>({
        tipo: 'ALQUILER',
        nombre: '',
        precio: '0',
    });

    interface ItemPerdido {
        tipo: 'LLAVE' | 'ALQUILER';
        nombre: string;
        cantidad: number;
        precio_unitario: number;
        total: number;
    }
    const [itemsPerdidos, setItemsPerdidos] = useState<ItemPerdido[]>([]);

    const [emitirBoleta, setEmitirBoleta] = useState(true);
    const [boletaEmitida, setBoletaEmitida] = useState<number | null>(null);

    const dialogoRef = useRef<HTMLDivElement>(null);
    useDialogoModal({
        abierto: boletaEmitida === null,
        onCerrar: onClose,
        ref: dialogoRef,
    });

    const { data: facturacion } = useQuery<{ habilitada: boolean; serie: string }>({
        queryKey: ['facturacion-estado'],
        queryFn: async () => (await api.get('/facturacion')).data.data,
        staleTime: 10 * 60 * 1000,
    });

    interface LineaPersonas {
        l: string;
        k: string;
        p: number;
        c: number;
    }
    const cargoPorPerdida = itemsPerdidos.reduce((sum, item) => sum + item.total, 0);

    const PRECIO_LLAVE_CANDADO = 10;
    const queryClient = useQueryClient();

    // 1. Obtener datos frescos de activos
    const { data: ingresoData } = useQuery({
        queryKey: ['ingreso_checkout', initialIngreso.id],
        queryFn: async () => {
            const res = await api.get('/ingresos/activos');
            return res.data.data.find((i: any) => i.id === initialIngreso.id) || initialIngreso;
        },
        refetchInterval: 5000,
    });

    const { data: consumos } = useQuery({
        queryKey: ['consumos_checkout', initialIngreso.id],
        queryFn: async () => {
            const res = await api.get(`/consumos?ingreso_id=${initialIngreso.id}`);
            return res.data.data;
        },
    });

    const { data: productosAlquiler } = useQuery({
        queryKey: ['productos_alquiler'],
        queryFn: async () => {
            const res = await api.get('/productos');
            return res.data.data.filter((p: any) => p.tipo === 'ALQUILER');
        },
    });

    const { data: tarifas } = useQuery({
        queryKey: ['tarifas'],
        queryFn: async () => {
            const res = await api.get('/tarifas');
            return res.data.data;
        },
    });

    const tarifaToKey = (categoria: string): string => {
        const cat = categoria.toUpperCase().trim();
        if (cat.includes('ADULTO') && !cat.includes('MAYOR')) return 'cantidad_adultos';
        if (cat.includes('NI') && !cat.includes('NIVEL')) return 'cantidad_ninos';
        if (cat.includes('ADOLESC')) return 'cantidad_adolescentes';
        if (cat.includes('MAYOR')) return 'cantidad_adultos_mayores';
        if (cat.includes('ACADEMIA')) return 'cantidad_academia';
        return 'cantidad_' + categoria.toLowerCase().trim().replace(/[^a-z0-9_]+/g, '_');
    };

    const ingreso = ingresoData || initialIngreso;

    const alquileres = consumos?.filter((c: any) => c.tipo === 'ALQUILER' || c.estado_alquiler === 'EN_USO') || [];
    const alquileresPendientes = alquileres.filter((c: any) => c.estado_alquiler === 'EN_USO');
    const llavesPendientes = (ingreso.llaves_entregadas || 0) - (ingreso.llaves_devueltas || 0);

    const hasPendingItems = llavesPendientes > 0 || alquileresPendientes.length > 0;

    const totalBruto =
        parseFloat(ingreso.subtotal_acceso || 0) +
        parseFloat(ingreso.subtotal_consumos || 0) +
        parseFloat(ingreso.subtotal_servicios || 0);

    const pagadoPreviamente = parseFloat(ingreso.monto_pagado_inicio || 0);

    const parseVal = (v: any) => {
        if (typeof v === 'number') return v;
        return parseFloat(v?.toString().replace(',', '.') || '0') || 0;
    };

    const totalConRecargos = totalBruto + parseVal(penalidad) + cargoPorPerdida - parseVal(descuento);
    const totalPagar = Math.max(0, totalConRecargos - pagadoPreviamente);

    const totalInput = parseVal(efectivo) + parseVal(yape);
    const faltante = Math.max(0, totalPagar - totalInput);
    const vuelto = Math.max(0, totalInput - totalPagar);

    const bloqueadoPorPendientes = hasPendingItems;

    const textoBloqueo =
        llavesPendientes > 0 && alquileresPendientes.length > 0
            ? 'Recibe la llave y las prendas'
            : llavesPendientes > 0
            ? `Recibe ${llavesPendientes === 1 ? 'la llave' : `las ${llavesPendientes} llaves`}`
            : alquileresPendientes.length === 1
            ? `Recibe ${alquileresPendientes[0].producto_nombre}`
            : `Recibe las ${alquileresPendientes.length} prendas`;

    const checkoutMutation = useMutation({
        mutationFn: (data: any) => api.post('/checkout', data, { timeout: 25000 }),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            queryClient.invalidateQueries({ queryKey: ['timers', 'operativos'] });
            queryClient.invalidateQueries({ queryKey: ['caja-sesion'] });
            queryClient.invalidateQueries({ queryKey: ['caja-movimientos'] });
            queryClient.invalidateQueries({ queryKey: ['inicio-ventas'] });
            queryClient.invalidateQueries({ queryKey: ['inicio-graficos'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
            queryClient.invalidateQueries({ queryKey: ['productos'] });

            if (res.data.data.boleta_id) {
                setBoletaEmitida(res.data.data.boleta_id);
                return;
            }

            toast.success('Salida finalizada. Todo cubierto.');
            onClose();
        },
        onError: (error: any) => {
            console.error('Checkout error:', error);
            const message = error.response?.data?.error?.message || error.message || 'Error al procesar el pago';
            toast.error(message);
        },
    });

    const keyReturnOperation = useRef<{ ingreso: number; id: string } | null>(null);
    const returnKeyMutation = useMutation({
        mutationFn: () => {
            if (!keyReturnOperation.current || keyReturnOperation.current.ingreso !== initialIngreso.id) {
                keyReturnOperation.current = { ingreso: initialIngreso.id, id: (globalThis.crypto?.randomUUID?.() || 'llave-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)) };
            }
            return api.post('/ingresos/devolver-llaves', {
                ingreso_id: initialIngreso.id, cantidad: 1, operacion_id: keyReturnOperation.current.id,
            });
        },
        onSuccess: () => {
            keyReturnOperation.current = null;
            queryClient.invalidateQueries({ queryKey: ['ingreso_checkout'] });
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            toast.success('Llave devuelta');
        },
        onError: (err: any) => toast.error(err.response?.data?.error?.message || 'Error al devolver llave'),
    });

    const returnItemMutation = useMutation({
        mutationFn: (data: { id: number; estado: string }) =>
            api.post('/consumos/devolver', { consumo_id: data.id, estado: data.estado }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['consumos_checkout'] });
            toast.success('Prenda recibida en orden');
        },
        onError: () => toast.error('Error al actualizar item'),
    });

    const deleteConsumoMutation = useMutation({
        mutationFn: (id: number) => api.post('/consumos/delete', { id }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['consumos_checkout'] });
            queryClient.invalidateQueries({ queryKey: ['timers', 'operativos'] });
            queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
            queryClient.invalidateQueries({ queryKey: ['productos'] });
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            queryClient.invalidateQueries({ queryKey: ['ingreso_checkout'] });
            toast.success('Item eliminado de la cuenta');
        },
        onError: () => toast.error('Error al eliminar item'),
    });

    const quitarPersonasMutation = useMutation({
        mutationFn: (data: { columna: string; cantidad: number }) =>
            api.post('/ingresos/agregar-personas', {
                ingreso_id: ingreso.id,
                [data.columna]: -data.cantidad,
            }),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['ingreso_checkout'] });
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            if (res.data?.data?.message === 'No hay cambios') {
                toast.error('Esa tarifa ya no está activa: ajústala desde Ventas y comprobantes.');
                return;
            }
            toast.success('Línea quitada de la cuenta');
        },
        onError: (err: any) =>
            toast.error(err.response?.data?.error?.message || 'No se pudo quitar la línea'),
    });

    const handleCheckout = () => {
        if (bloqueadoPorPendientes) {
            toast.error('Falta recibir un activo. Márcalo como devuelto o como perdido.');
            return;
        }

        if (faltante > 0) {
            toast.error('El monto pagado es insuficiente para cubrir la cuenta');
            return;
        }

        checkoutMutation.mutate({
            ingreso_id: ingreso.id,
            monto_efectivo: parseVal(efectivo),
            monto_yape: parseVal(yape),
            monto_plin: 0,
            monto_transferencia: 0,
            monto_tarjeta: 0,
            recargo_penalidad: parseVal(penalidad),
            descuento: parseVal(descuento),
            permitir_pendientes: false,
            devolver_todo: false,
            cargo_perdida: cargoPorPerdida,
            items_perdidos: itemsPerdidos,
            emitir_boleta: emitirBoleta,
        });
    };

    if (boletaEmitida !== null) {
        return (
            <BoletaModal
                boletaId={boletaEmitida}
                reciénCobrada
                onClose={() => {
                    setBoletaEmitida(null);
                    onClose();
                }}
            />
        );
    }

    return (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-0 sm:p-4">
            {/* Fondo con velo suave */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Diálogo Principal */}
            <motion.div
                ref={dialogoRef}
                role="dialog"
                aria-modal="true"
                aria-label="Cobro y salida"
                tabIndex={-1}
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="relative w-full max-w-7xl h-full sm:h-[92vh] bg-sauna-control rounded-none sm:rounded-3xl shadow-2xl flex flex-col md:flex-row overflow-y-auto md:overflow-hidden outline-none border border-sauna-border"
            >
                {/* ------------------------------------------------------------------
                 * IZQUIERDA · Devoluciones, incidencias y detalle de la cuenta (60%)
                 * ------------------------------------------------------------------ */}
                <div className="w-full md:w-[60%] flex flex-col h-auto md:h-full min-h-0 relative z-10 bg-sauna-control">
                    {/* Encabezado Izquierdo */}
                    <div className="px-5 py-3.5 bg-sauna-surface border-b border-sauna-border flex justify-between items-center sticky top-0 z-20">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="size-10 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-700/20">
                                <Users className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <h1 className="text-base font-black text-sauna-ink leading-tight truncate">
                                    {ingreso.cliente_nombre || 'Cliente General'}
                                </h1>
                                <div className="flex items-center gap-2 mt-0.5">
                                    <span className="px-2 py-0.5 rounded-md bg-sauna-control text-xs font-black text-sauna-ink border border-sauna-border font-mono">
                                        Locker #{ingreso.codigo ? ingreso.codigo.split('-')[1] || ingreso.codigo : '—'}
                                    </span>
                                    <span className="text-xs text-sauna-ink-muted flex items-center gap-1 font-bold">
                                        <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        Cobro & Liquidación
                                    </span>
                                </div>
                            </div>
                        </div>

                        <motion.button
                            type="button"
                            whileTap={{ scale: 0.88 }}
                            onClick={onClose}
                            aria-label="Cerrar"
                            className="size-9 rounded-xl bg-sauna-control hover:bg-sauna-border text-sauna-ink-secondary hover:text-sauna-ink flex items-center justify-center transition-colors shrink-0 shadow-2xs"
                        >
                            <X className="w-5 h-5" />
                        </motion.button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
                        {/* 1 · Devolución de Activos */}
                        <section className="bg-sauna-surface rounded-2xl border border-sauna-border p-4 shadow-xs">
                            <div className="flex items-center justify-between gap-3 mb-3">
                                <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-sauna-ink">
                                    <Key className="w-4 h-4 text-amber-500" /> Control de Devolución de Activos
                                </h3>
                                {hasPendingItems && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-black tracking-wide">
                                        Pendientes por recibir
                                    </span>
                                )}
                            </div>

                            {!hasPendingItems ? (
                                <motion.div
                                    initial={{ opacity: 0, y: 5 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-3 flex items-center gap-2.5"
                                >
                                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                                        Todo recibido: lockers, llaves y prendas en perfecto orden.
                                    </p>
                                </motion.div>
                            ) : (
                                <div className="space-y-2">
                                    {llavesPendientes > 0 && (
                                        <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="size-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                                                    <Key className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-black text-sauna-ink">Llave del Casillero</p>
                                                    <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                                                        {llavesPendientes} {llavesPendientes === 1 ? 'llave pendiente' : 'llaves pendientes'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <motion.button
                                                    type="button"
                                                    whileTap={{ scale: 0.95 }}
                                                    onClick={() => returnKeyMutation.mutate()}
                                                    className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black tracking-wide transition-colors flex items-center gap-1.5 shadow-xs"
                                                >
                                                    <Check className="w-3.5 h-3.5" /> Recibir Llave
                                                </motion.button>
                                                <motion.button
                                                    type="button"
                                                    whileTap={{ scale: 0.95 }}
                                                    onClick={async () => {
                                                        const { ok } = await confirmar({
                                                            titulo: 'Reportar llave perdida',
                                                            descripcion: `Se añade a la cuenta una penalidad de S/ ${PRECIO_LLAVE_CANDADO.toFixed(2)} y la llave deja de estar pendiente.`,
                                                            tono: 'peligro',
                                                            textoConfirmar: 'Cobrar pérdida (S/ 10)',
                                                        });
                                                        if (!ok) return;

                                                        returnKeyMutation.mutate();
                                                        setItemsPerdidos((p) => [
                                                            ...p,
                                                            {
                                                                tipo: 'LLAVE',
                                                                nombre: 'Llave extraviada',
                                                                cantidad: 1,
                                                                precio_unitario: PRECIO_LLAVE_CANDADO,
                                                                total: PRECIO_LLAVE_CANDADO,
                                                            },
                                                        ]);
                                                    }}
                                                    title="Reportar pérdida"
                                                    className="h-9 px-2.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border border-rose-500/20 text-xs font-bold transition-colors flex items-center gap-1"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" /> Perdida
                                                </motion.button>
                                            </div>
                                        </div>
                                    )}

                                    {alquileresPendientes.map((item: any) => (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-sauna-border bg-sauna-control/50"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="size-9 rounded-xl bg-sauna-surface border border-sauna-border flex items-center justify-center text-sauna-accent shrink-0">
                                                    <Package className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-black text-sauna-ink truncate">
                                                        {item.producto_nombre}
                                                    </p>
                                                    <p className="text-xs text-sauna-ink-muted">Prenda de alquiler en uso</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <motion.button
                                                    type="button"
                                                    whileTap={{ scale: 0.95 }}
                                                    onClick={() =>
                                                        returnItemMutation.mutate({ id: item.id, estado: 'DEVUELTO' })
                                                    }
                                                    className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors flex items-center gap-1.5 shadow-xs"
                                                >
                                                    <Check className="w-3.5 h-3.5" /> Recibir
                                                </motion.button>
                                                <motion.button
                                                    type="button"
                                                    whileTap={{ scale: 0.95 }}
                                                    onClick={async () => {
                                                        const p = parseFloat(item.precio_unitario) || 15;
                                                        const { ok } = await confirmar({
                                                            titulo: `Reportar ${item.producto_nombre} como perdido`,
                                                            descripcion: `Se añade a la cuenta una penalidad de S/ ${p.toFixed(2)} y el alquiler deja de estar pendiente.`,
                                                            tono: 'peligro',
                                                            textoConfirmar: 'Cobrar pérdida',
                                                        });
                                                        if (!ok) return;

                                                        returnItemMutation.mutate({ id: item.id, estado: 'PERDIDO' });
                                                        setItemsPerdidos((prev) => [
                                                            ...prev,
                                                            {
                                                                tipo: 'ALQUILER',
                                                                nombre: item.producto_nombre,
                                                                cantidad: 1,
                                                                precio_unitario: p,
                                                                total: p,
                                                            },
                                                        ]);
                                                    }}
                                                    title="Reportar pérdida"
                                                    className="size-9 rounded-xl text-sauna-ink-muted hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </motion.button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* 2 · Incidencias y Multas */}
                        <section className="bg-sauna-surface rounded-2xl border border-sauna-border p-4 space-y-3 shadow-xs">
                            <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-sauna-ink">
                                <AlertTriangle className="w-4 h-4 text-rose-500" /> Registro de Multas o Daños
                            </h3>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-sauna-ink-secondary mb-1">
                                        Plantilla rápida
                                    </label>
                                    <select
                                        className="w-full h-10 px-3 text-xs font-semibold text-sauna-ink bg-sauna-control border border-sauna-border rounded-xl outline-none cursor-pointer focus:border-sauna-green"
                                        onChange={(e) => {
                                            const value = e.target.value;
                                            if (value === 'CUSTOM') {
                                                setPendingIncidence({ tipo: 'ALQUILER', nombre: '', precio: '0' });
                                                e.target.value = '';
                                                return;
                                            }
                                            const [t, n] = value.split('|');
                                            if (t) {
                                                setPendingIncidence({ tipo: t, nombre: n, precio: '0' });
                                                e.target.value = '';
                                            }
                                        }}
                                        defaultValue=""
                                    >
                                        <option value="" disabled>
                                            Seleccionar plantilla...
                                        </option>
                                        <optgroup label="General">
                                            <option value="CUSTOM">✏️ Personalizado / manual</option>
                                            <option value="LLAVE|Llave/Candado">🔐 Llave de casillero</option>
                                        </optgroup>
                                        <optgroup label="Menaje / Utensilios">
                                            <option value="ALQUILER|Vaso">🥛 Vaso roto</option>
                                            <option value="ALQUILER|Plato">🍽️ Plato roto</option>
                                            <option value="ALQUILER|Jarra">🏺 Jarra</option>
                                            <option value="ALQUILER|Cerveza (Envase)">🍺 Envase de cerveza</option>
                                        </optgroup>
                                        {productosAlquiler?.length > 0 && (
                                            <optgroup label="Prendas de alquiler">
                                                {Array.from(new Set(productosAlquiler.map((p: any) => p.nombre))).map(
                                                    (name: any) => {
                                                        const prod = productosAlquiler.find(
                                                            (p: any) => p.nombre === name
                                                        );
                                                        return (
                                                            <option key={prod.id} value={`ALQUILER|${prod.nombre}`}>
                                                                📦 {prod.nombre}
                                                            </option>
                                                        );
                                                    }
                                                )}
                                            </optgroup>
                                        )}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-sauna-ink-secondary mb-1">
                                        Monto de la multa
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1 h-10 flex items-center bg-sauna-control border border-sauna-border rounded-xl px-3 focus-within:border-sauna-green">
                                            <span className="text-xs font-bold text-sauna-ink-muted mr-1.5">S/</span>
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                className="w-full bg-transparent text-sm font-black text-sauna-ink tabular-nums outline-none"
                                                value={pendingIncidence.precio === '0' ? '' : pendingIncidence.precio}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    if (/^[0-9.,]*$/.test(val))
                                                        setPendingIncidence({ ...pendingIncidence, precio: val });
                                                }}
                                                placeholder="0.00"
                                            />
                                        </div>
                                        <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.9 }}
                                            onClick={() => {
                                                const pNum = parseVal(pendingIncidence.precio);
                                                if (!pendingIncidence.nombre || pNum <= 0) {
                                                    toast.error('Ingrese nombre y monto válido');
                                                    return;
                                                }
                                                setItemsPerdidos((prev) => [
                                                    ...prev,
                                                    {
                                                        tipo: pendingIncidence.tipo as ItemPerdido['tipo'],
                                                        nombre: pendingIncidence.nombre,
                                                        cantidad: 1,
                                                        precio_unitario: pNum,
                                                        total: pNum,
                                                    },
                                                ]);
                                                toast.success('Multa añadida a la cuenta');
                                                setPendingIncidence({ tipo: 'ALQUILER', nombre: '', precio: '0' });
                                            }}
                                            disabled={!pendingIncidence.nombre || parseVal(pendingIncidence.precio) <= 0}
                                            className={`size-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                                !pendingIncidence.nombre || parseVal(pendingIncidence.precio) <= 0
                                                    ? 'bg-sauna-control text-sauna-ink-muted cursor-not-allowed border border-sauna-border'
                                                    : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                                            }`}
                                        >
                                            <Plus className="w-4 h-4" />
                                        </motion.button>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <input
                                    type="text"
                                    className="w-full h-10 px-3 text-xs font-semibold text-sauna-ink bg-sauna-control border border-sauna-border rounded-xl outline-none focus:border-sauna-green placeholder:font-normal placeholder:text-sauna-ink-muted"
                                    value={pendingIncidence.nombre}
                                    onChange={(e) =>
                                        setPendingIncidence({ ...pendingIncidence, nombre: e.target.value })
                                    }
                                    placeholder="Motivo o detalle (ej: toalla manchada, vaso roto...)"
                                />
                            </div>

                            {/* Lista de multas añadidas */}
                            {itemsPerdidos.length > 0 && (
                                <div className="space-y-1.5 pt-1">
                                    <AnimatePresence>
                                        {itemsPerdidos.map((item, idx) => (
                                            <motion.div
                                                key={`lost-${idx}`}
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: 10 }}
                                                className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-50/50 dark:bg-rose-950/20"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                                    <span className="text-xs font-bold text-sauna-ink truncate">
                                                        {item.nombre}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-xs font-black text-rose-600 dark:text-rose-400 tabular-nums">
                                                        + S/ {item.total.toFixed(2)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setItemsPerdidos((prev) =>
                                                                prev.filter((_, i) => i !== idx)
                                                            )
                                                        }
                                                        className="text-sauna-ink-muted hover:text-rose-600 p-1"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                </div>
                            )}
                        </section>

                        {/* 3 · Detalle Completo de Consumos */}
                        <section className="bg-sauna-surface rounded-2xl border border-sauna-border overflow-hidden shadow-xs">
                            <div className="px-4 py-2.5 border-b border-sauna-border bg-sauna-control/40 flex justify-between items-center">
                                <h3 className="text-xs font-black uppercase tracking-wider text-sauna-ink flex items-center gap-1.5">
                                    <Tag className="w-3.5 h-3.5 text-sauna-accent" /> Detalle de Consumos y Accesos
                                </h3>
                                <span className="text-xs font-mono font-bold text-sauna-ink-secondary">
                                    #{ingreso.id}
                                </span>
                            </div>

                            <div className="p-2.5 max-h-[260px] overflow-y-auto custom-scrollbar space-y-1">
                                {(ingreso.tarifas_normalizadas
                                    ? (ingreso.tarifas_aplicadas || []).map((t: any) => ({
                                        l: t.descripcion, k: 'tarifa_' + t.tarifa_id,
                                        p: Number(t.precio_unitario), c: Number(t.cantidad),
                                    }))
                                    : (tarifas || []).map((t: any) => ({
                                        l: t.categoria, k: (t.clave || tarifaToKey(t.categoria)),
                                        p: parseFloat(t.precio) || 0,
                                        c: parseInt(ingreso[(t.clave || tarifaToKey(t.categoria))] || 0),
                                    })))
                                    .filter((x: LineaPersonas) => x.c > 0)
                                    .map((item: LineaPersonas, indice: number) => (
                                        <div
                                            key={item.k + '-' + indice}
                                            className="px-2.5 py-1.5 flex justify-between items-center gap-3 rounded-xl hover:bg-sauna-control transition-colors text-xs"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className="size-5 rounded-md bg-sauna-control font-black tabular-nums flex items-center justify-center text-sauna-ink shrink-0 border border-sauna-border text-[11px]">
                                                    {item.c}
                                                </span>
                                                <span className="font-bold text-sauna-ink truncate">{item.l}</span>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="font-bold text-sauna-ink tabular-nums">
                                                    S/ {(item.c * item.p).toFixed(2)}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        const { ok } = await confirmar({
                                                            titulo: `Quitar ${item.c} × ${item.l}`,
                                                            descripcion: 'Se descuenta del acceso y el total baja.',
                                                            tono: 'peligro',
                                                            textoConfirmar: 'Quitar del acceso',
                                                        });
                                                        if (!ok) return;

                                                        quitarPersonasMutation.mutate({
                                                            columna: item.k,
                                                            cantidad: item.c,
                                                        });
                                                    }}
                                                    disabled={quitarPersonasMutation.isPending}
                                                    className="size-6 rounded text-sauna-ink-muted hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}

                                {consumos
                                    ?.filter((c: any) => ['VENTA', 'ALQUILER', 'SERVICIO'].includes(c.tipo))
                                    .map((c: any) => (
                                        <div
                                            key={c.id}
                                            className="px-2.5 py-1.5 flex justify-between items-center gap-3 rounded-xl hover:bg-sauna-control transition-colors text-xs"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className="size-5 rounded-md bg-sauna-control font-black tabular-nums flex items-center justify-center text-sauna-ink shrink-0 border border-sauna-border text-[11px]">
                                                    {c.cantidad}
                                                </span>
                                                <span className="font-bold text-sauna-ink truncate">
                                                    {c.producto_nombre}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="font-bold text-sauna-ink tabular-nums">
                                                    S/ {(c.cantidad * c.precio_unitario).toFixed(2)}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        const { ok } = await confirmar({
                                                            titulo: `Quitar ${c.producto_nombre}`,
                                                            descripcion:
                                                                'Se descuenta de la cuenta y el stock vuelve a su sitio.',
                                                            tono: 'peligro',
                                                            textoConfirmar: 'Quitar consumo',
                                                        });
                                                        if (!ok) return;

                                                        deleteConsumoMutation.mutate(c.id);
                                                    }}
                                                    className="size-6 rounded text-sauna-ink-muted hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}

                                {pagadoPreviamente > 0 && (
                                    <div className="px-3 py-2 mt-2 flex justify-between items-center rounded-xl bg-emerald-500/15 border border-emerald-500/25">
                                        <span className="flex items-center gap-1.5 text-xs font-black text-emerald-800 dark:text-emerald-200">
                                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />{' '}
                                            Adelanto Previo Cubierto
                                        </span>
                                        <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                                            − S/ {pagadoPreviamente.toFixed(2)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>

                {/* ------------------------------------------------------------------
                 * DERECHA · Terminal de Cobro POS (40%)
                 * ------------------------------------------------------------------ */}
                <div className="w-full md:w-[40%] bg-sauna-surface flex flex-col min-h-0 z-20 border-t md:border-t-0 md:border-l border-sauna-border">
                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {/* Hero Card: Saldo Neto a Cobrar */}
                        <div className="sticky top-0 z-10 bg-sauna-surface border-b border-sauna-border p-5 pb-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sauna-ink">
                                    <Wallet className="w-4 h-4 text-emerald-600" /> Terminal de Cobro
                                </h2>
                                {parseVal(descuento) > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-xs font-black text-rose-700 dark:text-rose-300 tabular-nums">
                                        Desc. −S/ {parseVal(descuento).toFixed(2)}
                                    </span>
                                )}
                            </div>

                            {/* Tarjeta Destacada de Total */}
                            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-4 text-white shadow-lg shadow-emerald-700/20">
                                <Coins className="absolute -bottom-4 -right-4 size-24 text-white/10 pointer-events-none" />
                                <span className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-100">
                                    Saldo Neto a Liquidar
                                </span>
                                <p className="mt-0.5 text-3xl font-black tabular-nums tracking-tight">
                                    S/ {totalPagar.toFixed(2)}
                                </p>
                                <div className="mt-2 flex justify-between text-xs text-emerald-100/80 pt-2 border-t border-white/15">
                                    <span>Total sesión: S/ {totalConRecargos.toFixed(2)}</span>
                                    {pagadoPreviamente > 0 && <span>Adelanto: S/ {pagadoPreviamente.toFixed(2)}</span>}
                                </div>
                            </div>
                        </div>

                        {/* Opciones de Pago */}
                        <div className="p-5 space-y-4">
                            {totalPagar > 0 ? (
                                <div className="space-y-3.5">
                                    {/* 1. Efectivo con Billetes Rápidos */}
                                    <div className="rounded-2xl border border-sauna-border p-4 bg-sauna-surface shadow-xs space-y-3 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 transition-all">
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 border border-emerald-500/30">
                                                <Coins className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <label className="block text-xs font-black text-sauna-ink mb-0.5">
                                                    Efectivo Recibido
                                                </label>
                                                <div className="flex items-center gap-1">
                                                    <span className="text-sm font-black text-sauna-ink-muted">S/</span>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={efectivo === '0' ? '' : efectivo}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (/^[0-9.,]*$/.test(val)) setEfectivo(val);
                                                        }}
                                                        className="w-full bg-transparent text-xl font-black text-sauna-ink tabular-nums outline-none"
                                                        placeholder="0.00"
                                                        autoFocus
                                                        onFocus={(e) => e.target.select()}
                                                    />
                                                </div>
                                            </div>
                                            {parseVal(efectivo) > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setEfectivo('0')}
                                                    className="size-7 rounded-lg bg-sauna-control hover:bg-rose-500/15 text-sauna-ink-muted hover:text-rose-600 flex items-center justify-center transition-colors"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>

                                        {/* Botones de billetes comunes */}
                                        <div className="flex gap-1.5 pt-1">
                                            {[10, 20, 50, 100].map((opt) => (
                                                <motion.button
                                                    key={opt}
                                                    type="button"
                                                    whileTap={{ scale: 0.92 }}
                                                    onClick={() => setEfectivo(opt.toString())}
                                                    className="flex-1 h-9 rounded-xl border border-sauna-border bg-sauna-control text-xs font-black text-sauna-ink tabular-nums hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors shadow-2xs"
                                                >
                                                    S/ {opt}
                                                </motion.button>
                                            ))}
                                            <motion.button
                                                type="button"
                                                whileTap={{ scale: 0.92 }}
                                                onClick={() =>
                                                    setEfectivo(
                                                        Math.max(
                                                            0,
                                                            totalPagar - parseVal(yape.toString())
                                                        ).toString()
                                                    )
                                                }
                                                className="px-3 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors shadow-xs"
                                            >
                                                Exacto
                                            </motion.button>
                                        </div>
                                    </div>

                                    {/* 2. Yape Digital */}
                                    <div className="rounded-2xl border border-purple-500/30 bg-purple-500/5 p-4 flex items-center justify-between gap-3 shadow-xs">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="size-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                                <QrCode className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <label className="block text-xs font-black text-purple-900 dark:text-purple-200 mb-0.5">
                                                    Yape / Pago Digital
                                                </label>
                                                <div className="flex items-center gap-1">
                                                    <span className="text-sm font-black text-purple-600 dark:text-purple-400">
                                                        S/
                                                    </span>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={yape === '0' ? '' : yape}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (/^[0-9.,]*$/.test(val)) setYape(val);
                                                        }}
                                                        className="w-28 bg-transparent text-xl font-black text-purple-900 dark:text-purple-200 tabular-nums outline-none"
                                                        placeholder="0.00"
                                                        onFocus={(e) => e.target.select()}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                        <motion.button
                                            type="button"
                                            whileTap={{ scale: 0.92 }}
                                            onClick={() =>
                                                setYape(
                                                    Math.max(
                                                        0,
                                                        totalPagar - parseVal(efectivo.toString())
                                                    ).toString()
                                                )
                                            }
                                            className="h-9 px-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black transition-colors shadow-xs"
                                        >
                                            Exacto
                                        </motion.button>
                                    </div>

                                    {/* 3. Descuentos y Recargos */}
                                    <div className="grid grid-cols-2 gap-3 pt-1">
                                        <div>
                                            <label className="block text-[11px] font-bold text-sauna-ink-secondary mb-1">
                                                Descuento
                                            </label>
                                            <div className="h-10 flex items-center px-3 rounded-xl border border-sauna-border bg-sauna-control">
                                                <span className="text-xs text-sauna-ink-muted mr-1.5 font-bold">
                                                    S/
                                                </span>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={descuento !== '0' ? descuento : ''}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (/^[0-9.,]*$/.test(val)) setDescuento(val);
                                                    }}
                                                    className="w-full bg-transparent text-xs font-black text-sauna-ink tabular-nums outline-none"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-bold text-sauna-ink-secondary mb-1">
                                                Recargo Extra
                                            </label>
                                            <div className="h-10 flex items-center px-3 rounded-xl border border-sauna-border bg-sauna-control">
                                                <span className="text-xs text-sauna-ink-muted mr-1.5 font-bold">
                                                    S/
                                                </span>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={penalidad !== '0' ? penalidad : ''}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (/^[0-9.,]*$/.test(val)) setPenalidad(val);
                                                    }}
                                                    className="w-full bg-transparent text-xs font-black text-rose-600 tabular-nums outline-none"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="flex flex-col items-center justify-center py-10 text-center space-y-3"
                                >
                                    <div className="size-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                                        <CheckCircle2 className="size-8" />
                                    </div>
                                    <h3 className="text-base font-black text-sauna-ink">Cuenta Totalmente Cubierta</h3>
                                    <p className="text-xs text-sauna-ink-secondary max-w-xs">
                                        {hasPendingItems
                                            ? 'Recibe las llaves o prendas en el panel izquierdo para dar salida.'
                                            : 'No hay saldo pendiente. Puedes finalizar y generar el comprobante.'}
                                    </p>
                                </motion.div>
                            )}
                        </div>
                    </div>

                    {/* Footer: Balance de Vuelto / Falta y Botón Final */}
                    <div className="p-5 bg-sauna-surface border-t border-sauna-border space-y-3.5">
                        {/* Estado de Vuelto / Falta */}
                        <div className="flex items-center justify-between p-3 rounded-xl border bg-sauna-control">
                            {faltante > 0 ? (
                                <>
                                    <span className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                        <AlertTriangle className="w-4 h-4" /> Falta por Pagar
                                    </span>
                                    <span className="text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
                                        S/ {faltante.toFixed(2)}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <span className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                        <CheckCircle className="w-4 h-4 text-emerald-600" /> Vuelto para el Cliente
                                    </span>
                                    <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        S/ {vuelto.toFixed(2)}
                                    </span>
                                </>
                            )}
                        </div>

                        {/* Switch de Boleta Electrónica */}
                        {facturacion?.habilitada && (
                            <div
                                className={`rounded-xl border p-3 transition-colors ${
                                    emitirBoleta ? 'border-sauna-border bg-sauna-control/40' : 'border-amber-500/40 bg-amber-500/10'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Receipt
                                            className={`w-4 h-4 shrink-0 ${
                                                emitirBoleta ? 'text-emerald-600' : 'text-sauna-ink-muted'
                                            }`}
                                        />
                                        <div className="min-w-0">
                                            <p className="text-xs font-black text-sauna-ink leading-tight">
                                                Boleta Electrónica
                                            </p>
                                            <p className="text-[11px] text-sauna-ink-secondary leading-tight">
                                                {emitirBoleta ? `Serie activa: ${facturacion.serie}` : 'No se emitirá comprobante'}
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={emitirBoleta}
                                        aria-label="Emitir boleta electrónica"
                                        onClick={() => setEmitirBoleta((v) => !v)}
                                        className="flex items-center gap-2 shrink-0 outline-none"
                                    >
                                        <span
                                            className={`text-xs font-black tabular-nums ${
                                                emitirBoleta ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                                            }`}
                                        >
                                            {emitirBoleta ? 'SÍ' : 'NO'}
                                        </span>
                                        <span
                                            className={`relative block w-11 h-6 rounded-full transition-colors ${
                                                emitirBoleta ? 'bg-emerald-600' : 'bg-sauna-border-strong'
                                            }`}
                                        >
                                            <span
                                                className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                                                    emitirBoleta ? 'translate-x-5' : 'translate-x-0'
                                                }`}
                                            ></span>
                                        </span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Botón Principal de Liquidación */}
                        <motion.button
                            type="button"
                            whileHover={{ scale: checkoutMutation.isPending || bloqueadoPorPendientes ? 1 : 1.01 }}
                            whileTap={{ scale: checkoutMutation.isPending || bloqueadoPorPendientes ? 1 : 0.98 }}
                            onClick={handleCheckout}
                            disabled={checkoutMutation.isPending || bloqueadoPorPendientes}
                            className={`w-full h-12 rounded-xl flex items-center justify-center gap-2 text-sm font-black transition-all shadow-md ${
                                faltante > 0.01
                                    ? 'bg-sauna-control text-sauna-ink-muted cursor-not-allowed border border-sauna-border'
                                    : bloqueadoPorPendientes
                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 cursor-not-allowed'
                                    : 'bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white shadow-emerald-700/25'
                            }`}
                        >
                            {checkoutMutation.isPending ? (
                                <>
                                    <span className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Procesando pago...</span>
                                </>
                            ) : bloqueadoPorPendientes ? (
                                <>
                                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                                    <span>{textoBloqueo}</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle className="w-4 h-4" />
                                    <span>Finalizar y Emitir Boleta</span>
                                </>
                            )}
                        </motion.button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
}
