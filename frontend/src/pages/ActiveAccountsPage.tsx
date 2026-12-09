// frontend/src/pages/ActiveAccountsPage.tsx
import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
    Plus,
    CreditCard,
    Key,
    Users,
    FileText,
    CheckCircle,
    Trash2,
    Clock,
    ChevronRight,
    Search,
    AlertTriangle,
    Coins,
    Timer,
    Sparkles,
    User,
    Check,
    Receipt,
    Edit2,
} from 'lucide-react';
import { Button, Input, Spinner } from '../components/ui';
import { ConsumoModal } from '../components/cuentas/ConsumoModal';
import { CheckoutModal } from '../components/cuentas/CheckoutModal';
import api from '../api/axios.config';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { ServicioTimer } from '../components/timers/ServicioTimer';
import { useTimers } from '../context/TimerContext';
import { ExtenderTiempoModal } from '../components/timers/ExtenderTiempoModal';
import { AddPersonasModal } from '../components/ingresos/AddPersonasModal';
import { DetalleIngresoModal } from '../components/ingresos/DetalleIngresoModal';
import { EditarClienteModal } from '../components/ingresos/EditarClienteModal';
import { useAuthStore } from '../store/useAuthStore';
import { useEsAdmin } from '../hooks/useEsAdmin';
import { useConfirmacion } from '../components/ui';

/** Margen con el que el backend da una cuenta por saldada (ver `getActivos`). */
const MARGEN_SALDADO = 0.005;

type Resumen = { total: number; pagado: number; saldo: number; saldado: boolean };

/**
 * Saldo real de una cuenta.
 */
const resumenDe = (item: any): Resumen => {
    const total = parseFloat(item.total || 0) || 0;
    const pagado = parseFloat(item.total_pagado_calculado ?? item.monto_pagado_inicio ?? 0) || 0;
    const saldo = Math.max(0, total - pagado);
    return { total, pagado, saldo, saldado: saldo < MARGEN_SALDADO };
};

/**
 * Semáforo de tiempo de estadía en sauna con colores vivos y alertas:
 * - < 2h: Verde esmeralda (estancia estándar)
 * - 2h a 3h: Ámbar cálido (tiempo prolongándose)
 * - > 3h: Alerta carmesí/rojo (posible sobretiempo)
 */
const getEstadiaSemaforo = (fechaIngreso: string) => {
    const ms = Date.now() - new Date(fechaIngreso).getTime();
    if (!Number.isFinite(ms) || ms < 0) {
        return {
            tiempo: '0m',
            horas: 0,
            badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
            iconoColor: 'text-emerald-600 dark:text-emerald-400',
            textoColor: 'text-emerald-700 dark:text-emerald-300 font-black',
            alerta: false,
            tooltip: 'Tiempo transcurrido: 0m',
        };
    }
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const tiempo = h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;

    if (h >= 3) {
        return {
            tiempo,
            horas: h,
            badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 ring-1 ring-rose-500/20',
            iconoColor: 'text-rose-600 dark:text-rose-400',
            textoColor: 'text-rose-600 dark:text-rose-400 font-black',
            alerta: true,
            tooltip: 'Estadía prolongada (+3 horas en sauna)',
        };
    }
    if (h >= 2) {
        return {
            tiempo,
            horas: h,
            badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
            iconoColor: 'text-amber-600 dark:text-amber-400',
            textoColor: 'text-amber-700 dark:text-amber-300 font-black',
            alerta: false,
            tooltip: 'Estadía mayor a 2 horas',
        };
    }
    return {
        tiempo,
        horas: h,
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
        iconoColor: 'text-emerald-600 dark:text-emerald-400',
        textoColor: 'text-emerald-700 dark:text-emerald-300 font-black',
        alerta: false,
        tooltip: 'Tiempo transcurrido (< 2 horas)',
    };
};

/** Ordenar más reciente primero. */
const masRecientePrimero = (a: any, b: any): number => {
    const ta = Date.parse(a.fecha_ingreso);
    const tb = Date.parse(b.fecha_ingreso);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return tb - ta;
    return Number(b.id) - Number(a.id);
};

function AccountTimers({ ingresoId, onExtend }: { ingresoId: number; onExtend: (timer: any) => void }) {
    const { timersPorIngreso } = useTimers();
    const timers = timersPorIngreso.get(Number(ingresoId)) ?? [];
    if (timers.length === 0) return null;

    return (
        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-sauna-border">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sauna-ink-secondary flex items-center gap-1">
                <Timer className="w-3.5 h-3.5 text-sauna-accent" /> Servicios:
            </span>
            {timers.map((timer: any) => (
                <ServicioTimer
                    key={timer.consumo_id}
                    consumoId={timer.consumo_id}
                    showLabel={true}
                    onClick={() => onExtend(timer)}
                />
            ))}
        </div>
    );
}

/**
 * Card de una cuenta abierta rediseñada con colores vivos, animaciones elásticas y jerarquía visual nítida.
 */
function CuentaCard({
    item,
    isCocina,
    esAdmin,
    isAnulando,
    onDetalle,
    onAnular,
    onConsumo,
    onPersonas,
    onCobrar,
    onExtenderTimer,
    onEditarCliente,
    index = 0,
}: {
    item: any;
    isCocina: boolean;
    esAdmin: boolean;
    isAnulando: boolean;
    onDetalle: () => void;
    onAnular: () => void;
    onConsumo: () => void;
    onPersonas: () => void;
    onCobrar: () => void;
    onExtenderTimer: (timer: any) => void;
    onEditarCliente: () => void;
    index?: number;
}) {
    const { total, pagado, saldo, saldado } = resumenDe(item);
    const estadia = getEstadiaSemaforo(item.fecha_ingreso);
    const llave = item.modalidad_llaves==='NUMERACION' ? (item.llaves_asignadas||[]).filter((a: {resuelta_at: string|null})=>!a.resuelta_at).map((a: {codigo:string})=>a.codigo).join(', ') : String(item.llaves_entregadas||0);

    return (
        <motion.article
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.22, delay: Math.min(index * 0.04, 0.3) }}
            whileHover={{ y: -4 }}
            className={`group relative flex flex-col justify-between gap-4 p-5 rounded-3xl border transition-all duration-200 overflow-hidden shadow-xs hover:shadow-xl ${
                estadia.alerta
                    ? 'bg-sauna-surface border-rose-500/40 hover:border-rose-500 shadow-rose-500/5'
                    : saldado
                    ? 'bg-sauna-surface border-emerald-500/40 hover:border-emerald-500/80 shadow-emerald-500/5'
                    : 'bg-sauna-surface border-sauna-border hover:border-sauna-border-strong hover:bg-sauna-surface/90'
            }`}
        >
            {/* Acento superior sutil si la estadía es prolongada o si está saldado */}
            {estadia.alerta ? (
                <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-rose-500 via-rose-400 to-rose-600" />
            ) : saldado ? (
                <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600" />
            ) : null}

            {/* Cabecera: Llave Squircle + Nombre de Cliente + Botones de gestión */}
            <div className="flex items-start gap-3 relative z-10">
                {/* Squircle de Llave */}
                <div className="relative shrink-0">
                    <div
                        className={`size-13 rounded-2xl flex flex-col items-center justify-center border shadow-xs transition-transform duration-200 group-hover:scale-105 p-1 ${
                            llave
                                ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-emerald-500/40 shadow-emerald-700/20'
                                : 'bg-sauna-control text-sauna-ink-muted border-sauna-border'
                        }`}
                        title={llave ? `Llave asignada: ${llave}` : 'Sin llave asignada'}
                    >
                        <span className="text-[10px] font-black uppercase tracking-wider opacity-80 leading-none">
                            {item.modalidad_llaves==='NUMERACION'?'Llaves':'Candados'}
                        </span>
                        <span className="text-xl font-black tracking-tight leading-tight tabular-nums">
                            {item.modalidad_llaves==='NUMERACION' ? <Key className="w-5 h-5"/> : (llave || '—')}
                        </span>
                    </div>

                    {/* Indicador de cuenta activa con pulso */}
                    <div className="absolute -bottom-1 -right-1 size-4 bg-emerald-500 rounded-full border-2 border-white dark:border-neutral-900 flex items-center justify-center shadow-xs">
                        <div className="size-1.5 bg-white rounded-full animate-ping" />
                    </div>
                </div>

                {/* Nombre y metadatos */}
                <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-center gap-1.5">
                        <h4
                            className="text-base font-black text-sauna-ink tracking-tight truncate leading-snug group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors"
                            title={item.cliente_nombre || 'Cliente General'}
                        >
                            {item.cliente_nombre || 'Cliente General'}
                        </h4>

                        {!isCocina && (
                            <motion.button
                                type="button"
                                whileTap={{ scale: 0.88 }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onEditarCliente();
                                }}
                                className="size-6 text-sauna-ink-muted hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 rounded-md transition-colors flex items-center justify-center shrink-0"
                                title="Editar nombre del cliente"
                            >
                                <Edit2 className="w-3.5 h-3.5" />
                            </motion.button>
                        )}
                    </div>

                    {item.modalidad_llaves==='NUMERACION' && <p className="text-xs font-bold text-sauna-ink break-words mt-1">Llaves: {llave || 'sin pendientes'}</p>}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-sauna-ink-secondary">
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 font-mono text-[11px] bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                            {item.codigo}
                        </span>
                        <span className="text-sauna-ink-muted">•</span>
                        <span className="font-semibold tabular-nums text-sauna-ink">
                            {format(new Date(item.fecha_ingreso), 'HH:mm', { locale: es })}
                        </span>
                        <span className="text-sauna-ink-muted">•</span>
                        <span className="text-[11px] font-medium text-sauna-ink-muted">
                            Entrada
                        </span>
                    </div>
                </div>

                {/* Acciones superiores: Detalle, Personas y Anular */}
                <div className="flex items-center gap-1 shrink-0">
                    <motion.button
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        onClick={onDetalle}
                        className="size-8 bg-sauna-control hover:bg-sauna-accent-soft text-sauna-ink-secondary hover:text-sauna-accent rounded-xl border border-sauna-border transition-colors flex items-center justify-center shadow-2xs"
                        title="Ver detalle del ingreso"
                    >
                        <FileText className="w-4 h-4" />
                    </motion.button>

                    {!isCocina && (
                        <motion.button
                            type="button"
                            whileTap={{ scale: 0.88 }}
                            onClick={onPersonas}
                            className="size-8 bg-sauna-control hover:bg-emerald-500/15 text-sauna-ink-secondary hover:text-emerald-600 rounded-xl border border-sauna-border transition-colors flex items-center justify-center shadow-2xs"
                            title={`Gestionar personas (${item.total_personas})`}
                        >
                            <Users className="w-4 h-4" />
                        </motion.button>
                    )}

                    {esAdmin && (
                        <motion.button
                            type="button"
                            whileTap={{ scale: 0.88 }}
                            onClick={onAnular}
                            disabled={isAnulando}
                            className="size-8 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl border border-rose-500/25 transition-colors flex items-center justify-center disabled:opacity-40 shadow-2xs"
                            title="Anular ingreso registrado por error"
                        >
                            {isAnulando ? <Spinner size="sm" /> : <Trash2 className="w-4 h-4" />}
                        </motion.button>
                    )}
                </div>
            </div>

            {/* Panel de Métricas: Tiempo + Balance + Personas */}
            <div className="grid grid-cols-2 gap-2.5 bg-sauna-control/60 p-3.5 rounded-2xl border border-sauna-border/80">
                {/* Tiempo Transcurrido */}
                <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-sauna-ink-secondary flex items-center gap-1">
                        <Clock className="w-3 h-3 text-sauna-ink-muted" /> Tiempo
                    </p>
                    <div className="flex items-center gap-1.5" title={estadia.tooltip}>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border ${estadia.badgeClass}`}>
                            <Clock className={`w-3.5 h-3.5 ${estadia.iconoColor}`} />
                            <span className="tabular-nums font-bold">{estadia.tiempo}</span>
                        </span>
                        {estadia.alerta && (
                            <span className="size-2 rounded-full bg-rose-500 animate-ping" title="Estadía prolongada" />
                        )}
                    </div>
                </div>

                {/* Balance / Estado de Cobro */}
                <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-sauna-ink-secondary flex items-center gap-1">
                        <CreditCard className="w-3 h-3 text-sauna-ink-muted" /> Balance
                    </p>
                    <div className="flex items-center gap-1.5">
                        {saldado ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                                <Check className="w-3.5 h-3.5" /> Saldado
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-black bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 tabular-nums">
                                S/ {saldo.toFixed(2)}
                            </span>
                        )}
                    </div>
                </div>

                {/* Total Personas & Adelantos si los hay */}
                <div className="col-span-2 pt-2 border-t border-sauna-border/70 flex flex-wrap items-center justify-between gap-1 text-xs">
                    <div className="flex items-center gap-1.5 text-sauna-ink-secondary">
                        <Users className="w-3.5 h-3.5 text-sauna-ink-muted" />
                        <span className="font-bold text-sauna-ink tabular-nums">
                            {item.total_personas} {Number(item.total_personas) === 1 ? 'persona' : 'personas'}
                        </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                        {pagado > 0 && !saldado && (
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 tabular-nums">
                                Adelanto: S/ {pagado.toFixed(2)}
                            </span>
                        )}
                        <span className="text-[11px] text-sauna-ink-secondary tabular-nums">
                            Total: S/ {total.toFixed(2)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Timers de servicios activos */}
            <div className="empty:hidden">
                <AccountTimers ingresoId={item.id} onExtend={onExtenderTimer} />
            </div>

            {/* Botones de acción principales: Consumo + Cobrar/Dar Salida */}
            <div className="flex gap-2.5 pt-1">
                <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={(e) => {
                        e.stopPropagation();
                        onConsumo();
                    }}
                    className="flex-1 h-11 px-3 rounded-xl border border-sauna-border bg-sauna-surface hover:border-sauna-accent hover:bg-sauna-accent-soft text-sauna-accent font-black uppercase text-xs tracking-wider transition-all flex items-center justify-center gap-2 shadow-2xs"
                >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Consumo</span>
                </motion.button>

                {!isCocina && (
                    <motion.button
                        type="button"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={(e) => {
                            e.stopPropagation();
                            onCobrar();
                        }}
                        className={`flex-[1.4] h-11 px-3 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-md ${
                            saldado
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white shadow-emerald-600/25'
                                : 'bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-400 hover:to-amber-600 text-white shadow-amber-600/25'
                        }`}
                    >
                        {saldado ? (
                            <>
                                <CheckCircle className="w-4 h-4 stroke-[2.5]" />
                                <span>Dar Salida</span>
                            </>
                        ) : (
                            <>
                                <span>Cobrar S/ {saldo.toFixed(2)}</span>
                                <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                            </>
                        )}
                    </motion.button>
                )}
            </div>
        </motion.article>
    );
}

/** Columnas que se pueden elegir en pantalla ancha. */
const OPCIONES_COLUMNAS = [2, 3, 4, 5] as const;
const CLAVE_COLUMNAS = 'sauna:columnas-cuentas';

const leerColumnas = (): number => {
    try {
        const n = Number(localStorage.getItem(CLAVE_COLUMNAS));
        return (OPCIONES_COLUMNAS as readonly number[]).includes(n) ? n : 3;
    } catch {
        return 3;
    }
};

export default function ActiveAccountsPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIngreso, setSelectedIngreso] = useState<number | null>(null);
    const [selectedCheckout, setSelectedCheckout] = useState<any | null>(null);
    const [selectedAddPersonas, setSelectedAddPersonas] = useState<any | null>(null);
    const [selectedEditarCliente, setSelectedEditarCliente] = useState<any | null>(null);
    const [selectedDetalle, setSelectedDetalle] = useState<number | null>(null);
    const [extendingTimer, setExtendingTimer] = useState<any | null>(null);
    const [isAnulando, setIsAnulando] = useState<number | null>(null);
    const [columnas, setColumnas] = useState<number>(leerColumnas);
    const { currentRole } = useAuthStore();
    const isCocina = currentRole?.nombre?.toUpperCase() === 'COCINA';
    const esAdmin = useEsAdmin();
    const confirmar = useConfirmacion();

    // Atajo de teclado global F3 para Nuevo Ingreso
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'F3') {
                e.preventDefault();
                navigate('/ingresos/nuevo');
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [navigate]);

    const { data: activos, isLoading, refetch } = useQuery({
        queryKey: ['activos'],
        queryFn: async () => {
            const res = await api.get('/ingresos/activos');
            return res.data.data;
        },
        refetchInterval: 5000,
    });

    const elegirColumnas = (n: number) => {
        setColumnas(n);
        try {
            localStorage.setItem(CLAVE_COLUMNAS, String(n));
        } catch {
            /* storage fallback */
        }
    };

    const handleAnular = async (id: number) => {
        if (!esAdmin) return;

        const { ok, motivo } = await confirmar({
            titulo: 'Anular esta cuenta',
            descripcion:
                'Se restaura el stock de lo consumido y la cuenta desaparece de cuentas activas. '
                + 'Es para entradas registradas por error, no para clientes que se van.',
            tono: 'peligro',
            textoConfirmar: 'Anular cuenta',
            motivo: 'obligatorio',
        });
        if (!ok) return;

        setIsAnulando(id);
        try {
            await api.post('/ingresos/anular', { id, motivo });
            toast.success('Ingreso eliminado correctamente');
            refetch();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Error al eliminar ingreso');
        } finally {
            setIsAnulando(null);
        }
    };

    const filteredActivos = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        if (!term) return (activos || []).slice().sort(masRecientePrimero);

        return (activos || []).filter((a: any) =>
            a.cliente_nombre?.toLowerCase().includes(term) ||
            a.codigo?.toLowerCase().includes(term) ||
            (a.modalidad_llaves==='NUMERACION' && (a.llaves_asignadas||[]).some((l: {codigo:string;resuelta_at:string|null})=>!l.resuelta_at && l.codigo.toLowerCase().includes(term)))
        ).sort(masRecientePrimero);
    }, [activos, searchTerm]);

    // Estadísticas para el Hero Banner de Aforo
    const stats = useMemo(() => {
        const lista = activos || [];
        const totalCuentas = lista.length;
        const totalPersonas = lista.reduce((sum: number, a: any) => sum + (parseInt(a.total_personas, 10) || 1), 0);
        const totalPorCobrar = lista.reduce((sum: number, a: any) => sum + resumenDe(a).saldo, 0);

        return { totalCuentas, totalPersonas, totalPorCobrar };
    }, [activos]);

    const propsDeCard = (item: any, idx: number) => ({
        item,
        isCocina,
        esAdmin,
        isAnulando: isAnulando === item.id,
        onDetalle: () => setSelectedDetalle(item.id),
        onAnular: () => handleAnular(item.id),
        onConsumo: () => setSelectedIngreso(item.id),
        onPersonas: () => setSelectedAddPersonas(item),
        onCobrar: () => setSelectedCheckout(item),
        onExtenderTimer: (timer: any) => setExtendingTimer(timer),
        onEditarCliente: () => setSelectedEditarCliente(item),
        index: idx,
    });

    return (
        <div className="space-y-6 pb-12">

            {/* Hero Stats Banner: Métricas de Aforo y Operación en Tiempo Real */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* 1. Personas Dentro */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="relative overflow-hidden rounded-2xl p-4 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white shadow-md shadow-emerald-700/20"
                >
                    <Users className="absolute -bottom-3 -right-3 size-20 text-white/10 pointer-events-none" />
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-100 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" /> Personas Dentro
                    </span>
                    <p className="mt-1 text-2xl sm:text-3xl font-black tabular-nums tracking-tight">
                        {stats.totalPersonas}
                    </p>
                    <p className="mt-1 text-xs text-emerald-100/80">
                        {stats.totalCuentas} {stats.totalCuentas === 1 ? 'cuenta activa' : 'cuentas activas'}
                    </p>
                </motion.div>

                {/* 2. Por Cobrar Acumulado */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.05 }}
                    className="relative overflow-hidden rounded-2xl p-4 bg-sauna-surface border border-sauna-border shadow-xs hover:border-sauna-border-strong transition-colors"
                >
                    <Coins className="absolute -bottom-3 -right-3 size-20 text-sauna-ink/5 pointer-events-none" />
                    <span className="text-[11px] font-black uppercase tracking-wider text-sauna-ink-secondary flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-sauna-accent" /> Por Cobrar
                    </span>
                    <p className="mt-1 text-2xl sm:text-3xl font-black text-sauna-ink tabular-nums tracking-tight">
                        S/ {stats.totalPorCobrar.toFixed(2)}
                    </p>
                    <p className="mt-1 text-xs text-sauna-ink-muted">
                        Total pendiente de salida
                    </p>
                </motion.div>

                {/* 3. Acceso Rápido Nuevo Ingreso */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    onClick={() => navigate('/ingresos/nuevo')}
                    className="relative cursor-pointer overflow-hidden rounded-2xl p-4 bg-gradient-to-br from-teal-600 to-emerald-700 hover:from-teal-500 hover:to-emerald-600 text-white shadow-md shadow-teal-700/20 transition-all hover:scale-[1.02] flex flex-col justify-between"
                >
                    <Plus className="absolute -bottom-3 -right-3 size-20 text-white/10 pointer-events-none" />
                    <span className="text-[11px] font-black uppercase tracking-wider text-teal-100 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Registrar Acceso
                    </span>
                    <div className="flex items-center justify-between mt-2">
                        <span className="text-lg font-black tracking-tight">Nueva Entrada</span>
                        <span className="size-8 rounded-xl bg-white/20 flex items-center justify-center">
                            <Plus className="w-5 h-5 text-white" />
                        </span>
                    </div>
                    <p className="mt-1 text-xs text-teal-100/80">
                        Atajo F3 · Llaves y tarifas
                    </p>
                </motion.div>
            </div>

            {/* Barra de Control: Búsqueda, Filtros de Columnas y Acciones */}
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center rounded-2xl bg-sauna-surface border border-sauna-border p-4 shadow-xs">
                {/* Título y Conteo */}
                <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <h2 className="text-lg font-black text-sauna-ink tracking-tight">
                        Cuentas en Sala
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-xs font-black bg-sauna-control text-sauna-ink border border-sauna-border tabular-nums">
                        {filteredActivos.length}
                    </span>
                </div>

                {/* Buscador + Selector de Columnas + Botones */}
                <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
                    {/* Buscador */}
                    <div className="relative flex-1 sm:w-72 min-w-[200px]">
                        <input
                            placeholder="Buscar cliente, llave o código..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-10 pl-9 pr-4 rounded-xl border border-sauna-border bg-sauna-control text-xs font-semibold text-sauna-ink placeholder:font-normal placeholder:text-sauna-ink-secondary outline-none focus:border-sauna-green focus:ring-2 focus:ring-sauna-green/20 transition-all"
                        />
                        <Search className="w-4 h-4 text-sauna-ink-muted absolute left-3 top-3 pointer-events-none" />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="absolute right-2.5 top-2.5 text-xs text-sauna-ink-muted hover:text-sauna-ink"
                            >
                                Limpiar
                            </button>
                        )}
                    </div>

                    {/* Selector de columnas en pantalla ancha */}
                    <div
                        role="radiogroup"
                        aria-label="Columnas de cuentas"
                        className="hidden items-center gap-1 rounded-xl border border-sauna-border bg-sauna-control p-1 lg:flex"
                    >
                        <span className="px-2 text-[11px] font-bold text-sauna-ink-muted uppercase">Vista:</span>
                        {OPCIONES_COLUMNAS.map((n) => (
                            <button
                                key={n}
                                type="button"
                                role="radio"
                                aria-checked={columnas === n}
                                onClick={() => elegirColumnas(n)}
                                className={`size-7 rounded-lg text-xs font-black transition-all ${
                                    columnas === n
                                        ? 'bg-sauna-surface text-emerald-700 dark:text-emerald-300 border border-sauna-border shadow-xs'
                                        : 'text-sauna-ink-secondary hover:bg-sauna-surface/50'
                                }`}
                                title={`Ver en ${n} columnas`}
                            >
                                {n}
                            </button>
                        ))}
                    </div>

                    {/* Botón Historial de Ventas */}
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<Receipt className="w-4 h-4" />}
                        onClick={() => navigate('/ingresos/historial')}
                        className="whitespace-nowrap"
                    >
                        Ventas & Boletas
                    </Button>

                    {/* Botón Nuevo Ingreso */}
                    <Button
                        size="sm"
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => navigate('/ingresos/nuevo')}
                        className="whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                        Nuevo Ingreso
                    </Button>
                </div>
            </div>

            {/* Listado de Cuentas */}
            {isLoading ? (
                <div className="h-96 flex flex-col items-center justify-center gap-3">
                    <Spinner size="lg" />
                    <p className="text-xs font-semibold text-sauna-ink-secondary">Cargando cuentas activas...</p>
                </div>
            ) : filteredActivos.length === 0 ? (
                <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-3xl border border-dashed border-sauna-border bg-sauna-control/40 py-20 text-center space-y-3"
                >
                    <div className="size-16 rounded-full bg-sauna-control flex items-center justify-center mx-auto text-sauna-ink-muted">
                        <Users className="size-8" />
                    </div>
                    <p className="text-base font-bold text-sauna-ink">
                        {searchTerm ? 'Ninguna cuenta coincide con la búsqueda' : 'No hay cuentas abiertas en este momento'}
                    </p>
                    <p className="text-xs text-sauna-ink-secondary max-w-sm mx-auto">
                        {searchTerm
                            ? 'Prueba buscando con otro nombre, número de llave o código de cuenta.'
                            : 'Registra un nuevo cliente para abrir su cuenta y asignarle su casillero.'}
                    </p>
                    {!searchTerm && (
                        <div className="pt-2">
                            <Button
                                icon={<Plus className="w-4 h-4" />}
                                onClick={() => navigate('/ingresos/nuevo')}
                            >
                                Abrir Nuevo Ingreso
                            </Button>
                        </div>
                    )}
                </motion.div>
            ) : (
                <div
                    style={{ '--columnas': columnas } as React.CSSProperties}
                    className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:[grid-template-columns:repeat(var(--columnas),minmax(0,1fr))]"
                >
                    <AnimatePresence mode="popLayout">
                        {filteredActivos.map((item: any, idx: number) => (
                            <CuentaCard key={item.id} {...propsDeCard(item, idx)} />
                        ))}
                    </AnimatePresence>
                </div>
            )}

            {/* Modales Vinculados */}
            {selectedIngreso && (
                <ConsumoModal
                    ingresoId={selectedIngreso}
                    onClose={() => {
                        setSelectedIngreso(null);
                        refetch();
                    }}
                />
            )}

            {selectedCheckout && (
                <CheckoutModal
                    ingreso={selectedCheckout}
                    onClose={() => setSelectedCheckout(null)}
                />
            )}

            {selectedAddPersonas && (
                <AddPersonasModal
                    isOpen={true}
                    onClose={() => setSelectedAddPersonas(null)}
                    ingresoId={selectedAddPersonas.id}
                    currentData={selectedAddPersonas}
                    onSuccess={() => setSelectedAddPersonas(null)}
                />
            )}

            {selectedDetalle && (
                <DetalleIngresoModal
                    ingresoId={selectedDetalle}
                    isOpen={true}
                    onClose={() => setSelectedDetalle(null)}
                />
            )}

            {extendingTimer && (
                <ExtenderTiempoModal
                    consumoId={extendingTimer.consumo_id}
                    servicioNombre={extendingTimer.producto_nombre}
                    onClose={() => setExtendingTimer(null)}
                />
            )}

            {selectedEditarCliente && (
                <EditarClienteModal
                    isOpen={true}
                    onClose={() => setSelectedEditarCliente(null)}
                    ingreso={selectedEditarCliente}
                    onSuccess={() => {
                        refetch();
                        queryClient.invalidateQueries({ queryKey: ['activos'] });
                    }}
                />
            )}
        </div>
    );
}
