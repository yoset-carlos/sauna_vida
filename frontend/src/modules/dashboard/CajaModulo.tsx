import { usePermissions } from '../../hooks/usePermissions';
import { Permitir } from '../../components/Permitir';
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import {
    Archive,
    Search,
    Loader2,
    Calendar,
    User,
    DollarSign,
    Wallet,
    TrendingUp,
    TrendingDown,
    AlignLeft,
    Plus,
    Minus,
    ArrowUpRight,
    ArrowDownLeft,
    PieChart,
    History,
    Lock,
    ShieldCheck,
    Coins,
    CreditCard
} from 'lucide-react';
import { useCaja } from '../../context/CajaContext';
import HistorialCajasModulo from './HistorialCajasModulo';
import EditarMovimientoModal from './EditarMovimientoModal';
import CorregirCobroModal, { type CobroACorregir } from './caja/CorregirCobroModal';
import CambiarMetodoPagoModal from './caja/CambiarMetodoPagoModal';
import { Edit2, Undo2, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { getPendingPayments, syncPendingPayments } from '../../utils/syncQueue';
import { cacheData, getCachedData } from '../../utils/localCache';

/** Una corrección ya aplicada a un cobro, tal como la devuelve /caja/resumen. */
interface CorreccionAplicada {
    id: number;
    usuario: string;
    motivo: string;
    monto_antes: number;
    monto_despues: number;
    delta: number;
    medio_pago_delta: string | null;
    hora: string;
    detalle: Array<{
        accion: string;
        nombre: string;
        cantidad_antes: number;
        cantidad_despues: number;
    }>;
}

interface Movimiento {
    id: number;
    real_id?: number | null;
    monto: string;
    tipo: 'ingreso' | 'egreso';
    descripcion: string;
    medio_pago: string;
    monto_efectivo?: string;
    monto_yape?: string;
    created_at: string;
    user?: { name: string };
    editable?: boolean;
    cliente_nombre?: string;
    origen_id?: number;
    origen_tipo?: 'pago' | 'venta' | 'manual';
    correcciones?: CorreccionAplicada[];
}

interface YapeDetalle {
    cliente: string;
    monto: number;
    hora: string;
}

interface ResumenCaja {
    monto_inicial: number;
    ingresos_ventas: number;
    num_ventas: number;
    egresos: number;
    saldo_esperado: number;
    desglose: {
        efectivo: number;
        digital: number;
        egresos_efectivo: number;
        efectivo_neto: number;
    };
    movimientos_recientes: Movimiento[];
    yape_detalle: YapeDetalle[];
}

const CajaModulo = ({ onAbrirCierre, onNuevoIngreso, onNuevoGasto }: { onAbrirCierre: () => void, onNuevoIngreso: () => void, onNuevoGasto: () => void }) => {
    const { can } = usePermissions();
    const { caja, balance, refrescarEstado } = useCaja();
    const [resumen, setResumen] = useState<ResumenCaja | null>(null);
    const [loading, setLoading] = useState(true);
    const [showHistorial, setShowHistorial] = useState(false);
    const [selectedMovimiento, setSelectedMovimiento] = useState<Movimiento | null>(null);
    // Un cobro (pago o venta) tiene dos correcciones distintas y hasta ahora convivían
    // en un mismo modal con pestañas: qué consumió el cliente, y por dónde pagó.
    const [cobroACorregir, setCobroACorregir] = useState<CobroACorregir | null>(null);
    const [cobroCambioPago, setCobroCambioPago] = useState<CobroACorregir | null>(null);
    // Resumen de la última corrección guardada. Se anuncia en el feed porque el cambio se
    // reparte por varios sitios (el importe de la fila, el desglose, el arqueo) y sin un
    // aviso explícito no queda claro qué acaba de pasar.
    const [avisoCorreccion, setAvisoCorreccion] = useState<string | null>(null);
    const [historialAbierto, setHistorialAbierto] = useState<string | null>(null);
    const [pendingCount, setPendingCount] = useState(0);
    const [showYapeDetalle, setShowYapeDetalle] = useState(false);
    const [syncing, setSyncing] = useState(false);

    const fetchResumen = async () => {
        try {
            if (!can('caja.ver_resumen')) { setLoading(false); return; }
            const res = await api.get('/caja/resumen');
            setResumen(res.data);
            cacheData('caja_resumen', res.data);
        } catch (error) {
            console.warn('Error al cargar resumen de caja desde la red, intentando cargar del caché local:', error);
            const cachedResumen = getCachedData<ResumenCaja>('caja_resumen');
            if (cachedResumen) {
                setResumen(cachedResumen);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleSync = async () => {
        if (syncing) return;
        setSyncing(true);
        try {
            const success = await syncPendingPayments(api);
            if (success) {
                alert('¡Todos los pagos pendientes se han sincronizado con éxito!');
                await refrescarEstado();
                await fetchResumen();
            } else {
                alert('Algunos pagos no pudieron sincronizarse. Verifica tu conexión a internet.');
            }
        } catch (error) {
            console.error('Error durante la sincronización:', error);
            alert('Ocurrió un error inesperado al sincronizar.');
        } finally {
            setSyncing(false);
            setPendingCount(getPendingPayments().length);
        }
    };

    useEffect(() => {
        setPendingCount(getPendingPayments().length);
    }, [balance]);

    useEffect(() => {
        if (!caja) {
            setLoading(false);
            setShowHistorial(true);
        } else if (!showHistorial) {
            fetchResumen();
        }
    }, [showHistorial, balance, caja]);

    if (showHistorial) {
        return (
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    {caja && (
                        <button
                            onClick={() => setShowHistorial(false)}
                            className="flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 rounded-2xl text-white font-black uppercase text-[10px] tracking-widest transition-all"
                        >
                            <ArrowDownLeft size={16} /> Volver a Caja Activa
                        </button>
                    )}
                </div>
                <HistorialCajasModulo />
            </div>
        );
    }

    if (loading && !resumen) {
        return (
            <div className="flex flex-col items-center justify-center py-24 bg-emerald-50/50 rounded-[3rem] border border-emerald-100">
                <Loader2 className="w-12 h-12 animate-spin mb-4 text-emerald-500" />
                <p className="font-black text-[8px] uppercase tracking-[0.4em] text-emerald-900/40">Sincronizando Finanzas...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in pb-12">
            {pendingCount > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-[2.5rem] p-8 shadow-xl shadow-amber-900/5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="space-y-2">
                            <h4 className="text-xl font-black text-amber-950 tracking-tight flex items-center gap-2">
                                <CreditCard className="text-amber-600 animate-bounce" size={24} />
                                Transacciones Offline Pendientes ({pendingCount})
                            </h4>
                            <p className="text-sm font-semibold text-amber-800/80 max-w-2xl leading-relaxed">
                                Hay cobros registrados localmente mientras el sistema estuvo sin conexión. 
                                Deben conciliarse con el historial del servidor antes de retirarlos.
                            </p>
                        </div>
                        <button
                            onClick={handleSync}
                            disabled={syncing}
                            className="h-14 px-8 rounded-2xl bg-amber-600 text-white font-black text-[11px] uppercase tracking-widest hover:bg-amber-700 transition-all flex items-center justify-center gap-2 shadow-md active:scale-95 disabled:opacity-50"
                        >
                            {syncing ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    Sincronizando...
                                </>
                            ) : (
                                <>
                                    <ArrowUpRight size={16} />
                                    Sincronizar Ahora
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}
            {/* Header Secundario */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6 pb-2">
                <div>
                    <h3 className="text-3xl font-black text-emerald-950 tracking-tighter leading-none flex items-center gap-3">
                        <Coins className="text-emerald-600" size={32} />
                        Módulo de Caja
                    </h3>
                    <div className="flex items-center gap-2 mt-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                        <p className="text-emerald-600/60 text-[8px] font-black uppercase tracking-[0.3em]">Control financiero y arqueo de caja</p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Permitir permiso={"caja.ver_historial"}><button
                        onClick={() => setShowHistorial(true)}
                        className="h-12 px-6 rounded-2xl bg-white hover:bg-emerald-50 border border-emerald-100 text-emerald-900 transition-all flex items-center gap-2 font-black uppercase text-[10px] tracking-widest shadow-sm"
                    >
                        <History size={18} />
                        Historial
                    </button></Permitir>
                    <Permitir permiso={"caja.cerrar"}><button
                        onClick={onAbrirCierre}
                        className="h-12 px-8 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white shadow-md transition-all active:scale-95 flex items-center gap-2 font-black uppercase text-[10px] tracking-widest"
                    >
                        <Lock size={18} />
                        Cerrar Turno
                    </button></Permitir>
                </div>
            </div>

            {/* Stats Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {/* Monto Inicial */}
                <div className="bg-white rounded-[2.5rem] p-8 border-2 border-emerald-200 shadow-xl shadow-emerald-900/5 relative overflow-hidden group">
                    <DollarSign className="absolute -right-4 -top-4 w-24 h-24 text-emerald-500/5 group-hover:scale-110 transition-transform duration-700 pointer-events-none" />
                    <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-1 relative z-10">Monto Inicial</p>
                    <h4 className="text-4xl font-black text-emerald-900 tracking-tighter leading-none mb-3 relative z-10">
                        S/ {resumen?.monto_inicial.toFixed(2)}
                    </h4>
                    <div className="flex items-center gap-2">
                        <Calendar size={12} className="text-emerald-300" />
                        <span className="text-[10px] font-black text-emerald-500 uppercase tracking-tight">
                            Iniciado {new Date(caja?.fecha_apertura || '').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                </div>

                {/* Ingresos Efectivo */}
                <div className="bg-white rounded-[2.5rem] p-8 border-2 border-emerald-200 shadow-xl shadow-emerald-900/5 relative overflow-hidden group">
                    <ArrowUpRight className="absolute -right-4 -top-4 w-24 h-24 text-emerald-500/5 group-hover:scale-110 transition-transform duration-700 pointer-events-none" />
                    <div className="flex items-center justify-between mb-1 relative z-10">
                        <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Ingresos Efectivo</p>
                        <Permitir permiso={"caja.ingreso_manual"}><button onClick={onNuevoIngreso} className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center hover:bg-emerald-500 hover:text-white transition-all active:scale-95 shadow-sm relative z-20">
                            <Plus size={14} />
                        </button></Permitir>
                    </div>
                    <h4 className="text-4xl font-black text-emerald-600 tracking-tighter leading-none mb-2">
                        S/ {(resumen?.desglose?.efectivo ?? 0).toFixed(2)}
                    </h4>
                    <div className="flex items-center gap-3 mb-3">
                        <span className="text-[9px] font-black text-violet-500 uppercase tracking-tight bg-violet-50 border border-violet-100 px-2 py-0.5 rounded-md">
                            Yape: S/ {(resumen?.desglose?.digital ?? 0).toFixed(2)}
                        </span>
                    </div>
                    <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black text-emerald-400 uppercase tracking-tight">Acumulado en el turno</p>
                        <div className="px-2 py-0.5 bg-emerald-500/10 text-emerald-600 rounded-md text-[8px] font-black uppercase tracking-widest border border-emerald-500/20">
                            {resumen?.num_ventas || 0} Ventas Rápidas
                        </div>
                    </div>
                </div>

                {/* Egresos (Efectivo) */}
                <div className="bg-white rounded-[2.5rem] p-8 border-2 border-emerald-200 shadow-xl shadow-emerald-900/5 relative overflow-hidden group">
                    <ArrowDownLeft className="absolute -right-4 -top-4 w-24 h-24 text-rose-500/5 group-hover:scale-110 transition-transform duration-700 pointer-events-none" />
                    <div className="flex items-center justify-between mb-1 relative z-10">
                        <p className="text-[10px] font-black text-rose-500 uppercase tracking-widest">Egresos (Efectivo)</p>
                        <Permitir permiso={"caja.egreso_manual"}><button onClick={onNuevoGasto} className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center hover:bg-rose-500 hover:text-white transition-all active:scale-95 shadow-sm relative z-20">
                            <Minus size={14} />
                        </button></Permitir>
                    </div>
                    <h4 className="text-4xl font-black text-rose-500 tracking-tighter leading-none mb-3">
                        - S/ {resumen?.egresos.toFixed(2)}
                    </h4>
                    <p className="text-[10px] font-black text-rose-400 uppercase tracking-tight">Pagos y salidas</p>
                </div>

                {/* Neto Esperado (Solo Efectivo Físico) */}
                <div className="bg-white rounded-[2.5rem] p-8 border-2 border-emerald-200 shadow-xl shadow-emerald-900/5 relative overflow-hidden group">
                    <PieChart className="absolute -right-4 -top-4 w-24 h-24 text-emerald-500/5 group-hover:scale-110 transition-transform duration-700 pointer-events-none" />
                    <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-1 relative z-10">Efectivo en Caja (Físico)</p>
                    <h4 className="text-4xl font-black text-emerald-950 tracking-tighter leading-none mb-3 relative z-10">
                        S/ {resumen?.saldo_esperado.toFixed(2)}
                    </h4>
                    <span className="px-3 py-1 bg-emerald-500/10 text-emerald-600 rounded-lg text-[9px] font-black uppercase tracking-widest relative z-10">
                        Solo efectivo a rendir
                    </span>
                </div>
            </div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Movements List - Middle Column (Large) */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-[3rem] border-2 border-emerald-200 shadow-xl shadow-emerald-900/5 overflow-hidden flex flex-col min-h-[500px]">
                        <div className="px-10 py-8 border-b border-emerald-100 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 border border-emerald-100">
                                    <History size={24} />
                                </div>
                                <h3 className="text-2xl font-black text-emerald-950 tracking-tighter">Caja del Turno</h3>
                            </div>
                            <span className="px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl text-[10px] font-black uppercase tracking-widest border border-emerald-100">
                                {resumen?.movimientos_recientes.length} movimientos
                            </span>
                        </div>

                        {avisoCorreccion && (
                            <div className="mx-8 mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 flex items-start gap-3">
                                <div className="flex-1 min-w-0">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                                        Corrección guardada
                                    </p>
                                    <p className="text-xs font-bold text-emerald-800 mt-1">{avisoCorreccion}</p>
                                </div>
                                <button
                                    onClick={() => setAvisoCorreccion(null)}
                                    className="shrink-0 text-[10px] font-black uppercase tracking-widest text-emerald-600 hover:text-emerald-800"
                                >
                                    Cerrar
                                </button>
                            </div>
                        )}

                        <div className="flex-1 p-8 overflow-y-auto custom-scrollbar">
                            {!resumen?.movimientos_recientes || resumen.movimientos_recientes.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center py-20 opacity-30">
                                    <AlignLeft className="w-20 h-20 mb-4" />
                                    <p className="font-black text-sm uppercase tracking-widest">No hay movimientos en este turno</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {resumen.movimientos_recientes.map((mov) => (
                                        <div key={mov.id} className="rounded-3xl bg-emerald-50/30 border border-emerald-100 hover:border-emerald-300 transition-all group">
                                        <div className="flex items-center justify-between p-5">
                                            <div className="flex items-center gap-4">
                                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border-2 ${mov.tipo === 'ingreso'
                                                    ? 'bg-white text-emerald-600 border-emerald-100'
                                                    : 'bg-white text-rose-500 border-rose-100'
                                                    }`}>
                                                    {mov.tipo === 'ingreso' ? <ArrowUpRight size={20} /> : <ArrowDownLeft size={20} />}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-black text-emerald-950 leading-none mb-1.5 uppercase tracking-tight">{mov.descripcion}</p>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                                                            <User size={10} /> {mov.user?.name}
                                                        </span>
                                                        <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                                                            <Clock size={10} /> {new Date(mov.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                    </div>

                                                    {/* La marca de corregido va en la propia fila del cobro, no como
                                                        movimientos aparte: un cliente, una línea. */}
                                                    {mov.correcciones && mov.correcciones.length > 0 && (
                                                        <button
                                                            onClick={() => setHistorialAbierto(historialAbierto === String(mov.id) ? null : String(mov.id))}
                                                            className="mt-2 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-violet-600 hover:text-violet-800 transition-colors"
                                                        >
                                                            <RotateCcw size={10} />
                                                            Corregido {mov.correcciones.length === 1 ? 'una vez' : `${mov.correcciones.length} veces`} por {mov.correcciones[mov.correcciones.length - 1].usuario}
                                                            {historialAbierto === String(mov.id) ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="text-right">
                                                    <p className={`text-lg font-black tracking-tighter ${mov.tipo === 'ingreso' ? 'text-emerald-600' : 'text-rose-500'
                                                        }`}>
                                                        {mov.tipo === 'ingreso' ? '+' : '-'} S/ {parseFloat(mov.monto).toFixed(2)}
                                                    </p>
                                                    <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-none">
                                                        {mov.medio_pago === 'mixto' 
                                                            ? `Mixto (Eff: S/ ${parseFloat(mov.monto_efectivo || '0').toFixed(2)}, Yape: S/ ${parseFloat(mov.monto_yape || '0').toFixed(2)})` 
                                                            : mov.medio_pago}
                                                    </span>
                                                </div>
                                                {mov.editable !== false ? (
                                                    <Permitir permiso={"caja.editar_movimiento"}><button
                                                        onClick={() => setSelectedMovimiento({...mov, id: mov.real_id as number})}
                                                        className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 flex items-center justify-center transition-all border border-emerald-100 shadow-sm"
                                                        title="Editar movimiento"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button></Permitir>
                                                ) : (
                                                    <>
                                                        <Permitir permiso={"cobros.corregir"}><button
                                                            onClick={() => setCobroACorregir({
                                                                id: mov.real_id || 0,
                                                                origen_tipo: mov.origen_tipo,
                                                                origen_id: mov.origen_id,
                                                                descripcion: mov.descripcion,
                                                                monto: mov.monto,
                                                                medio_pago: mov.medio_pago,
                                                                cliente_nombre: mov.cliente_nombre,
                                                                created_at: mov.created_at,
                                                            })}
                                                            className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 flex items-center justify-center transition-all border border-amber-200 shadow-sm"
                                                            title="Corregir lo que se le cobró"
                                                        >
                                                            <Undo2 size={16} />
                                                        </button></Permitir>
                                                        <Permitir permiso={"cobros.cambiar_metodo"}><button
                                                            onClick={() => setCobroCambioPago({
                                                                id: mov.real_id || 0,
                                                                origen_tipo: mov.origen_tipo,
                                                                origen_id: mov.origen_id,
                                                                descripcion: mov.descripcion,
                                                                monto: mov.monto,
                                                                medio_pago: mov.medio_pago,
                                                                cliente_nombre: mov.cliente_nombre,
                                                                created_at: mov.created_at,
                                                            })}
                                                            className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 hover:bg-sky-100 flex items-center justify-center transition-all border border-sky-200 shadow-sm"
                                                            title="Cambiar el medio de pago"
                                                        >
                                                            <CreditCard size={16} />
                                                        </button></Permitir>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {historialAbierto === String(mov.id) && mov.correcciones && (
                                            <div className="px-5 pb-5 -mt-1">
                                                <div className="rounded-2xl border border-violet-100 bg-violet-50/40 divide-y divide-violet-100">
                                                    {mov.correcciones.map((c) => (
                                                        <div key={c.id} className="px-4 py-3">
                                                            <div className="flex items-center justify-between gap-3">
                                                                <span className="text-[10px] font-black uppercase tracking-widest text-violet-700">
                                                                    {c.hora} · {c.usuario}
                                                                </span>
                                                                <span className={`text-xs font-black ${c.delta < 0 ? 'text-rose-600' : c.delta > 0 ? 'text-emerald-600' : 'text-gray-400'}`}>
                                                                    {c.delta === 0 ? 'sin dinero' : `${c.delta > 0 ? '+' : '−'} S/ ${Math.abs(c.delta).toFixed(2)}`}
                                                                    {c.medio_pago_delta ? ` · ${c.medio_pago_delta}` : ''}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs font-bold text-violet-900/80 mt-1">
                                                                {c.detalle.map((d) => (
                                                                    d.accion === 'agregar'
                                                                        ? `+${d.cantidad_despues} ${d.nombre}`
                                                                        : d.cantidad_despues === 0
                                                                            ? `−${d.nombre}`
                                                                            : `${d.nombre}: ${d.cantidad_antes}→${d.cantidad_despues}`
                                                                )).join(' · ')}
                                                            </p>
                                                            <p className="text-[11px] font-bold text-gray-500 italic mt-0.5">«{c.motivo}»</p>
                                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-1">
                                                                S/ {c.monto_antes.toFixed(2)} → S/ {c.monto_despues.toFixed(2)}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Corregir lo que se le cobró al cliente */}
                    {cobroACorregir && (
                        <CorregirCobroModal
                            cobro={cobroACorregir}
                            turnoAbierto={caja?.estado === 'abierta'}
                            onCerrar={() => setCobroACorregir(null)}
                            onExito={(resumen) => {
                                setCobroACorregir(null);
                                setAvisoCorreccion(resumen);
                                refrescarEstado();
                                fetchResumen();
                            }}
                        />
                    )}

                    {cobroCambioPago && (
                        <CambiarMetodoPagoModal
                            cobro={cobroCambioPago}
                            onCerrar={() => setCobroCambioPago(null)}
                            onExito={() => {
                                setCobroCambioPago(null);
                                refrescarEstado();
                                fetchResumen();
                            }}
                        />
                    )}

                    {/* Modal para Editar Movimiento */}
                    {selectedMovimiento && (
                        <EditarMovimientoModal
                            movimiento={selectedMovimiento}
                            onClose={() => setSelectedMovimiento(null)}
                            onSuccess={() => {
                                setSelectedMovimiento(null);
                                refrescarEstado();
                                fetchResumen();
                            }}
                        />
                    )}
                </div>

                {/* Right Panel - Desglose & Status */}
                <div className="space-y-6">
                    {/* Desglose de Pago */}
                    <div className="bg-white rounded-[3rem] p-10 border-2 border-emerald-200 shadow-xl shadow-emerald-900/5">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="w-10 h-10 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-600 border border-emerald-500/10">
                                <PieChart size={20} />
                            </div>
                            <h4 className="text-xl font-black text-emerald-950 tracking-tight">Desglose de Pago</h4>
                        </div>

                        <div className="space-y-5">
                            {/* --- Bloque Efectivo con desglose neto --- */}
                            <div className="rounded-2xl border border-emerald-100 overflow-hidden">
                                {/* Fila: Efectivo (Ventas) */}
                                <div className="flex items-center justify-between px-5 py-3 group">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-400 border border-emerald-100">
                                            <Coins size={16} />
                                        </div>
                                        <span className="text-sm font-black text-emerald-600 uppercase tracking-tight">Efectivo (Ventas)</span>
                                    </div>
                                    <span className="text-base font-black text-emerald-900 tracking-tight">
                                        S/ {(resumen?.desglose.efectivo ?? 0).toFixed(2)}
                                    </span>
                                </div>

                                {/* Fila: Egresos en efectivo (solo si hay egresos) */}
                                {(resumen?.desglose.egresos_efectivo ?? 0) > 0 && (
                                    <div className="flex items-center justify-between px-5 py-2 bg-rose-50/50 border-t border-rose-100">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center text-rose-400 border border-rose-100">
                                                <TrendingDown size={16} />
                                            </div>
                                            <span className="text-sm font-black text-rose-500 uppercase tracking-tight">(-) Egresos Efectivo</span>
                                        </div>
                                        <span className="text-base font-black text-rose-500 tracking-tight">
                                            -S/ {(resumen?.desglose.egresos_efectivo ?? 0).toFixed(2)}
                                        </span>
                                    </div>
                                )}

                                {/* Fila: Efectivo Neto resaltado */}
                                <div className="flex items-center justify-between px-5 py-3 bg-emerald-500 rounded-b-2xl">
                                    <div className="flex items-center gap-2">
                                        <AlignLeft size={14} className="text-white/80" />
                                        <span className="text-xs font-black text-white uppercase tracking-widest">Efectivo Neto</span>
                                    </div>
                                    <span className="text-lg font-black text-white tracking-tighter">
                                        S/ {(resumen?.desglose.efectivo_neto ?? resumen?.desglose.efectivo ?? 0).toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            {/* --- Bloque Yape / Digital con lista colapsable --- */}
                            <div className="rounded-2xl border border-violet-100 overflow-hidden">
                                {/* Fila principal Yape */}
                                <div className="flex items-center justify-between px-5 py-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-violet-50 flex items-center justify-center text-violet-400 border border-violet-100">
                                            <CreditCard size={16} />
                                        </div>
                                        <span className="text-sm font-black text-violet-600 uppercase tracking-tight">Yape / Digital</span>
                                    </div>
                                    <span className="text-base font-black text-violet-900 tracking-tight">
                                        S/ {(resumen?.desglose.digital ?? 0).toFixed(2)}
                                    </span>
                                </div>

                                {/* Botón toggle clientes Yape */}
                                {(resumen?.yape_detalle?.length ?? 0) > 0 && (
                                    <>
                                        <button
                                            onClick={() => setShowYapeDetalle(v => !v)}
                                            className="w-full flex items-center justify-between px-5 py-2 bg-violet-50 border-t border-violet-100 hover:bg-violet-100 transition-colors"
                                        >
                                            <span className="text-[10px] font-black text-violet-500 uppercase tracking-widest">
                                                {showYapeDetalle ? '▲ Ocultar' : '▼ Ver'} {resumen?.yape_detalle?.length} cliente{(resumen?.yape_detalle?.length ?? 0) !== 1 ? 's' : ''}
                                            </span>
                                            <span className="text-[9px] font-black text-violet-400 uppercase tracking-widest">Para verificar en Yape</span>
                                        </button>

                                        {showYapeDetalle && (
                                            <div className="border-t border-violet-100 divide-y divide-violet-50">
                                                {resumen?.yape_detalle?.map((y, i) => (
                                                    <div key={i} className="flex items-center justify-between px-5 py-2.5 bg-violet-50/40 hover:bg-violet-50 transition-colors">
                                                        <div>
                                                            <p className="text-xs font-black text-violet-900 uppercase tracking-tight leading-none">{y.cliente}</p>
                                                            <p className="text-[9px] font-bold text-violet-400 uppercase tracking-widest mt-0.5">{y.hora}</p>
                                                        </div>
                                                        <span className="text-sm font-black text-violet-700 tracking-tighter">S/ {y.monto.toFixed(2)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            {/* --- Total Ventas del Turno (bruto sin cambios) --- */}
                            <div className="pt-4 border-t border-emerald-100 flex items-center justify-between">
                                <span className="text-xs font-black text-emerald-900/60 uppercase tracking-[0.2em]">Total Ventas del Turno</span>
                                <span className="text-2xl font-black text-emerald-600 tracking-tighter">
                                    S/ {((resumen?.desglose.efectivo || 0) + (resumen?.desglose.digital || 0)).toFixed(2)}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-emerald-600 rounded-[3rem] p-10 text-white relative overflow-hidden shadow-2xl shadow-emerald-900/20 group">
                        <ShieldCheck className="absolute -right-12 -bottom-12 w-48 h-48 opacity-10 group-hover:scale-110 transition-transform duration-1000" />

                        <div className="relative z-10">
                            <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-80 mb-2">Turno Actual</p>
                            <h4 className="text-4xl font-black tracking-tighter leading-tight mb-4">¡Caja Operativa!</h4>
                            <p className="text-emerald-100 text-xs font-medium leading-relaxed mb-8 opacity-80">
                                Recuerde que todos los ingresos de efectivo deben registrarse para el arqueo final.
                            </p>

                            <Permitir permiso={"caja.cerrar"}><button
                                onClick={onAbrirCierre}
                                className="w-full h-14 bg-white text-emerald-600 rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl shadow-black/10 hover:shadow-black/20 transition-all active:scale-95 flex items-center justify-center gap-2"
                            >
                                Iniciar Cierre de Caja
                            </button></Permitir>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const Clock = ({ size, className }: { size: number, className?: string }) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
    >
        <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
);

export default CajaModulo;

