import React, { useState, useRef } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { Boton, Insignia, cx } from '../../ui';
import { usePermissions } from '../../hooks/usePermissions';
import { useConfirmarOperacion } from '../../context/ConfirmacionOperativaContext';
import { CreditCard, Smartphone, Banknote, X, CheckCircle2, Loader2, KeyRound, User, Users, Trash2, Plus, AlertCircle, Package, Zap, Receipt, Coins, ShoppingBag } from 'lucide-react';
import TicketPago from './TicketPago';
import DevolucionModal from './DevolucionModal';
import { coincideDesglose } from './caja/importes';


interface Consumo {
    id: number;
    producto?: { nombre: string };
    servicio?: { nombre: string };
    cantidad: number;
    precio_unitario: string;
    subtotal: string;
    descripcion?: string;
    estado?: string;
}

interface Visita {
    id: number;
    cliente: {
        id: number;
        nombre: string;
        dni: string;
    };
    llaves: Array<{
        id: number;
        numero: number;
        estado: string;
    }>;
    llaves_devueltas?: Array<{
        id: number;
        numero: number;
        estado: string;
    }>;
    cantidad_adultos: number;
    cantidad_ninos: number;
    adultos_salidos?: number;
    ninos_salidos?: number;
    adultos_presentes?: number;
    ninos_presentes?: number;
    total_personas?: number;
    fecha_entrada?: string;
    estado?: string;
    consumos?: Consumo[];
    consumos_sum_subtotal?: string | number;
    pagos_sum_monto_total?: string | number;
    consumos_pendientes_count?: number;
}

interface AlquilerActivo {
    id: number;
    producto: { nombre: string };
    cantidad: number;
}

interface CobroModalProps {
    visita: Visita;
    onClose: () => void;
    onSuccess: () => void;
}

const CobroModal = ({ visita, onClose, onSuccess }: CobroModalProps) => {
    const { can } = usePermissions();
    const confirmarOperacion = useConfirmarOperacion();
    const [loading, setLoading] = useState(false);
    const [pagoEnDuda, setPagoEnDuda] = useState(false);
    const [solicitudIniciada, setSolicitudIniciada] = useState(false);
    const uuidPago = useRef(crypto.randomUUID());
    const pagoConfirmado = useRef<any>(null);
    const solicitudPago = useRef<any>(null);
    const comprobarPago = async () => {
        setLoading(true);
        try {
            const res = await api.get('/sesion/operacion', { params: { uuid: uuidPago.current } });
            if (res.data.registrado) pagoConfirmado.current = res.data.pago;
            setPagoEnDuda(false);
            alert(res.data.registrado ? 'El cobro está confirmado. Puedes continuar con el cierre sin cobrar otra vez.' : 'No aparece registrado todavía. Si decides reintentar se utilizará el mismo identificador y el mismo importe.');
        } catch { alert('No se pudo comprobar el resultado. Conserva el formulario.'); }
        finally { setLoading(false); }
    };
    const [fetching, setFetching] = useState(true);

    const [visitaState, setVisitaState] = useState<Visita>(visita);

    // Estado del Formulario
    const [medioPago, setMedioPago] = useState<'efectivo' | 'yape' | 'cobro_habitacion' | 'mixto'>('efectivo');
    const [consumos, setConsumos] = useState<Consumo[]>([]);
    const [montoTotal, setMontoTotal] = useState(0);
    const [montoEfectivo, setMontoEfectivo] = useState<string>('');
    const [montoYape, setMontoYape] = useState<string>('');
    const [pagoRealizado, setPagoRealizado] = useState<any>(null);
    const [alquileresActivos, setAlquileresActivos] = useState<AlquilerActivo[]>([]);
    const [selectedAlquiler, setSelectedAlquiler] = useState<AlquilerActivo | null>(null);
    const [llavesDevueltas, setLlavesDevueltas] = useState<number[]>([]);
    const [montoRecibido, setMontoRecibido] = useState<string>('');

    const [showMultaForm, setShowMultaForm] = useState(false);
    const [multaData, setMultaData] = useState({ monto: '', descripcion: '' });
    const [multaLoading, setMultaLoading] = useState(false);

    const [llavePerdidaPrompt, setLlavePerdidaPrompt] = useState<number | null>(null);
    const [llavePerdidaMonto, setLlavePerdidaMonto] = useState('20.00');

    // Calcular Vuelto
    const cashToBePaid = medioPago === 'efectivo' ? montoTotal : (parseFloat(montoEfectivo) || 0);
    const vuelto = montoRecibido ? parseFloat(montoRecibido) - cashToBePaid : 0;

    const llavesDevueltasPrevias = Array.from(
        new Map((visitaState.llaves_devueltas || []).map((l) => [l.id, l])).values()
    ).sort((a, b) => a.numero - b.numero);
    const llavesResueltasActuales =
        llavesDevueltas.length + visitaState.llaves.filter((l) => l.estado === 'perdido').length;
    const totalIngresados =
        visitaState.total_personas ?? (visitaState.cantidad_adultos + visitaState.cantidad_ninos);
    const presentesAhora =
        (visitaState.adultos_presentes ?? visitaState.cantidad_adultos) +
        (visitaState.ninos_presentes ?? visitaState.cantidad_ninos);
    const salidosAntes = Math.max(
        0,
        ((visitaState.adultos_salidos ?? 0) + (visitaState.ninos_salidos ?? 0)) ||
            (totalIngresados - presentesAhora)
    );

    const cargarDatos = async () => {
        try {
            const [consumosResult, alquileresResult] = await Promise.allSettled([
                api.get(`/visitas/${visitaState.id}/consumos`),
                api.get(`/visitas/${visitaState.id}/alquileres/activos`)
            ]);

            const consumosData = consumosResult.status === 'fulfilled' ? consumosResult.value.data || [] : [];
            const alquileresData = alquileresResult.status === 'fulfilled' ? alquileresResult.value.data || [] : [];

            setConsumos(consumosData);
            setAlquileresActivos(alquileresData);

            // Calcular total deducido del saldo
            const totalConsumos = consumosData.reduce((acc: number, c: any) => {
                const sub = parseFloat(c.subtotal) || 0;
                return acc + sub;
            }, 0);

            const totalPagado = parseFloat(visitaState.pagos_sum_monto_total?.toString() || "0") || 0;
            const totalFinal = totalConsumos > 0 ? totalConsumos : (parseFloat(visitaState.consumos_sum_subtotal?.toString() || "0") || 0);
            const saldo = Math.max(0, totalFinal - totalPagado);
            setMontoTotal(Math.round(saldo * 100) / 100);
        } catch (error) {
            console.error('Error al cargar datos:', error);
        } finally {
            setFetching(false);
        }
    };

    React.useEffect(() => {
        cargarDatos();
    }, [visita.id]);

    React.useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !selectedAlquiler && !pagoRealizado && !loading) {
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [selectedAlquiler, pagoRealizado, loading, onClose]);

    const handleRegistrarMulta = async () => {
        if (!multaData.monto || !multaData.descripcion) {
            alert('Debe completar monto y descripción');
            return;
        }

        setMultaLoading(true);
        try {
            await api.post('/consumos/multa', {
                visita_id: visitaState.id,
                monto: parseFloat(multaData.monto),
                descripcion: multaData.descripcion
            });
            setMultaData({ monto: '', descripcion: '' });
            setShowMultaForm(false);
            await cargarDatos();
            alert('Cargo registrado correctamente');
        } catch (error: any) {
            console.error('Error al registrar multa:', error);
            alert(error.response?.data?.message || 'Error al registrar multa');
        } finally {
            setMultaLoading(false);
        }
    };

    const puedeRetirarConsumo = (c: Consumo) =>
        c.estado === 'pendiente' ? can('consumos.retirar_pendiente') : can('consumos.anular_entregado');

    const handleEliminarConsumo = async (consumo: Consumo) => {
        const confirmacion = await confirmarOperacion({
            titulo: 'Anular consumo',
            descripcion: 'Se conservará el registro histórico. No se devuelve stock salvo que confirmes que el artículo regresó físicamente.',
            reposicion: Boolean(consumo.producto && consumo.estado !== 'pendiente'),
        });
        if (!confirmacion) return;
        setFetching(true);
        try {
            const res = await api.delete(`/consumos/${consumo.id}`, { data: confirmacion });
            if (res.data?.visita) {
                setVisitaState(res.data.visita);
            }
            await cargarDatos();
        } catch (error: any) {
            console.error('Error al eliminar consumo:', error);
            alert(error.response?.data?.message || 'Error al eliminar el registro');
        } finally {
            setFetching(false);
        }
    };

    const handleCondonarYFinalizar = async () => {
        const confirmacion = await confirmarOperacion({
            titulo: 'Condonar saldo y finalizar',
            descripcion: `Se finalizará la visita registrando una condonación autorizada de S/ ${montoTotal.toFixed(2)} (no se contabiliza como efectivo recibido).`,
        });
        if (!confirmacion) return;
        setLoading(true);
        try {
            await api.post(`/visitas/${visitaState.id}/finalizar`, {
                forzar: true,
                motivo: confirmacion.motivo,
            });
            onSuccess();
            onClose();
        } catch (error: any) {
            alert(error.response?.data?.message || 'No se pudo condonar el saldo.');
        } finally {
            setLoading(false);
        }
    };

    const confirmReportarLlavePerdida = async () => {
        if (!llavePerdidaPrompt) return;

        const precioMulta = parseFloat(llavePerdidaMonto);
        if (isNaN(precioMulta) || precioMulta < 0) {
            alert('Por favor, ingrese un monto numérico válido mayor o igual a cero.');
            return;
        }

        setLoading(true);
        try {
            const res = await api.post(`/visitas/${visitaState.id}/llaves/${llavePerdidaPrompt}/perdida`, {
                precio_multa: (precioMulta).toFixed(2)
            });
            setVisitaState(res.data.visita); // ACTUALIZAMOS EL ESTADO LOCAL
            await cargarDatos();
            setLlavePerdidaPrompt(null);
            // alert('Llave reportada como perdida y multa aplicada.'); // Optional: remove alert for smoother UX
        } catch (error: any) {
            console.error('Error al reportar llave perdida:', error);
            alert(error.response?.data?.message || 'Error al procesar la solicitud');
        } finally {
            setLoading(false);
        }
    };

    const isPaymentValid = () => {
        if (montoTotal <= 0) return true;

        const valorRecibido = parseFloat(montoRecibido) || 0;

        if (medioPago === 'efectivo') {
            return valorRecibido >= montoTotal;
        }
        if (medioPago === 'yape') {
            return valorRecibido >= montoTotal;
        }
        if (medioPago === 'mixto') {
            return coincideDesglose(montoTotal, montoEfectivo || '0', montoYape || '0');
        }
        return false;
    };

    const procesarPago = async (tipo: 'completo' | 'parcial', e?: React.FormEvent) => {
        if (e) e.preventDefault();

        if (pagoEnDuda) return;
        if (!isPaymentValid()) {
            if (medioPago === 'mixto') {
                alert('La suma de efectivo y yape debe coincidir con el total a cobrar');
            } else {
                alert('El monto recibido es insuficiente o no ha sido ingresado');
            }
            return;
        }

        setLoading(true);
        const isOffline = !navigator.onLine;

        try {
            let pagoParaTicket = pagoConfirmado.current;

            if (isOffline) throw new Error('Se necesita conexión al servidor para cobrar.');
            {
                // Proceso ONLINE normal
                if (montoTotal > 0 && !pagoConfirmado.current) {
                    solicitudPago.current ??= {
                        uuid: uuidPago.current,
                        cliente_id: visita.cliente.id,
                        visita_id: visita.id,
                        monto_total: montoTotal,
                        medio_pago: medioPago,
                        monto_efectivo: medioPago === 'mixto' ? Number(montoEfectivo || '0') : null,
                        monto_yape: medioPago === 'mixto' ? Number(montoYape || '0') : null,
                    };
                    setSolicitudIniciada(true);
                    const pagoRes = await api.post('/pagos', solicitudPago.current);
                    pagoParaTicket = pagoRes.data.pago;
                    pagoConfirmado.current = pagoParaTicket;
                }

                if (tipo === 'completo') {
                    await api.post(`/visitas/${visitaState.id}/finalizar`);
                    setPagoRealizado(pagoParaTicket || {
                        id: 'N/A',
                        monto_total: 0,
                        medio_pago: 'efectivo',
                        created_at: new Date().toISOString()
                    });
                } else {
                    if (pagoParaTicket) {
                        alert('Pago adelantado registrado correctamente.');
                    }
                    onSuccess();
                    onClose();
                }
            }

        } catch (error: any) {
            if (solicitudPago.current && (!error.response || error.response.status >= 500)) setPagoEnDuda(true);
            else if (!pagoConfirmado.current) { solicitudPago.current = null; setSolicitudIniciada(false); }
            const errorMsg = error.response?.data?.message || error.message || 'Error desconocido al procesar la operación.';
            alert(`Error: ${errorMsg}`);
        } finally {
            setLoading(false);
        }
    };

    const cambiarMedioPago = (nuevo: 'efectivo' | 'yape' | 'mixto') => {
        if (solicitudIniciada) return;
        setMedioPago(nuevo);
        if (nuevo === 'yape' && montoTotal > 0) {
            setMontoRecibido(montoTotal.toFixed(2));
        } else if (nuevo === 'mixto' && montoTotal > 0 && !montoEfectivo && !montoYape) {
            const mitad = Math.floor(montoTotal / 2);
            setMontoEfectivo(mitad > 0 ? mitad.toFixed(2) : '');
            setMontoYape((montoTotal - mitad).toFixed(2));
        }
    };

    const handleCambioEfectivoMixto = (valor: string) => {
        setMontoEfectivo(valor);
        const num = parseFloat(valor);
        if (!Number.isNaN(num) && num >= 0 && num <= montoTotal) {
            setMontoYape((montoTotal - num).toFixed(2));
        } else if (valor === '') {
            setMontoYape(montoTotal > 0 ? montoTotal.toFixed(2) : '');
        }
    };

    const handleCambioYapeMixto = (valor: string) => {
        setMontoYape(valor);
        const num = parseFloat(valor);
        if (!Number.isNaN(num) && num >= 0 && num <= montoTotal) {
            setMontoEfectivo((montoTotal - num).toFixed(2));
        } else if (valor === '') {
            setMontoEfectivo(montoTotal > 0 ? montoTotal.toFixed(2) : '');
        }
    };

    const llavesEnUso = visitaState.llaves.filter((l) => l.estado !== 'perdido');
    const todasLasLlavesRecibidas = llavesResueltasActuales === visitaState.llaves.length;
    const totalConsumido = consumos.reduce((acc, c) => acc + (parseFloat(c.subtotal) || 0), 0);
    const adelantoPagado = parseFloat(visitaState.pagos_sum_monto_total?.toString() || '0') || 0;

    const motivoBloqueoFinalizar = !todasLasLlavesRecibidas
        ? 'Paso 1: marca las llaves recibidas para continuar'
        : alquileresActivos.length > 0
          ? 'Paso 1: registra la devolución de las prendas alquiladas'
          : !isPaymentValid()
            ? medioPago === 'mixto'
                ? `Efectivo + Yape debe sumar S/ ${montoTotal.toFixed(2)}`
                : 'Paso 2: elige un billete o ingresa el monto recibido'
            : null;

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in" onClick={onClose}>
            <div className="bg-white max-w-5xl w-full rounded-[2rem] border border-emerald-100 shadow-2xl overflow-hidden animate-zoom-in flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()}>

                {/* Cabecera limpia y unificada */}
                <header className="px-5 py-4 border-b border-emerald-100 flex justify-between items-center bg-emerald-50/40 shrink-0">
                    <div className="flex gap-3.5 items-center min-w-0">
                        <div className="w-11 h-11 shrink-0 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shadow-sm">
                            <Receipt size={20} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-lg sm:text-xl font-black text-emerald-950 tracking-tight leading-tight">
                                    Liquidar Cuenta
                                </h2>
                                <span className="text-gray-300 hidden sm:inline">•</span>
                                <span className="text-sm font-extrabold text-emerald-800 truncate max-w-[260px]">
                                    {visitaState.cliente.nombre}
                                </span>
                                {visitaState.cliente.dni && (
                                    <span className="text-[11px] font-bold text-gray-500 tabular-nums">
                                        (DNI {visitaState.cliente.dni})
                                    </span>
                                )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {visitaState.llaves.length > 0 ? (
                                    <Insignia
                                        tono={todasLasLlavesRecibidas ? 'crear' : 'neutro'}
                                        tamano="sm"
                                        icono={<KeyRound size={11} aria-hidden="true" />}
                                    >
                                        {visitaState.llaves.length > 1 ? 'Llaves N° ' : 'Llave N° '}
                                        {visitaState.llaves.map(ll => ll.numero).sort((a, b) => a - b).join(', ')}
                                    </Insignia>
                                ) : llavesDevueltasPrevias.length > 0 ? (
                                    <Insignia
                                        tono="crear"
                                        tamano="sm"
                                        icono={<CheckCircle2 size={11} aria-hidden="true" />}
                                    >
                                        {llavesDevueltasPrevias.length > 1 ? 'Llaves ya devueltas N° ' : 'Llave ya devuelta N° '}
                                        {llavesDevueltasPrevias.map(ll => ll.numero).join(', ')}
                                    </Insignia>
                                ) : (
                                    <Insignia tono="neutro" tamano="sm">Sin llave asignada</Insignia>
                                )}
                                {visitaState.llaves.length > 0 && llavesDevueltasPrevias.length > 0 && (
                                    <Insignia tono="crear" tamano="sm">
                                        Devuelta antes: N° {llavesDevueltasPrevias.map(ll => ll.numero).join(', ')}
                                    </Insignia>
                                )}
                                {salidosAntes > 0 && (
                                    <Insignia
                                        tono="stock"
                                        tamano="sm"
                                        icono={<Users size={11} aria-hidden="true" />}
                                    >
                                        Grupo de {totalIngresados} · {salidosAntes} {salidosAntes === 1 ? 'salió' : 'salieron'} antes · Salen ahora: {presentesAhora}
                                    </Insignia>
                                )}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar"
                        className="w-9 h-9 shrink-0 flex items-center justify-center bg-white border border-emerald-200 hover:bg-rose-50 hover:border-rose-200 rounded-xl text-gray-400 hover:text-rose-600 transition-colors active:scale-95"
                    >
                        <X size={18} />
                    </button>
                </header>

                <div className="flex-1 overflow-hidden flex flex-col lg:flex-row min-h-0">

                    {/* ═══ COLUMNA 1: DETALLE DE CONSUMOS ═══ */}
                    <div className="flex-1 min-w-0 overflow-y-auto p-5 custom-scrollbar bg-white lg:border-r border-emerald-100">
                        <section className="space-y-3">
                            <div className="flex justify-between items-center">
                                <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-1.5">
                                    <ShoppingBag size={13} className="text-emerald-600" aria-hidden="true" />
                                    Detalle de consumos ({consumos.length})
                                </h3>
                                {adelantoPagado > 0 && (
                                    <Insignia tamano="sm" tono="crear">
                                        Adelanto: S/ {adelantoPagado.toFixed(2)}
                                    </Insignia>
                                )}
                            </div>

                            <div className="bg-emerald-50/25 rounded-2xl border border-emerald-100 overflow-hidden">
                                {fetching ? (
                                    <div className="p-8 flex flex-col items-center gap-2">
                                        <Loader2 className="animate-spin text-emerald-600" size={20} />
                                        <p className="text-[10px] uppercase font-black text-gray-400 tracking-widest">Cargando cuenta...</p>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-emerald-100/80">
                                        {consumos.length > 0 ? (
                                            consumos.map((c: Consumo) => {
                                                const nombreItem = c.producto?.nombre || c.servicio?.nombre || c.descripcion || '';
                                                const esEntrada = ['Entrada Adulto', 'Entrada Niño'].includes(c.servicio?.nombre || '');
                                                const esMulta = nombreItem.toLowerCase().includes('multa') || (!c.producto && !c.servicio);
                                                const esProducto = Boolean(c.producto);

                                                const chipClase = esMulta
                                                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                                                    : 'bg-white border-emerald-100 text-emerald-700';

                                                return (
                                                    <div key={c.id} className="px-3.5 py-3 flex justify-between items-center gap-3 hover:bg-white transition-colors">
                                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                            <span className={cx('w-8 h-8 rounded-xl border flex items-center justify-center shrink-0', chipClase)}>
                                                                {esEntrada ? <User size={14} /> : esMulta ? <AlertCircle size={14} /> : esProducto ? <Package size={14} /> : <Zap size={14} />}
                                                            </span>
                                                            <div className="min-w-0 flex-1">
                                                                <p className="text-xs font-black truncate text-emerald-950">
                                                                    {nombreItem}
                                                                </p>
                                                                <p className="text-[11px] font-semibold mt-0.5 text-gray-500 tabular-nums">
                                                                    {c.cantidad} × S/ {parseFloat(c.precio_unitario || '0').toFixed(2)}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2.5 shrink-0">
                                                            <span className={cx('text-xs font-black tabular-nums', esMulta ? 'text-rose-700' : 'text-emerald-950')}>
                                                                S/ {parseFloat(c.subtotal || '0').toFixed(2)}
                                                            </span>
                                                            {!esEntrada && puedeRetirarConsumo(c) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleEliminarConsumo(c)}
                                                                    disabled={fetching}
                                                                    className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 transition-colors active:scale-90 disabled:opacity-50"
                                                                    title="Anular consumo"
                                                                >
                                                                    <Trash2 size={14} strokeWidth={2.2} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        ) : (
                                            <div className="p-8 text-center">
                                                <p className="text-xs font-bold text-gray-400">Sin cargos registrados</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {adelantoPagado > 0 && totalConsumido > 0 && (
                                <div className="rounded-xl bg-gray-50 border border-gray-200 px-3.5 py-2.5 space-y-1 text-xs">
                                    <div className="flex justify-between text-gray-500 font-semibold">
                                        <span>Total consumido</span>
                                        <span className="tabular-nums">S/ {totalConsumido.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-emerald-700 font-bold">
                                        <span>Pagado por adelantado</span>
                                        <span className="tabular-nums">− S/ {adelantoPagado.toFixed(2)}</span>
                                    </div>
                                </div>
                            )}
                        </section>
                    </div>

                    {/* ═══ COLUMNA 2: PASO 1 — RECOJO DE LLAVES Y PRENDAS ═══ */}
                    <div className="w-full lg:w-[330px] bg-gray-50/50 p-5 flex flex-col justify-between gap-5 lg:border-r border-emerald-100 overflow-y-auto custom-scrollbar">
                        <div className="space-y-5">
                            {/* PASO 1: LLAVES */}
                            <div className="space-y-2.5">
                                <div className="flex justify-between items-center">
                                    <label className="text-[10px] font-black text-emerald-900 uppercase tracking-widest flex items-center gap-1.5">
                                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black inline-flex items-center justify-center">
                                            1
                                        </span>
                                        Recibir Llaves
                                    </label>

                                    <div className="flex items-center gap-1.5">
                                        {llavesEnUso.length > 1 && llavesDevueltas.length < llavesEnUso.length && (
                                            <button
                                                type="button"
                                                onClick={() => setLlavesDevueltas(llavesEnUso.map((l) => l.id))}
                                                className="text-[10px] font-black text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg transition-colors"
                                            >
                                                Marcar todas
                                            </button>
                                        )}
                                        {visitaState.llaves.length > 0 && (
                                            <Insignia
                                                tono={todasLasLlavesRecibidas ? 'crear' : 'neutro'}
                                                tamano="sm"
                                                clase="tabular-nums"
                                            >
                                                {llavesResueltasActuales}/{visitaState.llaves.length}
                                            </Insignia>
                                        )}
                                    </div>
                                </div>

                                {visitaState.llaves.length === 0 ? (
                                    <div className="p-3.5 bg-white rounded-2xl border border-emerald-200/80 flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                                            <CheckCircle2 size={17} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-black text-emerald-950">
                                                {llavesDevueltasPrevias.length > 0
                                                    ? 'Llaves ya entregadas'
                                                    : 'Sin llaves por recoger'}
                                            </p>
                                            {llavesDevueltasPrevias.length > 0 && (
                                                <p className="text-[11px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                                                    Recibidas antes: N° {llavesDevueltasPrevias.map((l) => l.numero).join(', ')}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {!todasLasLlavesRecibidas && (
                                            <p className="text-[11px] font-semibold text-gray-500">
                                                Toca cada llave cuando el cliente te la entregue:
                                            </p>
                                        )}

                                        <div className="space-y-2">
                                            {visitaState.llaves.map((ll) => {
                                                const isReturned = llavesDevueltas.includes(ll.id);
                                                const isPerdida = ll.estado === 'perdido';

                                                return (
                                                    <div key={ll.id} className="space-y-1.5">
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                disabled={isPerdida}
                                                                aria-pressed={isReturned}
                                                                onClick={() =>
                                                                    setLlavesDevueltas((prev) =>
                                                                        isReturned
                                                                            ? prev.filter((id) => id !== ll.id)
                                                                            : [...prev, ll.id]
                                                                    )
                                                                }
                                                                className={cx(
                                                                    'flex-1 h-12 px-3.5 rounded-xl border-2 transition-all flex items-center justify-between active:scale-[0.98]',
                                                                    isPerdida
                                                                        ? 'bg-rose-50/70 text-rose-600 border-rose-200 cursor-not-allowed'
                                                                        : isReturned
                                                                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                                          : 'bg-white text-emerald-950 border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50/40 shadow-sm'
                                                                )}
                                                            >
                                                                <span className="flex items-center gap-2.5">
                                                                    <span
                                                                        className={cx(
                                                                            'w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors',
                                                                            isPerdida
                                                                                ? 'border-rose-300 bg-rose-100 text-rose-600'
                                                                                : isReturned
                                                                                  ? 'border-white bg-white text-emerald-600'
                                                                                  : 'border-gray-300 bg-gray-50'
                                                                        )}
                                                                    >
                                                                        {isReturned && <CheckCircle2 size={13} strokeWidth={3} />}
                                                                    </span>
                                                                    <span className="text-sm font-black tabular-nums">
                                                                        Llave N° {ll.numero}
                                                                    </span>
                                                                </span>

                                                                <span
                                                                    className={cx(
                                                                        'text-[10px] font-black uppercase tracking-wider',
                                                                        isPerdida
                                                                            ? 'text-rose-600'
                                                                            : isReturned
                                                                              ? 'text-emerald-100'
                                                                              : 'text-emerald-700'
                                                                    )}
                                                                >
                                                                    {isPerdida ? 'Perdida' : isReturned ? 'Recibida ✓' : 'Recibir'}
                                                                </span>
                                                            </button>

                                                            {!isPerdida && !isReturned && llavePerdidaPrompt !== ll.id && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setLlavePerdidaPrompt(ll.id);
                                                                        setLlavePerdidaMonto('20.00');
                                                                    }}
                                                                    title="Reportar llave perdida"
                                                                    className="h-12 px-2.5 rounded-xl border border-gray-200 bg-white text-[9px] font-bold uppercase tracking-wider text-gray-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors shrink-0"
                                                                >
                                                                    Perdió
                                                                </button>
                                                            )}
                                                        </div>

                                                        {llavePerdidaPrompt === ll.id && (
                                                            <div className="flex items-center gap-2 bg-rose-50 p-2 rounded-xl border border-rose-200 animate-fade-in">
                                                                <span className="text-[10px] font-black text-rose-700 uppercase pl-1">
                                                                    Multa S/
                                                                </span>
                                                                <input
                                                                    disabled={solicitudIniciada}
                                                                    type="number"
                                                                    step="0.5"
                                                                    value={llavePerdidaMonto}
                                                                    onChange={(e) => setLlavePerdidaMonto(e.target.value)}
                                                                    className="w-20 h-8 text-xs px-2 font-black text-center text-rose-700 bg-white border border-rose-200 rounded-lg focus:outline-none focus:border-rose-400 tabular-nums"
                                                                    autoFocus
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={confirmReportarLlavePerdida}
                                                                    disabled={loading}
                                                                    className="flex-1 h-8 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-black text-[10px] uppercase tracking-wider transition-colors disabled:opacity-50"
                                                                >
                                                                    Aplicar
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setLlavePerdidaPrompt(null)}
                                                                    className="h-8 px-2.5 bg-white text-gray-500 hover:text-rose-600 rounded-lg border border-gray-200 text-[10px] font-black transition-colors"
                                                                >
                                                                    Cancelar
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {llavesDevueltasPrevias.length > 0 && (
                                            <p className="text-[11px] font-bold text-emerald-700 pt-1">
                                                Entregadas antes: N° {llavesDevueltasPrevias.map((l) => l.numero).join(', ')}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Prendas / Alquileres Pendientes */}
                            {alquileresActivos.length > 0 && (
                                <div className="space-y-2 pt-3 border-t border-emerald-100">
                                    <label className="text-[10px] font-black text-rose-600 uppercase tracking-widest block">
                                        Prendas por devolver ({alquileresActivos.length})
                                    </label>
                                    <div className="space-y-2">
                                        {alquileresActivos.map((a) => (
                                            <div key={a.id} className="p-3 bg-white rounded-xl border border-rose-200 flex justify-between items-center gap-2">
                                                <p className="text-xs font-black text-emerald-950 truncate">
                                                    {a.cantidad} × {a.producto.nombre}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedAlquiler(a)}
                                                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 rounded-lg border border-rose-200 transition-all font-black text-[10px] uppercase tracking-wider whitespace-nowrap"
                                                >
                                                    Recibir
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Acción secundaria discreta: Reportar rotura (sin distraer en cobros normales) */}
                        {can('multas.modificar') && (
                            <div className="pt-3 border-t border-gray-200/80 space-y-2.5">
                                <button
                                    type="button"
                                    onClick={() => setShowMultaForm(!showMultaForm)}
                                    className={cx(
                                        'w-full h-10 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-2 transition-colors',
                                        showMultaForm
                                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                                            : 'bg-white text-gray-500 border-gray-200 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/50'
                                    )}
                                >
                                    <AlertCircle size={14} />
                                    {showMultaForm ? 'Cancelar cargo extra' : 'Agregar cargo por rotura o daño'}
                                </button>

                                {showMultaForm && (
                                    <div className="bg-white border border-rose-200 rounded-2xl p-3 space-y-2.5 animate-fade-in shadow-sm">
                                        <input
                                            type="text"
                                            className="w-full bg-gray-50 focus:bg-white border border-gray-200 focus:border-rose-400 rounded-xl py-2.5 px-3 text-emerald-950 font-bold text-xs outline-none"
                                            placeholder="¿Qué se dañó?"
                                            value={multaData.descripcion}
                                            onChange={(e) => setMultaData({ ...multaData, descripcion: e.target.value })}
                                        />
                                        <div className="flex gap-2">
                                            <input
                                                type="number"
                                                className="w-full bg-gray-50 focus:bg-white border border-gray-200 focus:border-rose-400 rounded-xl py-2.5 px-3 text-emerald-950 font-bold text-xs outline-none tabular-nums"
                                                placeholder="Monto S/"
                                                value={multaData.monto}
                                                onChange={(e) => setMultaData({ ...multaData, monto: e.target.value })}
                                            />
                                            <button
                                                type="button"
                                                onClick={handleRegistrarMulta}
                                                disabled={multaLoading}
                                                className="px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black text-[10px] uppercase tracking-wider"
                                            >
                                                {multaLoading ? <Loader2 className="animate-spin" size={14} /> : 'Sumar'}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* ═══ COLUMNA 3: PASO 2 — COBRO Y CIERRE ═══ */}
                    <div className="w-full lg:w-[370px] bg-emerald-50/30 p-5 flex flex-col justify-between border-t lg:border-t-0 border-emerald-100 overflow-y-auto custom-scrollbar">
                        <div className="space-y-4">
                            {/* Paso 2: Selector de Medio de Pago */}
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-emerald-900 uppercase tracking-widest flex items-center gap-1.5">
                                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black inline-flex items-center justify-center">
                                        2
                                    </span>
                                    Método de Pago
                                </label>
                                <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-emerald-100 shadow-sm">
                                    <SegmentedOption
                                        active={medioPago === 'efectivo'}
                                        onClick={() => cambiarMedioPago('efectivo')}
                                        icon={<Banknote size={15} />}
                                        label="Efectivo"
                                        color="emerald"
                                    />
                                    <SegmentedOption
                                        active={medioPago === 'yape'}
                                        onClick={() => cambiarMedioPago('yape')}
                                        icon={<Smartphone size={15} />}
                                        label="Yape/Plin"
                                        color="violet"
                                    />
                                    <SegmentedOption
                                        active={medioPago === 'mixto'}
                                        onClick={() => cambiarMedioPago('mixto')}
                                        icon={<CreditCard size={15} />}
                                        label="Mixto"
                                        color="sky"
                                    />
                                </div>
                            </div>

                            {/* Entradas de monto */}
                            {montoTotal > 0 && (
                                <div className="space-y-3">
                                    {medioPago === 'mixto' ? (
                                        <div className="grid grid-cols-2 gap-2.5 bg-white p-3.5 rounded-2xl border border-emerald-100">
                                            <div className="space-y-1">
                                                <label className="text-[10px] font-black text-emerald-700 uppercase tracking-wider flex items-center gap-1">
                                                    <Banknote size={12} /> Efectivo S/
                                                </label>
                                                <input
                                                    disabled={solicitudIniciada}
                                                    type="number"
                                                    step="0.01"
                                                    className="w-full bg-gray-50 focus:bg-white border border-emerald-200 focus:border-emerald-500 rounded-xl py-2.5 px-3 text-emerald-950 font-black text-sm outline-none tabular-nums transition-all"
                                                    placeholder="0.00"
                                                    value={montoEfectivo}
                                                    onChange={(e) => handleCambioEfectivoMixto(e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[10px] font-black text-violet-700 uppercase tracking-wider flex items-center gap-1">
                                                    <Smartphone size={12} /> Yape S/
                                                </label>
                                                <input
                                                    disabled={solicitudIniciada}
                                                    type="number"
                                                    step="0.01"
                                                    className="w-full bg-gray-50 focus:bg-white border border-violet-200 focus:border-violet-500 rounded-xl py-2.5 px-3 text-emerald-950 font-black text-sm outline-none tabular-nums transition-all"
                                                    placeholder="0.00"
                                                    value={montoYape}
                                                    onChange={(e) => handleCambioYapeMixto(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5 bg-white p-3.5 rounded-2xl border border-emerald-100 shadow-sm">
                                            <div className="flex items-center justify-between">
                                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-wider">
                                                    {medioPago === 'yape' ? 'Monto Yape / Plin' : 'Monto recibido'}
                                                </label>
                                                {montoRecibido && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setMontoRecibido('')}
                                                        aria-label="Limpiar monto"
                                                        className="text-[10px] font-bold text-gray-400 hover:text-rose-600 transition-colors"
                                                    >
                                                        Limpiar
                                                    </button>
                                                )}
                                            </div>

                                            {medioPago === 'efectivo' && (
                                                <div className="flex gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setMontoRecibido(montoTotal.toFixed(2))}
                                                        className={cx(
                                                            'px-2.5 h-9 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all active:scale-95 shrink-0',
                                                            Math.abs((parseFloat(montoRecibido) || 0) - montoTotal) < 0.01 && montoRecibido !== ''
                                                                ? 'bg-emerald-600 text-white border-emerald-600'
                                                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                                        )}
                                                    >
                                                        Exacto
                                                    </button>
                                                    {[10, 20, 50, 100].map((v) => {
                                                        const activo = Math.abs((parseFloat(montoRecibido) || 0) - v) < 0.01;
                                                        return (
                                                            <button
                                                                key={v}
                                                                type="button"
                                                                onClick={() => setMontoRecibido(v.toString())}
                                                                className={cx(
                                                                    'flex-1 h-9 rounded-xl text-xs font-black border transition-all active:scale-95 tabular-nums',
                                                                    activo
                                                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                                                        : 'bg-white text-emerald-950 border-gray-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                                                                )}
                                                            >
                                                                S/{v}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            <div className="relative">
                                                <span className={cx('absolute left-3.5 inset-y-0 flex items-center font-black text-base pointer-events-none', medioPago === 'yape' ? 'text-violet-600' : 'text-emerald-600')}>
                                                    S/
                                                </span>
                                                <input
                                                    disabled={solicitudIniciada}
                                                    type="number"
                                                    className={cx(
                                                        'w-full bg-gray-50/70 focus:bg-white border rounded-xl py-2.5 pl-9 pr-4 text-xl font-black text-emerald-950 outline-none tabular-nums transition-all focus:ring-4',
                                                        medioPago === 'yape'
                                                            ? 'border-violet-200 focus:border-violet-500 focus:ring-violet-500/10'
                                                            : 'border-emerald-200 focus:border-emerald-500 focus:ring-emerald-500/10'
                                                    )}
                                                    placeholder="0.00"
                                                    value={montoRecibido}
                                                    onChange={(e) => setMontoRecibido(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Vuelto / Estado del pago */}
                                    {medioPago !== 'mixto' && (() => {
                                        const recibidoNum = parseFloat(montoRecibido) || 0;
                                        const esExacto = Math.abs(vuelto) < 0.01 && recibidoNum > 0;
                                        const hayVuelto = vuelto > 0;
                                        const falta = vuelto < 0 && recibidoNum > 0;

                                        return (
                                            <div
                                                className={cx(
                                                    'px-4 py-3 rounded-2xl border flex justify-between items-center transition-colors',
                                                    esExacto
                                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                        : hayVuelto
                                                          ? medioPago === 'yape'
                                                              ? 'bg-violet-50 border-violet-200 text-violet-800'
                                                              : 'bg-sky-50 border-sky-200 text-sky-800'
                                                          : falta
                                                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                                                            : 'bg-white border-gray-200 text-gray-400'
                                                )}
                                            >
                                                <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                                                    {esExacto && <><CheckCircle2 size={14} /> Pago exacto</>}
                                                    {hayVuelto && (medioPago === 'yape'
                                                        ? <><CheckCircle2 size={14} /> Monto verificado</>
                                                        : <><Coins size={14} /> Vuelto a entregar</>)}
                                                    {falta && <><AlertCircle size={14} /> Falta cubrir</>}
                                                    {!esExacto && !hayVuelto && !falta && 'Vuelto'}
                                                </span>
                                                <span className="text-xl font-black tracking-tight tabular-nums">
                                                    S/ {Math.abs(vuelto).toFixed(2)}
                                                </span>
                                            </div>
                                        );
                                    })()}
                                </div>
                            )}
                        </div>

                        {/* TOTAL Y BOTÓN FINALIZAR */}
                        <div className="mt-5 space-y-3 pt-4 border-t border-emerald-200/80">
                            <div className="flex justify-between items-baseline px-1">
                                <span className="text-[11px] font-black text-gray-500 uppercase tracking-widest">
                                    Total a cobrar
                                </span>
                                <span className="text-3xl font-black text-emerald-950 tracking-tight leading-none tabular-nums">
                                    S/ {montoTotal.toFixed(2)}
                                </span>
                            </div>

                            {motivoBloqueoFinalizar && (
                                <p className="text-[11px] font-bold text-gray-500 text-center bg-white border border-emerald-100 rounded-xl px-3 py-2">
                                    {motivoBloqueoFinalizar}
                                </p>
                            )}

                            <div className="flex flex-col gap-2">
                                <button
                                    form="cobro-form"
                                    type="submit"
                                    disabled={
                                        pagoEnDuda ||
                                        loading ||
                                        alquileresActivos.length > 0 ||
                                        !todasLasLlavesRecibidas ||
                                        !isPaymentValid()
                                    }
                                    className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none text-white font-black rounded-2xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 active:scale-[0.98] text-sm uppercase tracking-widest"
                                >
                                    {loading ? (
                                        <Loader2 className="animate-spin" size={18} />
                                    ) : (
                                        <>
                                            <CheckCircle2 size={18} />
                                            <span>Finalizar y cobrar</span>
                                        </>
                                    )}
                                </button>

                                <div className="flex items-center justify-center gap-4 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => procesarPago('parcial')}
                                        disabled={pagoEnDuda || loading || montoTotal === 0 || !isPaymentValid()}
                                        className="text-sky-700 hover:text-sky-900 disabled:text-gray-300 font-extrabold py-1 text-[10px] uppercase tracking-wider transition-colors"
                                    >
                                        Registrar adelanto
                                    </button>

                                    {montoTotal > 0 && can('visitas.condonar_saldo') && (
                                        <button
                                            type="button"
                                            onClick={handleCondonarYFinalizar}
                                            disabled={pagoEnDuda || loading || alquileresActivos.length > 0 || !todasLasLlavesRecibidas}
                                            className="text-gray-500 hover:text-amber-700 disabled:text-gray-300 font-extrabold py-1 text-[10px] uppercase tracking-wider transition-colors"
                                        >
                                            Condonar saldo
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {pagoEnDuda && <div role="alert" className="p-4"><p>El resultado del cobro es incierto. Comprueba el servidor antes de volver a enviarlo.</p><Boton onClick={comprobarPago} disabled={loading}>Comprobar cobro en servidor</Boton></div>}
                <form id="cobro-form" onSubmit={(e) => procesarPago('completo', e)} className="hidden"></form>
            </div>

            {pagoRealizado && (
                <TicketPago
                    pago={pagoRealizado}
                    cliente={visita.cliente}
                    consumos={consumos}
                    llaves={visita.llaves}
                    onClose={onSuccess}
                />
            )}

            {selectedAlquiler && (
                <DevolucionModal
                    alquiler={selectedAlquiler}
                    onClose={() => setSelectedAlquiler(null)}
                    onSuccess={() => {
                        setSelectedAlquiler(null);
                        cargarDatos();
                    }}
                />
            )}
        </div>,
        document.body
    );
};

const SegmentedOption = ({ active, onClick, icon, label, color }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string, color: 'emerald' | 'sky' | 'violet' }) => {
    const colors = {
        emerald: active
            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
            : 'text-emerald-700 hover:bg-white/80',
        sky: active
            ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20'
            : 'text-sky-700 hover:bg-white/80',
        violet: active
            ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
            : 'text-violet-700 hover:bg-white/80',
    };

    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`flex-1 flex flex-col items-center justify-center py-3 rounded-xl transition-all duration-200 relative active:scale-95 ${colors[color]}`}
        >
            <div className={`mb-1 transition-transform duration-300 ${active ? 'scale-110' : 'opacity-80'}`}>
                {icon}
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
        </button>
    );
};

export default CobroModal;
