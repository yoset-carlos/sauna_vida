// frontend/src/components/reportes/AjusteAdminModal.tsx
import { useState, useEffect, useMemo } from 'react';
import { Modal, BusquedaDiferida, Button, Badge } from '../ui';
import api from '../../api/axios.config';
import { BoletaModal } from '../boletas/BoletaModal';
import toast from 'react-hot-toast';
import {
    Trash2,
    CreditCard,
    DollarSign,
    LayoutList,
    Plus,
    Minus,
    Search,
    Users,
    Baby,
    User,
    Star,
    Coffee,
    Apple,
    Printer,
    ArrowLeft,
    CheckCircle2,
    AlertTriangle,
    QrCode,
    Receipt,
    Wallet,
    Percent,
    X,
    Sparkles,
    ShieldAlert,
    Package,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency } from '../../utils/exportUtils';
import { motion, AnimatePresence } from 'framer-motion';

interface AjusteAdminModalProps {
    isOpen: boolean;
    onClose: () => void;
    boleta: any;
}

export default function AjusteAdminModal({ isOpen, onClose, boleta }: AjusteAdminModalProps) {
    const queryClient = useQueryClient();
    const [loading, setLoading] = useState(false);
    const [accion, setAccion] = useState<'METODO' | 'MONTO' | 'DETALLE' | 'CANCELAR' | null>(null);
    const [imprimir, setImprimir] = useState(true);

    const [ticketId, setTicketId] = useState<number | null>(null);
    const [nuevoMetodo, setNuevoMetodo] = useState('EFECTIVO');
    const [motivoAnulacion, setMotivoAnulacion] = useState('');
    const [nuevoMonto, setNuevoMonto] = useState('');
    const [counts, setCounts] = useState<any>({});
    const [consumosEdit, setConsumosEdit] = useState<any[]>([]);
    const [busqueda, setBusqueda] = useState('');
    const [showSelector, setShowSelector] = useState(false);

    const { data: itemsData } = useQuery({
        queryKey: ['ajuste-items', boleta?.id],
        queryFn: async () => {
            const res = await api.get(`/boletas/items?id=${boleta.id}`);
            return res.data.data;
        },
        enabled: accion === 'DETALLE' && !!boleta?.id,
    });

    const { data: productos } = useQuery({
        queryKey: ['productos'],
        queryFn: async () => {
            const res = await api.get('/productos');
            return res.data.data;
        },
    });

    const { data: tarifas } = useQuery({
        queryKey: ['tarifas'],
        queryFn: async () => {
            const res = await api.get('/tarifas');
            return res.data.data;
        },
    });

    const productosFiltrados = useMemo(() => {
        const termino = busqueda.toLowerCase().trim();
        return productos?.filter((p: any) =>
            (p.nombre || '').toLowerCase().includes(termino) && p.ubicacion !== 'COCINA'
        );
    }, [productos, busqueda]);

    const tarifaToKey = (categoria: string): string => {
        const cat = categoria.toUpperCase().trim();
        if (cat.includes('ADULTO') && !cat.includes('MAYOR')) return 'cantidad_adultos';
        if (cat.includes('NI') && !cat.includes('NIVEL')) return 'cantidad_ninos';
        if (cat.includes('ADOLESC')) return 'cantidad_adolescentes';
        if (cat.includes('MAYOR')) return 'cantidad_adultos_mayores';
        if (cat.includes('ACADEMIA')) return 'cantidad_academia';
        return 'cantidad_' + categoria.toLowerCase().trim().replace(/[^a-z0-9_]+/g, '_');
    };

    useEffect(() => {
        if (itemsData && accion === 'DETALLE') {
            setCounts(itemsData.counts || {});
            setConsumosEdit(itemsData.consumos || []);
        }
        if (accion === 'MONTO' && boleta?.total) {
            setNuevoMonto(boleta.total.toString());
        }
    }, [itemsData, accion, boleta]);

    const handleAjuste = async () => {
        setLoading(true);
        try {
            if (accion === 'CANCELAR') {
                if (!motivoAnulacion.trim()) {
                    toast.error('Debes indicar un motivo para anular');
                    return;
                }
                await api.post('/boletas/anular', { id: boleta.id, motivo: motivoAnulacion.trim() });
                toast.success('Venta anulada correctamente');
            } else if (accion === 'METODO') {
                await api.post('/boletas/cambiar-metodo', { id: boleta.id, metodo: nuevoMetodo });
                toast.success('Método de pago actualizado');
            } else if (accion === 'MONTO') {
                if (!nuevoMonto || isNaN(Number(nuevoMonto)) || Number(nuevoMonto) < 0) {
                    toast.error('Ingrese un monto válido');
                    return;
                }
                await api.post('/boletas/cambiar-monto', { id: boleta.id, monto: Number(nuevoMonto) });
                toast.success('Monto actualizado correctamente');
            } else if (accion === 'DETALLE') {
                await api.post('/boletas/items/update', {
                    ingreso_id: boleta.id,
                    counts,
                    consumos: consumosEdit,
                });
                toast.success('Detalle de venta actualizado correctamente');
            }

            queryClient.invalidateQueries({ queryKey: ['boletas'] });
            queryClient.invalidateQueries({ queryKey: ['historial-ventas'] });
            queryClient.invalidateQueries({ queryKey: ['boleta', boleta.boleta_id] });
            queryClient.invalidateQueries({ queryKey: ['ajuste-items', boleta.id] });
            queryClient.invalidateQueries({ queryKey: ['inicio-ventas'] });
            queryClient.invalidateQueries({ queryKey: ['inicio-graficos'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });

            if (imprimir) {
                setTimeout(() => setTicketId(boleta.boleta_id), 500);
                return;
            }

            onClose();
        } catch (error: any) {
            const errData = error.response?.data?.error;
            const errMsg = errData?.message || errData || 'Error al procesar el ajuste';
            toast.error(typeof errMsg === 'string' ? errMsg : 'Error al procesar el ajuste');
        } finally {
            setLoading(false);
        }
    };

    if (ticketId !== null) {
        return (
            <BoletaModal
                boletaId={ticketId}
                onClose={() => {
                    setTicketId(null);
                    onClose();
                }}
            />
        );
    }

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Ajuste Directo de Venta`}
            size={accion === 'DETALLE' ? '2xl' : 'lg'}
        >
            <div className="space-y-5">
                {/* Cabecera del comprobante en ajuste */}
                <div className="flex flex-col gap-3 rounded-2xl border border-sauna-border bg-sauna-control/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                            <Receipt className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-sauna-ink">
                                    {boleta?.comprobante || 'Comprobante S/N'}
                                </span>
                                <Badge variant="warning" className="text-[11px] font-bold">
                                    Modo Administrador
                                </Badge>
                            </div>
                            <p className="text-xs text-sauna-ink-secondary">
                                Ajuste y corrección directa con registro de auditoría.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                        <span className="text-xs font-bold uppercase text-sauna-ink-muted">Total Registrado:</span>
                        <span className="font-mono text-base font-black text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(boleta?.total || 0)}
                        </span>
                    </div>
                </div>

                <AnimatePresence mode="wait">
                    {/* VISTA 1: SELECTOR DE ACCIÓN */}
                    {!accion ? (
                        <motion.div
                            key="selector-accion"
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-4"
                        >
                            <p className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">
                                Seleccione la operación que desea realizar
                            </p>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {/* Opción 1: Método de Pago */}
                                <motion.button
                                    whileHover={{ y: -2, scale: 1.01 }}
                                    whileTap={{ scale: 0.99 }}
                                    onClick={() => setAccion('METODO')}
                                    className="group flex flex-col justify-between rounded-2xl border border-sauna-border bg-sauna-surface p-5 text-left shadow-sm transition-all hover:border-purple-500/40 hover:bg-purple-500/5 hover:shadow-md"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-600 transition-colors group-hover:bg-purple-500 group-hover:text-white dark:bg-purple-500/20 dark:text-purple-400">
                                            <CreditCard className="h-6 w-6" />
                                        </div>
                                        <span className="text-xs font-bold text-sauna-ink-muted transition-colors group-hover:text-purple-600">
                                            Cambiar canal
                                        </span>
                                    </div>
                                    <div className="mt-4">
                                        <h3 className="text-base font-bold text-sauna-ink">Método de Pago</h3>
                                        <p className="mt-1 text-xs text-sauna-ink-secondary">
                                            Modificar canal de cobro (Efectivo, Yape, Plin, Transferencia o Tarjeta).
                                        </p>
                                    </div>
                                </motion.button>

                                {/* Opción 2: Monto Total */}
                                <motion.button
                                    whileHover={{ y: -2, scale: 1.01 }}
                                    whileTap={{ scale: 0.99 }}
                                    onClick={() => setAccion('MONTO')}
                                    className="group flex flex-col justify-between rounded-2xl border border-sauna-border bg-sauna-surface p-5 text-left shadow-sm transition-all hover:border-sky-500/40 hover:bg-sky-500/5 hover:shadow-md"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 transition-colors group-hover:bg-sky-500 group-hover:text-white dark:bg-sky-500/20 dark:text-sky-400">
                                            <DollarSign className="h-6 w-6" />
                                        </div>
                                        <span className="text-xs font-bold text-sauna-ink-muted transition-colors group-hover:text-sky-600">
                                            Recálculo
                                        </span>
                                    </div>
                                    <div className="mt-4">
                                        <h3 className="text-base font-bold text-sauna-ink">Monto Total</h3>
                                        <p className="mt-1 text-xs text-sauna-ink-secondary">
                                            Ajustar el importe final de la boleta con cálculo automático de diferencia.
                                        </p>
                                    </div>
                                </motion.button>

                                {/* Opción 3: Detalle de Venta */}
                                <motion.button
                                    whileHover={{ y: -2, scale: 1.01 }}
                                    whileTap={{ scale: 0.99 }}
                                    onClick={() => setAccion('DETALLE')}
                                    className="group flex flex-col justify-between rounded-2xl border border-sauna-border bg-sauna-surface p-5 text-left shadow-sm transition-all hover:border-emerald-500/40 hover:bg-emerald-500/5 hover:shadow-md"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 transition-colors group-hover:bg-emerald-500 group-hover:text-white dark:bg-emerald-500/20 dark:text-emerald-400">
                                            <LayoutList className="h-6 w-6" />
                                        </div>
                                        <span className="text-xs font-bold text-sauna-ink-muted transition-colors group-hover:text-emerald-600">
                                            Ítems & Pax
                                        </span>
                                    </div>
                                    <div className="mt-4">
                                        <h3 className="text-base font-bold text-sauna-ink">Detalle de Venta</h3>
                                        <p className="mt-1 text-xs text-sauna-ink-secondary">
                                            Modificar cantidad de visitantes, agregar o remover consumos y servicios.
                                        </p>
                                    </div>
                                </motion.button>

                                {/* Opción 4: Anular Venta */}
                                <motion.button
                                    whileHover={{ y: -2, scale: 1.01 }}
                                    whileTap={{ scale: 0.99 }}
                                    onClick={() => setAccion('CANCELAR')}
                                    className="group flex flex-col justify-between rounded-2xl border border-sauna-border bg-sauna-surface p-5 text-left shadow-sm transition-all hover:border-rose-500/40 hover:bg-rose-500/5 hover:shadow-md"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 transition-colors group-hover:bg-rose-500 group-hover:text-white dark:bg-rose-500/20 dark:text-rose-400">
                                            <Trash2 className="h-6 w-6" />
                                        </div>
                                        <span className="text-xs font-bold text-sauna-ink-muted transition-colors group-hover:text-rose-600">
                                            Acción crítica
                                        </span>
                                    </div>
                                    <div className="mt-4">
                                        <h3 className="text-base font-bold text-rose-600 dark:text-rose-400">Anular Registro</h3>
                                        <p className="mt-1 text-xs text-sauna-ink-secondary">
                                            Anular la venta y retornar automáticamente los productos al inventario.
                                        </p>
                                    </div>
                                </motion.button>
                            </div>

                            <div className="flex justify-end pt-2">
                                <Button variant="secondary" onClick={onClose}>
                                    Cerrar
                                </Button>
                            </div>
                        </motion.div>
                    ) : (
                        /* VISTA 2: ACCIÓN ESPECÍFICA */
                        <motion.div
                            key={`accion-${accion}`}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-5"
                        >
                            {/* Barra de título de la acción con botón Volver */}
                            <div className="flex items-center justify-between border-b border-sauna-border pb-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAccion(null);
                                        setCounts({});
                                        setConsumosEdit([]);
                                    }}
                                    className="flex items-center gap-1.5 text-xs font-bold text-sauna-ink-secondary transition-colors hover:text-sauna-ink"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    <span>Volver a opciones</span>
                                </button>

                                <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">
                                    {accion === 'METODO'
                                        ? 'Ajuste de Método de Pago'
                                        : accion === 'MONTO'
                                        ? 'Ajuste de Monto Total'
                                        : accion === 'DETALLE'
                                        ? 'Ajuste de Detalle y Consumos'
                                        : 'Anulación de Venta'}
                                </span>
                            </div>

                            {/* SUB-ACCIÓN 1: MÉTODO DE PAGO */}
                            {accion === 'METODO' && (
                                <div className="space-y-5 py-2">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                            Seleccione el nuevo medio de pago
                                        </label>
                                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                            {[
                                                { id: 'EFECTIVO', label: 'Efectivo', icon: Wallet, color: 'text-emerald-600' },
                                                { id: 'YAPE', label: 'Yape / Plin', icon: QrCode, color: 'text-purple-600' },
                                                { id: 'TRANSFERENCIA', label: 'Transferencia', icon: CreditCard, color: 'text-sky-600' },
                                                { id: 'TARJETA', label: 'Tarjeta', icon: CreditCard, color: 'text-amber-600' },
                                            ].map((m) => {
                                                const isSelected = nuevoMetodo === m.id;
                                                return (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        onClick={() => setNuevoMetodo(m.id)}
                                                        className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-center transition-all ${
                                                            isSelected
                                                                ? 'border-emerald-500 bg-emerald-500/10 shadow-sm ring-2 ring-emerald-500/30'
                                                                : 'border-sauna-border bg-sauna-surface hover:border-sauna-border-strong hover:bg-sauna-control'
                                                        }`}
                                                    >
                                                        <m.icon className={`h-6 w-6 ${m.color}`} />
                                                        <span className="text-xs font-bold text-sauna-ink">{m.label}</span>
                                                        {isSelected && (
                                                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                                                                <CheckCircle2 className="h-3 w-3 stroke-[3]" />
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div className="flex flex-col-reverse gap-2.5 border-t border-sauna-border pt-4 sm:flex-row sm:justify-end">
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            onClick={() => setAccion(null)}
                                            disabled={loading}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="primary"
                                            onClick={handleAjuste}
                                            isLoading={loading}
                                            className="sm:min-w-44"
                                        >
                                            Confirmar Cambio
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* SUB-ACCIÓN 2: MONTO TOTAL */}
                            {accion === 'MONTO' && (
                                <div className="space-y-5 py-2">
                                    <div className="space-y-4">
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                                Nuevo Monto Total (Soles)
                                            </label>
                                            <div className="relative">
                                                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-black text-sauna-ink-muted">
                                                    S/
                                                </span>
                                                <input
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={nuevoMonto}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (/^[0-9.,]*$/.test(val)) setNuevoMonto(val);
                                                    }}
                                                    placeholder="0.00"
                                                    className="h-12 w-full rounded-xl border border-sauna-border bg-sauna-surface pl-11 pr-4 text-xl font-black text-sauna-ink outline-none transition-all focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                    autoFocus
                                                />
                                            </div>
                                        </div>

                                        {/* Comparación y diferencia en vivo */}
                                        {(() => {
                                            const current = parseFloat(nuevoMonto.replace(',', '.'));
                                            const original = parseFloat(boleta?.total || 0);

                                            if (!isNaN(current) && !isNaN(original)) {
                                                const diff = original - current;
                                                const isDiscount = diff > 0;

                                                if (Math.abs(diff) > 0.01) {
                                                    return (
                                                        <div
                                                            className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-bold ${
                                                                isDiscount
                                                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                                            }`}
                                                        >
                                                            <span>{isDiscount ? 'Diferencia (Descuento Aplicado):' : 'Diferencia (Aumento Aplicado):'}</span>
                                                            <span className="font-mono text-sm font-black">
                                                                {isDiscount ? '-' : '+'}S/ {Math.abs(diff).toFixed(2)}
                                                            </span>
                                                        </div>
                                                    );
                                                }
                                            }
                                            return null;
                                        })()}

                                        {/* Observación obligatoria */}
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                                Motivo u Observación
                                            </label>
                                            <input
                                                type="text"
                                                value={motivoAnulacion}
                                                onChange={(e) => setMotivoAnulacion(e.target.value)}
                                                placeholder="Ej. Descuento autorizado por administración, error de digitación..."
                                                className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-control px-3.5 text-sm font-medium text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:bg-sauna-surface focus:ring-2 focus:ring-emerald-500/20"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-col-reverse gap-2.5 border-t border-sauna-border pt-4 sm:flex-row sm:justify-end">
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            onClick={() => setAccion(null)}
                                            disabled={loading}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="primary"
                                            onClick={handleAjuste}
                                            isLoading={loading}
                                            disabled={loading || !nuevoMonto}
                                            className="sm:min-w-44"
                                        >
                                            Confirmar Monto
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* SUB-ACCIÓN 3: DETALLE DE VENTA */}
                            {accion === 'DETALLE' && (
                                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                                    {/* Panel Izquierdo: Resumen actual y cálculo en vivo */}
                                    <div className="space-y-4 rounded-2xl border border-sauna-border bg-sauna-control/60 p-4 lg:col-span-5">
                                        <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">
                                            Composición del Comprobante
                                        </span>

                                        {/* Visitantes */}
                                        <div className="space-y-2 rounded-xl border border-sauna-border bg-sauna-surface p-3.5 shadow-sm">
                                            <span className="text-xs font-bold text-sauna-ink">Visitantes / Tarifas</span>
                                            <div className="space-y-1.5 text-xs">
                                                {['cantidad_adultos', 'cantidad_ninos', 'cantidad_adolescentes', 'cantidad_academia'].map((key) => {
                                                    const val = counts[key] || 0;
                                                    const label = {
                                                        cantidad_ninos: 'Niños',
                                                        cantidad_adolescentes: 'Adolescentes',
                                                        cantidad_adultos: 'Adultos',
                                                        cantidad_academia: 'Academia',
                                                    }[key];

                                                    if (val === 0) return null;

                                                    return (
                                                        <div key={key} className="flex items-center justify-between font-medium text-sauna-ink-secondary">
                                                            <span>{label}</span>
                                                            <span className="font-mono font-bold text-sauna-ink">{val} Pax</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Consumos */}
                                        <div className="space-y-2 rounded-xl border border-sauna-border bg-sauna-surface p-3.5 shadow-sm">
                                            <span className="text-xs font-bold text-sauna-ink">Consumos & Servicios ({consumosEdit.length})</span>
                                            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                                                {consumosEdit.length === 0 ? (
                                                    <p className="text-xs text-sauna-ink-muted italic">Sin consumos cargados</p>
                                                ) : (
                                                    consumosEdit.map((c, idx) => (
                                                        <div key={idx} className="flex items-center justify-between text-xs">
                                                            <div className="min-w-0 flex-1 pr-2">
                                                                <p className="truncate font-semibold text-sauna-ink">{c.nombre}</p>
                                                                <p className="text-[11px] text-sauna-ink-muted">
                                                                    {c.cantidad} x S/ {Number(c.precio_unitario || 0).toFixed(2)}
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setConsumosEdit((prev) =>
                                                                            prev.map((it, i) =>
                                                                                i === idx ? { ...it, cantidad: Math.max(1, it.cantidad - 1) } : it
                                                                            )
                                                                        )
                                                                    }
                                                                    className="flex h-6 w-6 items-center justify-center rounded-lg bg-sauna-control text-sauna-ink-secondary hover:bg-sauna-border"
                                                                >
                                                                    <Minus className="h-3 w-3" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setConsumosEdit((prev) =>
                                                                            prev.map((it, i) =>
                                                                                i === idx ? { ...it, cantidad: it.cantidad + 1 } : it
                                                                            )
                                                                        )
                                                                    }
                                                                    className="flex h-6 w-6 items-center justify-center rounded-lg bg-sauna-control text-sauna-ink-secondary hover:bg-sauna-border"
                                                                >
                                                                    <Plus className="h-3 w-3" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setConsumosEdit((prev) => prev.filter((_, i) => i !== idx))}
                                                                    className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500 hover:text-white"
                                                                >
                                                                    <Trash2 className="h-3 w-3" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </div>

                                        {/* Total estimado nuevo */}
                                        <div className="rounded-xl bg-slate-900 p-4 text-white shadow-md">
                                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Total Recalculado</span>
                                            <p className="mt-1 font-mono text-2xl font-black">
                                                {(() => {
                                                    let total = 0;
                                                    const tarMap: any = {};
                                                    tarifas?.forEach((t: any) => {
                                                        if (!t.categoria) return;
                                                        let cat = t.categoria.toUpperCase();
                                                        if (cat.startsWith('NI') && !cat.startsWith('NIVEL')) cat = 'NINO';
                                                        tarMap[cat] = Number(t.precio) || 0;
                                                    });

                                                    if (counts) {
                                                        total += (Number(counts.cantidad_ninos) || 0) * (tarMap['NINO'] || 0);
                                                        total += (Number(counts.cantidad_adolescentes) || 0) * (tarMap['ADOLESCENTE'] || 0);
                                                        total += (Number(counts.cantidad_adultos) || 0) * (tarMap['ADULTO'] || 0);
                                                        total += (Number(counts.cantidad_academia) || 0) * (tarMap['ACADEMIA'] || 0);
                                                    }

                                                    consumosEdit?.forEach((c) => {
                                                        total += (Number(c.cantidad) || 0) * (Number(c.precio_unitario) || 0);
                                                    });

                                                    if (boleta?.pagado_inicio && boleta.monto_pagado_inicio) {
                                                        total -= Number(boleta.monto_pagado_inicio) || 0;
                                                    }

                                                    return formatCurrency(Math.max(total, 0));
                                                })()}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Panel Derecho: Controles interactivos y catálogo */}
                                    <div className="space-y-4 lg:col-span-7">
                                        <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">
                                            Ajuste de Asistentes
                                        </span>

                                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                            {(tarifas || []).map((t: any) => {
                                                const key = (t.clave_legacy || tarifaToKey(t.categoria));
                                                const val = counts[key] || 0;
                                                const configs: Record<string, any> = {
                                                    cantidad_ninos: { label: 'Niños', icon: Baby, color: 'text-sky-600' },
                                                    cantidad_adolescentes: { label: 'Adolescentes', icon: User, color: 'text-emerald-600' },
                                                    cantidad_adultos: { label: 'Adultos', icon: Users, color: 'text-emerald-600' },
                                                    cantidad_academia: { label: 'Academia', icon: Star, color: 'text-amber-600' },
                                                    cantidad_adultos_mayores: { label: 'Adulto Mayor', icon: Users, color: 'text-sauna-ink-secondary' },
                                                };
                                                const config = configs[key] || { label: t.categoria, icon: User, color: 'text-sauna-ink-secondary' };

                                                return (
                                                    <div
                                                        key={key}
                                                        className="flex flex-col justify-between rounded-xl border border-sauna-border bg-sauna-surface p-3 shadow-sm"
                                                    >
                                                        <div className="flex items-center gap-1.5 text-xs font-bold text-sauna-ink">
                                                            <config.icon className={`h-3.5 w-3.5 ${config.color}`} />
                                                            <span>{config.label}</span>
                                                        </div>
                                                        <div className="mt-2 flex items-center justify-between">
                                                            <span className="font-mono text-lg font-black text-sauna-ink">{val}</span>
                                                            <div className="flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setCounts((prev: any) => ({ ...prev, [key]: Math.max(0, val - 1) }))}
                                                                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-sauna-control text-sauna-ink hover:bg-sauna-border"
                                                                >
                                                                    <Minus className="h-3 w-3" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setCounts((prev: any) => ({ ...prev, [key]: val + 1 }))}
                                                                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                                                                >
                                                                    <Plus className="h-3 w-3" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* Botón para abrir catálogo */}
                                        <motion.button
                                            whileHover={{ scale: 1.01 }}
                                            whileTap={{ scale: 0.99 }}
                                            type="button"
                                            onClick={() => setShowSelector(true)}
                                            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-500/40 bg-emerald-500/5 p-4 text-xs font-bold text-emerald-700 transition-all hover:bg-emerald-500/10 dark:text-emerald-300 sm:text-sm"
                                        >
                                            <Package className="h-4 w-4" />
                                            <span>Explorar y Agregar Productos / Servicios del Catálogo</span>
                                        </motion.button>

                                        {/* Opciones de impresión */}
                                        <div className="flex items-center justify-between rounded-xl border border-sauna-border bg-sauna-control/50 p-3 text-xs">
                                            <div className="flex items-center gap-2">
                                                <Printer className="h-4 w-4 text-sauna-ink-secondary" />
                                                <span className="font-semibold text-sauna-ink">Reimprimir ticket tras guardar</span>
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={imprimir}
                                                onChange={(e) => setImprimir(e.target.checked)}
                                                className="h-4 w-4 rounded border-sauna-border text-emerald-600 focus:ring-emerald-500"
                                            />
                                        </div>

                                        {/* Acciones finales */}
                                        <div className="flex flex-col-reverse gap-2.5 border-t border-sauna-border pt-4 sm:flex-row sm:justify-end">
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                onClick={() => setAccion(null)}
                                                disabled={loading}
                                            >
                                                Cancelar
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="primary"
                                                onClick={handleAjuste}
                                                isLoading={loading}
                                                className="sm:min-w-44"
                                            >
                                                Confirmar Cambios
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* SUB-ACCIÓN 4: ANULAR VENTA */}
                            {accion === 'CANCELAR' && (
                                <div className="space-y-5 py-2">
                                    <div className="flex gap-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20">
                                            <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                                        </div>
                                        <div className="space-y-1 text-xs sm:text-sm">
                                            <p className="font-bold">¿Está seguro de anular esta venta?</p>
                                            <p className="leading-relaxed">
                                                Esta operación marcará la boleta como anulada en el sistema, descontará los ingresos de caja y devolverá los productos al stock del inventario.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                            Motivo obligatorio de anulación
                                        </label>
                                        <textarea
                                            value={motivoAnulacion}
                                            onChange={(e) => setMotivoAnulacion(e.target.value)}
                                            placeholder="Detalla obligatoriamente la razón de anulación..."
                                            className="min-h-24 w-full rounded-xl border border-sauna-border bg-sauna-surface p-3.5 text-sm font-medium text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                                            required
                                            autoFocus
                                        />
                                    </div>

                                    <div className="flex flex-col-reverse gap-2.5 border-t border-sauna-border pt-4 sm:flex-row sm:justify-end">
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            onClick={() => setAccion(null)}
                                            disabled={loading}
                                        >
                                            Regresar
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="danger"
                                            onClick={handleAjuste}
                                            isLoading={loading}
                                            disabled={loading || !motivoAnulacion.trim()}
                                            className="sm:min-w-44"
                                        >
                                            Confirmar Anulación
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* MODAL SECUNDARIO: CATÁLOGO DE PRODUCTOS */}
            {showSelector && (
                <Modal
                    isOpen={showSelector}
                    onClose={() => setShowSelector(false)}
                    title="Catálogo de Productos para Ajuste"
                    size="xl"
                >
                    <div className="flex h-[70vh] flex-col space-y-4">
                        {/* Buscador */}
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-sauna-ink-muted" />
                            <BusquedaDiferida onBuscar={setBusqueda}>
                                {(texto, setTexto) => (
                                    <input
                                        type="text"
                                        value={texto}
                                        onChange={(e) => setTexto(e.target.value)}
                                        placeholder="Buscar producto por nombre o código..."
                                        className="h-10 w-full rounded-xl border border-sauna-border bg-sauna-control pl-10 pr-4 text-xs font-semibold text-sauna-ink shadow-inner outline-none focus:border-emerald-500 focus:bg-sauna-surface focus:ring-1 focus:ring-emerald-500 sm:text-sm"
                                        autoFocus
                                    />
                                )}
                            </BusquedaDiferida>
                        </div>

                        {/* Grid de productos */}
                        <div className="flex-1 overflow-y-auto pr-1">
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                                {productosFiltrados?.map((p: any) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                            const existing = consumosEdit.find((c) => c.producto_id === p.id);
                                            if (existing) {
                                                setConsumosEdit((prev) =>
                                                    prev.map((c) =>
                                                        c.producto_id === p.id ? { ...c, cantidad: c.cantidad + 1 } : c
                                                    )
                                                );
                                            } else {
                                                setConsumosEdit((prev) => [
                                                    ...prev,
                                                    {
                                                        producto_id: p.id,
                                                        nombre: p.nombre,
                                                        cantidad: 1,
                                                        precio_unitario: p.precio_venta || p.precio_alquiler || 0,
                                                        tipo: p.tipo || 'VENTA',
                                                    },
                                                ]);
                                            }
                                            toast.success(`${p.nombre} agregado al ajuste`);
                                        }}
                                        className="group flex flex-col justify-between rounded-xl border border-sauna-border bg-sauna-surface p-3 text-left shadow-sm transition-all hover:border-emerald-500/50 hover:bg-emerald-500/5 hover:shadow-md"
                                    >
                                        <div>
                                            <p className="line-clamp-2 text-xs font-bold text-sauna-ink">
                                                {p.nombre}
                                            </p>
                                            <span className="text-[10px] font-semibold uppercase text-sauna-ink-muted">
                                                {p.tipo || 'VENTA'}
                                            </span>
                                        </div>
                                        <div className="mt-2 flex items-center justify-between border-t border-sauna-border/50 pt-2">
                                            <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">
                                                S/ {(Number(p.precio_venta) || Number(p.precio_alquiler) || 0).toFixed(2)}
                                            </span>
                                            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-sauna-control text-sauna-ink transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                                                <Plus className="h-3 w-3" />
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Pie del catálogo */}
                        <div className="flex items-center justify-between border-t border-sauna-border pt-3">
                            <span className="text-xs font-semibold text-sauna-ink-secondary">
                                {consumosEdit.length} productos / servicios en el ajuste
                            </span>
                            <Button variant="primary" onClick={() => setShowSelector(false)}>
                                Listo, volver al resumen
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}
        </Modal>
    );
}
