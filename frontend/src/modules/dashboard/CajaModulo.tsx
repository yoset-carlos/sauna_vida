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
import { ArrowLeft, Edit2, Undo2, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { Boton, BotonIcono, Insignia, Tabs, TONOS, cx, type Tono } from '../../ui';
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
    const [filtro, setFiltro] = useState<'todos' | 'ingreso' | 'egreso'>('todos');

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
                        <Boton tono="neutro" variante="suave" tamano="sm" icono={<ArrowLeft size={16} />} onClick={() => setShowHistorial(false)}>
                            Volver a la caja
                        </Boton>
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

    const efectivoFisico = resumen?.saldo_esperado ?? 0;
    const horaApertura = caja?.fecha_apertura
        ? new Date(caja.fecha_apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '--:--';
    const movimientos = resumen?.movimientos_recientes ?? [];
    const movimientosVisibles = movimientos.filter((m) => filtro === 'todos' || m.tipo === filtro);
    const totalVentas = (resumen?.desglose.efectivo || 0) + (resumen?.desglose.digital || 0);

    return (
        <div className="space-y-8 animate-fade-in pb-12">
            {pendingCount > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-start gap-4">
                            <div className="w-11 h-11 shrink-0 rounded-2xl bg-white border border-amber-200 text-amber-600 flex items-center justify-center">
                                <CreditCard size={20} />
                            </div>
                            <div>
                                <h4 className="text-base font-black text-amber-950">
                                    {pendingCount} cobro{pendingCount !== 1 ? 's' : ''} sin sincronizar
                                </h4>
                                <p className="text-sm font-medium text-amber-800/80 mt-1 max-w-2xl">
                                    Se registraron sin conexión y aún no están en el servidor. Sincronízalos antes de cerrar el turno.
                                </p>
                            </div>
                        </div>
                        <Boton tono="editar" tamano="md" onClick={handleSync} cargando={syncing}
                            icono={!syncing ? <ArrowUpRight size={16} /> : undefined}>
                            {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
                        </Boton>
                    </div>
                </div>
            )}

            {/* ENCABEZADO: dónde estoy + las dos acciones de navegación */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2">
                    <h3 className="text-3xl font-black text-emerald-950 tracking-tight flex items-center gap-3">
                        <Coins className="text-emerald-600" size={32} />
                        Caja
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <Insignia tono="crear" punto>Turno abierto</Insignia>
                        <span className="text-sm font-semibold text-gray-500 flex items-center gap-1.5">
                            <Clock size={14} /> Desde las {horaApertura}
                        </span>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <Permitir permiso={"caja.ingreso_manual"}>
                        <Boton tono="crear" variante="suave" tamano="sm" icono={<Plus size={16} />} onClick={onNuevoIngreso}>
                            Ingreso
                        </Boton>
                    </Permitir>
                    <Permitir permiso={"caja.egreso_manual"}>
                        <Boton tono="eliminar" variante="suave" tamano="sm" icono={<Minus size={16} />} onClick={onNuevoGasto}>
                            Gasto
                        </Boton>
                    </Permitir>
                    <Permitir permiso={"caja.ver_historial"}>
                        <Boton tono="neutro" variante="suave" tamano="sm" icono={<History size={16} />} onClick={() => setShowHistorial(true)}>
                            Historial
                        </Boton>
                    </Permitir>
                    <Permitir permiso={"caja.cerrar"}>
                        <Boton tono="eliminar" tamano="sm" icono={<Lock size={16} />} onClick={onAbrirCierre}>
                            Cerrar turno
                        </Boton>
                    </Permitir>
                </div>
            </div>

            {/* INDICADORES: la cifra clave va primero y con borde de acento; sin bloques de color */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                <TarjetaDato
                    destacada
                    tono="crear"
                    icono={<Wallet size={18} />}
                    etiqueta="Efectivo en caja"
                    valor={`S/ ${efectivoFisico.toFixed(2)}`}
                    nota="Lo que debes contar al cerrar"
                />
                <TarjetaDato
                    tono="historial"
                    icono={<CreditCard size={18} />}
                    etiqueta="Yape"
                    valor={`S/ ${(resumen?.desglose?.digital ?? 0).toFixed(2)}`}
                    nota="No entra al cajón"
                />
                <TarjetaDato
                    tono="eliminar"
                    icono={<ArrowDownLeft size={18} />}
                    etiqueta="Gastos"
                    valor={`S/ ${(resumen?.egresos ?? 0).toFixed(2)}`}
                    nota="Salidas en efectivo"
                />
                <TarjetaDato
                    tono="stock"
                    icono={<DollarSign size={18} />}
                    etiqueta="Monto inicial"
                    valor={`S/ ${(resumen?.monto_inicial ?? 0).toFixed(2)}`}
                    nota={`Apertura ${horaApertura}`}
                />
            </div>

            {/* CONTENIDO: movimientos (lo que se consulta más) y desglose */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-[2rem] border border-emerald-100 shadow-sm overflow-hidden flex flex-col min-h-[500px]">
                        <div className="px-8 py-6 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-4">
                                <div className="w-11 h-11 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 border border-emerald-100">
                                    <History size={22} />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-emerald-950 tracking-tight">Movimientos del turno</h3>
                                    <p className="text-sm font-medium text-gray-500">{movimientos.length} en total</p>
                                </div>
                            </div>
                            <Tabs
                                pestanas={[
                                    { id: 'todos', etiqueta: 'Todos', conteo: movimientos.length },
                                    { id: 'ingreso', etiqueta: 'Ingresos', tono: 'crear' },
                                    { id: 'egreso', etiqueta: 'Egresos', tono: 'eliminar' },
                                ]}
                                activa={filtro}
                                onCambiar={setFiltro}
                            />
                        </div>

                        {avisoCorreccion && (
                            <div className="mx-8 mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 flex items-start gap-3">
                                <ShieldCheck size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-black text-emerald-800">Corrección guardada</p>
                                    <p className="text-sm font-medium text-emerald-800/80 mt-1">{avisoCorreccion}</p>
                                </div>
                                <button
                                    onClick={() => setAvisoCorreccion(null)}
                                    className="shrink-0 text-xs font-black uppercase tracking-widest text-emerald-600 hover:text-emerald-800"
                                >
                                    Cerrar
                                </button>
                            </div>
                        )}

                        <div className="flex-1 p-6 overflow-y-auto custom-scrollbar">
                            {movimientosVisibles.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center py-20 text-center">
                                    <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-100 text-emerald-300 flex items-center justify-center mb-4">
                                        <AlignLeft size={28} />
                                    </div>
                                    <p className="text-base font-black text-emerald-950">
                                        {movimientos.length === 0 ? 'Aún no hay movimientos' : 'Nada que mostrar con este filtro'}
                                    </p>
                                    <p className="text-sm font-medium text-gray-500 mt-1">
                                        {movimientos.length === 0
                                            ? 'Los cobros, ventas y gastos de este turno aparecerán aquí.'
                                            : 'Prueba con otra pestaña.'}
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {movimientosVisibles.map((mov) => {
                                        const esIngreso = mov.tipo === 'ingreso';
                                        const abierto = historialAbierto === String(mov.id);
                                        const cobro: CobroACorregir = {
                                            id: mov.real_id || 0,
                                            origen_tipo: mov.origen_tipo,
                                            origen_id: mov.origen_id,
                                            descripcion: mov.descripcion,
                                            monto: mov.monto,
                                            medio_pago: mov.medio_pago,
                                            cliente_nombre: mov.cliente_nombre,
                                            created_at: mov.created_at,
                                        };
                                        return (
                                            <div key={mov.id} className="rounded-2xl bg-white border border-emerald-100 hover:border-emerald-300 hover:bg-emerald-50/30 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4">
                                                    <div className="flex items-center gap-4 min-w-0">
                                                        <div className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center border ${esIngreso
                                                            ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                                                            : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                                            {esIngreso ? <ArrowUpRight size={20} /> : <ArrowDownLeft size={20} />}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-black text-emerald-950 truncate">{mov.descripcion}</p>
                                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                                                                <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
                                                                    <Clock size={12} /> {new Date(mov.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                </span>
                                                                {mov.user?.name && (
                                                                    <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
                                                                        <User size={12} /> {mov.user.name}
                                                                    </span>
                                                                )}
                                                                <InsigniaPago medio={mov.medio_pago} />
                                                            </div>
                                                            {mov.medio_pago === 'mixto' && (
                                                                <p className="text-xs font-semibold text-gray-500 mt-1.5">
                                                                    Efectivo S/ {parseFloat(mov.monto_efectivo || '0').toFixed(2)} · Yape S/ {parseFloat(mov.monto_yape || '0').toFixed(2)}
                                                                </p>
                                                            )}
                                                            {/* La marca de corregido va en la propia fila del cobro: un cliente, una línea. */}
                                                            {mov.correcciones && mov.correcciones.length > 0 && (
                                                                <button
                                                                    onClick={() => setHistorialAbierto(abierto ? null : String(mov.id))}
                                                                    className="mt-2 flex items-center gap-1.5 text-xs font-bold text-violet-600 hover:text-violet-800 transition-colors"
                                                                >
                                                                    <RotateCcw size={12} />
                                                                    Corregido {mov.correcciones.length === 1 ? 'una vez' : `${mov.correcciones.length} veces`} por {mov.correcciones[mov.correcciones.length - 1].usuario}
                                                                    {abierto ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                                                        <p className={`text-xl font-black tracking-tight tabular-nums ${esIngreso ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                            {esIngreso ? '+' : '−'} S/ {parseFloat(mov.monto).toFixed(2)}
                                                        </p>
                                                        <div className="flex items-center gap-2">
                                                            {mov.editable !== false ? (
                                                                <Permitir permiso={"caja.editar_movimiento"}>
                                                                    <BotonIcono tono="editar" titulo="Editar movimiento"
                                                                        onClick={() => setSelectedMovimiento({ ...mov, id: mov.real_id as number })}
                                                                     icono={<Edit2 size={16} />} />
                                                                </Permitir>
                                                            ) : (mov.origen_tipo === 'pago' || mov.origen_tipo === 'venta') && (
                                                                <>
                                                                    <Permitir permiso={"cobros.corregir"}>
                                                                        <BotonIcono tono="editar" titulo="Corregir lo que se le cobró" onClick={() => setCobroACorregir(cobro)} icono={<Undo2 size={16} />} />
                                                                    </Permitir>
                                                                    <Permitir permiso={"cobros.cambiar_metodo"}>
                                                                        <BotonIcono tono="stock" titulo="Cambiar el medio de pago" onClick={() => setCobroCambioPago(cobro)} icono={<CreditCard size={16} />} />
                                                                    </Permitir>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {abierto && mov.correcciones && (
                                                    <div className="px-4 pb-4">
                                                        <div className="rounded-xl border border-violet-100 bg-violet-50/40 divide-y divide-violet-100">
                                                            {mov.correcciones.map((c) => (
                                                                <div key={c.id} className="px-4 py-3">
                                                                    <div className="flex items-center justify-between gap-3">
                                                                        <span className="text-xs font-bold text-violet-700">{c.hora} · {c.usuario}</span>
                                                                        <span className={`text-sm font-black ${c.delta < 0 ? 'text-rose-600' : c.delta > 0 ? 'text-emerald-600' : 'text-gray-500'}`}>
                                                                            {c.delta === 0 ? 'sin cambio de dinero' : `${c.delta > 0 ? '+' : '−'} S/ ${Math.abs(c.delta).toFixed(2)}`}
                                                                            {c.medio_pago_delta ? ` · ${c.medio_pago_delta}` : ''}
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-sm font-semibold text-violet-900/80 mt-1">
                                                                        {c.detalle.map((d) => (
                                                                            d.accion === 'agregar'
                                                                                ? `+${d.cantidad_despues} ${d.nombre}`
                                                                                : d.cantidad_despues === 0
                                                                                    ? `−${d.nombre}`
                                                                                    : `${d.nombre}: ${d.cantidad_antes}→${d.cantidad_despues}`
                                                                        )).join(' · ')}
                                                                    </p>
                                                                    <p className="text-xs font-medium text-gray-500 italic mt-0.5">«{c.motivo}»</p>
                                                                    <p className="text-xs font-bold text-gray-500 mt-1">
                                                                        S/ {c.monto_antes.toFixed(2)} → S/ {c.monto_despues.toFixed(2)}
                                                                    </p>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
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

                {/* Panel derecho: cómo se reparte el dinero */}
                <div className="space-y-6">
                    <div className="bg-white rounded-[2rem] p-8 border border-emerald-100 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-11 h-11 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 border border-emerald-100">
                                <PieChart size={22} />
                            </div>
                            <h4 className="text-xl font-black text-emerald-950 tracking-tight">Desglose de pago</h4>
                        </div>

                        <div className="space-y-6">
                            {/* Efectivo */}
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 overflow-hidden transition-all duration-300 hover:shadow-md hover:border-emerald-300">
                                <div className="flex items-center justify-between px-5 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100">
                                            <Coins size={16} />
                                        </div>
                                        <span className="text-sm font-bold text-emerald-900">Efectivo cobrado</span>
                                    </div>
                                    <span className="text-base font-black text-emerald-900 tabular-nums">
                                        S/ {(resumen?.desglose.efectivo ?? 0).toFixed(2)}
                                    </span>
                                </div>

                                {(resumen?.desglose.egresos_efectivo ?? 0) > 0 && (
                                    <div className="flex items-center justify-between px-5 py-4 bg-rose-50/50 border-t border-rose-100">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-rose-500 border border-rose-100">
                                                <TrendingDown size={16} />
                                            </div>
                                            <span className="text-sm font-bold text-rose-700">Gastos en efectivo</span>
                                        </div>
                                        <span className="text-base font-black text-rose-600 tabular-nums">
                                            − S/ {(resumen?.desglose.egresos_efectivo ?? 0).toFixed(2)}
                                        </span>
                                    </div>
                                )}

                                <div className="flex items-center justify-between px-5 py-4 bg-emerald-50 border-t border-emerald-100">
                                    <span className="text-sm font-black text-emerald-900">Efectivo neto</span>
                                    <span className="text-lg font-black text-emerald-700 tabular-nums">
                                        S/ {(resumen?.desglose.efectivo_neto ?? resumen?.desglose.efectivo ?? 0).toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            {/* Yape */}
                            <div className="rounded-2xl border border-violet-200 bg-violet-50/30 overflow-hidden transition-all duration-300 hover:shadow-md hover:border-violet-300">
                                <div className="flex items-center justify-between px-5 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-violet-50 flex items-center justify-center text-violet-600 border border-violet-100">
                                            <CreditCard size={16} />
                                        </div>
                                        <span className="text-sm font-bold text-violet-900">Yape / Digital</span>
                                    </div>
                                    <span className="text-base font-black text-violet-900 tabular-nums">
                                        S/ {(resumen?.desglose.digital ?? 0).toFixed(2)}
                                    </span>
                                </div>

                                {(resumen?.yape_detalle?.length ?? 0) > 0 && (
                                    <>
                                        <button
                                            onClick={() => setShowYapeDetalle((v) => !v)}
                                            className="w-full flex items-center justify-between px-5 py-3 bg-violet-50 border-t border-violet-100 hover:bg-violet-100 transition-colors"
                                        >
                                            <span className="text-xs font-bold text-violet-700">
                                                {showYapeDetalle ? 'Ocultar' : 'Ver'} {resumen?.yape_detalle?.length} pago{(resumen?.yape_detalle?.length ?? 0) !== 1 ? 's' : ''} para verificar
                                            </span>
                                            {showYapeDetalle ? <ChevronUp size={16} className="text-violet-500" /> : <ChevronDown size={16} className="text-violet-500" />}
                                        </button>

                                        {showYapeDetalle && (
                                            <div className="border-t border-violet-100 divide-y divide-violet-50">
                                                {resumen?.yape_detalle?.map((y, i) => (
                                                    <div key={i} className="flex items-center justify-between px-5 py-3 hover:bg-violet-50/50 transition-colors">
                                                        <div>
                                                            <p className="text-sm font-bold text-violet-900">{y.cliente}</p>
                                                            <p className="text-xs font-semibold text-violet-500 mt-0.5">{y.hora}</p>
                                                        </div>
                                                        <span className="text-sm font-black text-violet-700 tabular-nums">S/ {y.monto.toFixed(2)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="pt-6 border-t border-emerald-100 flex items-center justify-between">
                                <span className="text-sm font-bold text-emerald-900/70">Total vendido en el turno</span>
                                <span className="text-2xl font-black text-emerald-700 tracking-tight tabular-nums">
                                    S/ {totalVentas.toFixed(2)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

/**
 * Colores literales por tono (Tailwind no ve clases armadas en tiempo de ejecución).
 * Cada tarjeta lleva una franja y un degradado suave de su color, y al pasar el
 * cursor se eleva y el ícono crece: así se sabe que es interactiva y qué mide.
 */
const ESTILO_TARJETA: Record<string, { fondo: string; borde: string; franja: string; icono: string; valor: string; sombra: string }> = {
    crear: {
        fondo: 'bg-gradient-to-br from-emerald-50 via-white to-white', borde: 'border-emerald-200 hover:border-emerald-400',
        franja: 'bg-emerald-500', icono: 'bg-emerald-100 text-emerald-700', valor: 'text-emerald-800', sombra: 'hover:shadow-emerald-900/10',
    },
    historial: {
        fondo: 'bg-gradient-to-br from-violet-50 via-white to-white', borde: 'border-violet-200 hover:border-violet-400',
        franja: 'bg-violet-500', icono: 'bg-violet-100 text-violet-700', valor: 'text-violet-800', sombra: 'hover:shadow-violet-900/10',
    },
    eliminar: {
        fondo: 'bg-gradient-to-br from-rose-50 via-white to-white', borde: 'border-rose-200 hover:border-rose-400',
        franja: 'bg-rose-500', icono: 'bg-rose-100 text-rose-700', valor: 'text-rose-800', sombra: 'hover:shadow-rose-900/10',
    },
    stock: {
        fondo: 'bg-gradient-to-br from-sky-50 via-white to-white', borde: 'border-sky-200 hover:border-sky-400',
        franja: 'bg-sky-500', icono: 'bg-sky-100 text-sky-700', valor: 'text-sky-800', sombra: 'hover:shadow-sky-900/10',
    },
};

/** Indicador del resumen: misma estructura en las cuatro para que se lean de un vistazo. */
const TarjetaDato = ({ tono, icono, etiqueta, valor, nota, destacada = false }: {
    destacada?: boolean;
    tono: Tono;
    icono: React.ReactNode;
    etiqueta: string;
    valor: string;
    nota: string;
}) => {
    const e = ESTILO_TARJETA[tono] ?? ESTILO_TARJETA.crear;
    return (
        <div className={cx(
            'group relative overflow-hidden rounded-2xl p-5 border shadow-sm cursor-default',
            'transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-xl',
            e.fondo, e.borde, e.sombra,
            destacada && 'ring-4 ring-emerald-100',
        )}>
            <span className={cx('absolute inset-x-0 top-0 h-1 origin-left scale-x-50 group-hover:scale-x-100 transition-transform duration-500', e.franja)} />
            <div className="flex items-center gap-3 mb-3">
                <div className={cx('w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6', e.icono)}>
                    {icono}
                </div>
                <p className="text-sm font-bold text-gray-600">{etiqueta}</p>
            </div>
            <p className={cx('text-2xl font-black tracking-tight tabular-nums', e.valor)}>{valor}</p>
            <p className="text-xs font-medium text-gray-500 mt-1">{nota}</p>
        </div>
    );
};
/** El medio de pago siempre con el mismo color: efectivo verde, Yape violeta, mixto azul. */
const InsigniaPago = ({ medio }: { medio: string }) => {
    const m = (medio || '').toLowerCase();
    if (m === 'efectivo') return <Insignia tono="crear" tamano="sm">Efectivo</Insignia>;
    if (m === 'yape') return <Insignia tono="historial" tamano="sm">Yape</Insignia>;
    if (m === 'mixto') return <Insignia tono="stock" tamano="sm">Mixto</Insignia>;
    return <Insignia tono="neutro" tamano="sm">{medio || '—'}</Insignia>;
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
