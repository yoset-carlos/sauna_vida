import React, { useState, useRef } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { Boton } from '../../ui';
import { usePermissions } from '../../hooks/usePermissions';
import { useConfirmarOperacion } from '../../context/ConfirmacionOperativaContext';
import { CreditCard, Smartphone, Banknote, X, CheckCircle2, Loader2, Key, User, Trash2, Plus, AlertCircle } from 'lucide-react';
import TicketPago from './TicketPago';
import DevolucionModal from './DevolucionModal';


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
    cantidad_adultos: number;
    cantidad_ninos: number;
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
            setMontoTotal(saldo);
        } catch (error) {
            console.error('Error al cargar datos:', error);
        } finally {
            setFetching(false);
        }
    };

    React.useEffect(() => {
        cargarDatos();
    }, [visita.id]);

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
            const efectivo = parseFloat(montoEfectivo) || 0;
            const yape = parseFloat(montoYape) || 0;
            return Math.abs(efectivo + yape - montoTotal) < 0.01;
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
                        monto_efectivo: medioPago === 'mixto' ? parseFloat(montoEfectivo) : null,
                        monto_yape: medioPago === 'mixto' ? parseFloat(montoYape) : null,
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

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in">
            <div className="bg-white max-w-5xl w-full rounded-[2.5rem] border border-emerald-100 shadow-[0_30px_100px_rgba(15,23,42,0.15)] overflow-hidden animate-slide-up flex flex-col max-h-[85vh]">

                {/* Header */}
                <div className="p-3 sm:p-4 border-b border-emerald-50 flex justify-between items-center bg-gray-50/50">
                    <div className="flex gap-5 items-center">
                        <div className="w-12 h-12 bg-emerald-700 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-700/20">
                            <Key size={22} />
                        </div>
                        <div>
                            <h2 className="text-xl sm:text-2xl font-black text-emerald-950 tracking-tight">Liquidar Cuenta</h2>
                            <p className="text-emerald-600 font-bold uppercase tracking-widest text-[9px] flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                {visitaState.llaves.length > 1 ? 'Llaves N° ' : 'Llave N° '}
                                {visitaState.llaves.map(ll => ll.numero).sort((a, b) => a - b).join(', ')}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-10 h-10 flex items-center justify-center hover:bg-emerald-100 rounded-xl text-emerald-300 hover:text-emerald-700 transition-colors">
                        <X size={24} />
                    </button>
                </div>

                <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">

                    {/* COLUMN 1: Items and Info */}
                    <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5 custom-scrollbar bg-white border-r border-emerald-50">
                        <div className="space-y-4">
                            {/* Client Header */}
                            <div className="flex items-center gap-3 p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100">
                                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-emerald-600 shadow-sm border border-emerald-100">
                                    <User size={18} />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-emerald-950 font-black text-base leading-none truncate">{visitaState.cliente.nombre}</p>
                                    <p className="text-emerald-500 text-[10px] font-black uppercase tracking-widest mt-1">DNI: {visitaState.cliente.dni}</p>
                                </div>
                            </div>

                            {/* Section: Account Summary */}
                            <section className="space-y-3">
                                <div className="flex justify-between items-center px-1">
                                    <h3 className="text-[10px] font-black text-emerald-900/40 uppercase tracking-[0.2em]">Consumos</h3>
                                </div>

                                <div className="bg-gray-50/50 rounded-2xl border border-emerald-100 overflow-hidden">
                                    {fetching ? (
                                        <div className="p-6 flex flex-col items-center gap-2">
                                            <Loader2 className="animate-spin text-emerald-600" size={20} />
                                            <p className="text-[9px] uppercase font-black text-emerald-900/40 tracking-widest">Cargando...</p>
                                        </div>
                                    ) : (
                                        <div className="divide-y divide-emerald-100">
                                            {consumos.length > 0 ? (
                                                consumos.map((c: Consumo) => {
                                                    const esEntrada = ['Entrada Adulto', 'Entrada Niño'].includes(c.servicio?.nombre || '');
                                                    return (
                                                        <div key={c.id} className="p-3 flex justify-between items-center hover:bg-white transition-colors group">
                                                            <div className="min-w-0 flex-1">
                                                                <p className={`text-xs font-black truncate ${esEntrada ? 'text-emerald-950' : 'text-emerald-700'}`}>
                                                                    {c.producto?.nombre || c.servicio?.nombre || c.descripcion}
                                                                </p>
                                                                <p className="text-sm font-bold mt-0.5 text-gray-400">
                                                                    {c.cantidad} x S/ {parseFloat(c.precio_unitario || "0").toFixed(2)}
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-3 shrink-0">
                                                                <div className="text-right">
                                                                    <span className={`text-xs font-black ${esEntrada ? 'text-emerald-950' : 'text-emerald-600'}`}>
                                                                        S/ {parseFloat(c.subtotal || "0").toFixed(2)}
                                                                    </span>
                                                                </div>
                                                                {!esEntrada && puedeRetirarConsumo(c) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleEliminarConsumo(c)}
                                                                        disabled={fetching}
                                                                        className="w-7 h-7 flex items-center justify-center rounded-lg text-rose-500 bg-rose-50 hover:bg-rose-500 hover:text-white border border-rose-200 shadow-sm transition-all shadow-rose-500/10 active:scale-90 disabled:opacity-50"
                                                                        title="Eliminar registro"
                                                                    >
                                                                        <Trash2 size={14} strokeWidth={2.5} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            ) : (
                                                <div className="p-8 text-center opacity-30">
                                                    <Trash2 size={24} className="mx-auto mb-2" />
                                                    <p className="text-[9px] uppercase tracking-widest font-black italic">Sin movimientos</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                    </div>

                    {/* COLUMN 2: Mandatory Actions (Keys & Rentals) */}
                    <div className="w-full lg:w-[340px] bg-gray-50/50 p-4 sm:p-5 flex flex-col border-r border-emerald-50 overflow-y-auto custom-scrollbar">
                        <div className="space-y-6">
                            {/* RECOJO DE LLAVES */}
                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-emerald-900/40 uppercase tracking-[0.2em] ml-2 flex justify-between items-center">
                                    Recojo de Llaves
                                    <span className={`px-2 py-0.5 rounded-full text-[8px] ${llavesDevueltas.length === visitaState.llaves.length ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                        {llavesDevueltas.length} de {visitaState.llaves.length}
                                    </span>
                                </label>
                                <div className="flex flex-wrap gap-2 p-4 bg-white rounded-2xl border border-gray-200/60 shadow-sm">
                                    {visitaState.llaves.map((ll) => {
                                        const isReturned = llavesDevueltas.includes(ll.id);
                                        const isPerdida = ll.estado === 'perdido';

                                        return (
                                            <div key={ll.id} className="flex-1 min-w-[80px] flex flex-col gap-2">
                                                <button
                                                    type="button"
                                                    disabled={isPerdida}
                                                    onClick={() => setLlavesDevueltas(prev => isReturned ? prev.filter(id => id !== ll.id) : [...prev, ll.id])}
                                                    className={`w-full h-14 rounded-xl border-2 transition-all flex flex-col items-center justify-center relative active:scale-95 ${isPerdida
                                                        ? 'bg-rose-50 text-rose-500 border-rose-200 opacity-80 cursor-not-allowed'
                                                        : isReturned
                                                        ? 'bg-emerald-500 text-white border-emerald-400 shadow-md'
                                                        : 'bg-gray-50 text-gray-400 border-gray-100 hover:border-emerald-500 hover:text-emerald-600'}`}
                                                >
                                                    <Key size={isReturned ? 14 : 12} className={isReturned ? 'mb-0.5' : 'mb-0.5 opacity-40'} />
                                                    <span className="text-base font-black leading-none">{ll.numero}</span>
                                                    {isReturned && (
                                                        <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-white text-emerald-500 rounded-full border-2 border-emerald-500 flex items-center justify-center shadow-sm">
                                                            <CheckCircle2 size={10} />
                                                        </div>
                                                    )}
                                                    {isPerdida && (
                                                        <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[6px] font-black px-1 rounded-sm uppercase">Perdida</span>
                                                    )}
                                                </button>

                                                {llavePerdidaPrompt === ll.id ? (
                                                    <div className="flex flex-col gap-1 items-center bg-rose-50 p-1.5 rounded-lg border border-rose-200 w-full animate-fade-in mt-1 shadow-sm">
                                                        <div className="flex w-full items-center relative">
                                                            <span className="absolute left-1.5 text-rose-400 font-black text-[9px] pointer-events-none">S/</span>
                                                            <input disabled={solicitudIniciada}
                                                                type="number" step="0.5"
                                                                value={llavePerdidaMonto}
                                                                onChange={e => setLlavePerdidaMonto(e.target.value)}
                                                                className="w-full text-xs pl-5 py-1 pr-1 font-black text-center text-rose-600 border border-rose-200 rounded focus:outline-none focus:border-rose-400"
                                                                autoFocus
                                                            />
                                                        </div>
                                                        <div className="flex gap-1 w-full mt-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => setLlavePerdidaPrompt(null)}
                                                                className="flex-1 bg-white text-gray-400 hover:text-rose-500 rounded border border-gray-200 text-[9px] font-black p-1 transition-colors"
                                                            >
                                                                X
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={confirmReportarLlavePerdida}
                                                                disabled={loading}
                                                                className="flex-[2] bg-rose-500 hover:bg-rose-600 text-white rounded font-black text-[9px] uppercase tracking-widest p-1 transition-colors disabled:opacity-50"
                                                            >
                                                                OK
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    !isPerdida && !isReturned && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setLlavePerdidaPrompt(ll.id);
                                                                setLlavePerdidaMonto('20.00');
                                                            }}
                                                            className="text-[9px] font-black text-rose-400 hover:text-rose-600 uppercase tracking-widest transition-colors mt-0.5"
                                                        >
                                                            Perdí llave
                                                        </button>
                                                    )
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Alquileres Pendientes */}
                            {alquileresActivos.length > 0 && (
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-rose-500 uppercase tracking-[0.2em] ml-2">Pendientes de Devolución</label>
                                    <div className="p-4 bg-rose-50/50 rounded-2xl border border-rose-100 space-y-2">
                                        {alquileresActivos.map((a) => (
                                            <div key={a.id} className="flex justify-between items-center gap-2">
                                                <p className="text-sm font-black text-gray-700 truncate">{a.cantidad} {a.producto.nombre}</p>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedAlquiler(a)}
                                                    className="px-4 py-2 bg-white hover:bg-rose-500 hover:text-white text-rose-500 rounded-lg border border-rose-200 transition-all font-black text-xs uppercase whitespace-nowrap"
                                                >
                                                    Devolver
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Hints */}
                            <div className="flex flex-col gap-1.5 px-2">
                                {alquileresActivos.length > 0 && <p className="text-[9px] font-black text-rose-500 uppercase flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></div>Hay prendas sin devolver</p>}
                                {llavesDevueltas.length !== visitaState.llaves.length && <p className="text-[9px] font-black text-rose-500 uppercase flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></div>Faltan llaves</p>}
                            </div>

                            {/* Botón de Rotura - Prominente */}
                            {can('multas.modificar') && (
                                <button
                                    type="button"
                                    onClick={() => setShowMultaForm(!showMultaForm)}
                                    className={`w-full py-4 rounded-2xl border-2 transition-all text-sm font-black uppercase tracking-[0.15em] flex items-center justify-center gap-3 active:scale-[0.97] ${showMultaForm
                                        ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/30'
                                        : 'bg-rose-50 text-rose-500 border-rose-200 hover:bg-rose-100 hover:border-rose-300 hover:shadow-md'}`}
                                >
                                    <AlertCircle size={20} />
                                    {showMultaForm ? 'Cerrar Formulario' : '+ Reportar Rotura'}
                                </button>
                            )}

                            {showMultaForm && (
                                <div className="bg-rose-50 border border-rose-100 rounded-2xl p-4 space-y-3 animate-fade-in shadow-sm">
                                    <div className="grid grid-cols-1 gap-3">
                                        <input
                                            type="text"
                                            className="w-full bg-white border border-rose-200 rounded-xl py-3 px-4 text-emerald-950 font-black text-xs outline-none"
                                            placeholder="¿Qué se dañó?"
                                            value={multaData.descripcion}
                                            onChange={(e) => setMultaData({ ...multaData, descripcion: e.target.value })}
                                        />
                                        <div className="flex gap-2">
                                            <input
                                                type="number"
                                                className="w-full bg-white border border-rose-200 rounded-xl py-3 px-4 text-emerald-950 font-black text-xs outline-none"
                                                placeholder="Monto S/"
                                                value={multaData.monto}
                                                onChange={(e) => setMultaData({ ...multaData, monto: e.target.value })}
                                            />
                                            <button onClick={handleRegistrarMulta} disabled={multaLoading} className="px-5 bg-rose-500 text-white rounded-xl font-black text-xs uppercase">
                                                {multaLoading ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* COLUMN 3: Payment and Actions */}
                    <div className="w-full lg:w-[380px] bg-gray-50/80 p-4 sm:p-5 flex flex-col border-t lg:border-t-0 overflow-y-auto custom-scrollbar">
                        <div className="flex-1 space-y-5">
                            {/* Selector de Medio de Pago */}
                            <div className="space-y-2.5">
                                <label className="text-[10px] font-black text-emerald-900/40 uppercase tracking-[0.2em] ml-2">Método de Pago</label>
                                <div className="bg-gray-100 p-1 rounded-2xl flex relative overflow-hidden border border-gray-200 shadow-inner">
                                    <SegmentedOption
                                        active={medioPago === 'efectivo'}
                                        onClick={() => !solicitudIniciada && setMedioPago('efectivo')}
                                        icon={<Banknote size={14} />}
                                        label="Efectivo"
                                        color="emerald"
                                    />
                                    <SegmentedOption
                                        active={medioPago === 'yape'}
                                        onClick={() => !solicitudIniciada && setMedioPago('yape')}
                                        icon={<Smartphone size={14} />}
                                        label="Yape/Plin"
                                        color="sky"
                                    />
                                    <SegmentedOption
                                        active={medioPago === 'mixto'}
                                        onClick={() => !solicitudIniciada && setMedioPago('mixto')}
                                        icon={<CreditCard size={14} />}
                                        label="Mixto"
                                        color="violet"
                                    />
                                </div>
                            </div>

                            {/* Payment Inputs */}
                            <div className="space-y-4">
                                {medioPago === 'mixto' ? (
                                    <div className="grid grid-cols-1 gap-2.5">
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black text-gray-400 uppercase ml-2">Efectivo</label>
                                            <input disabled={solicitudIniciada} type="number" step="0.01" className="w-full bg-white border border-emerald-100 rounded-xl py-2.5 px-4 text-emerald-950 font-black text-base outline-none" placeholder="0.00" value={montoEfectivo} onChange={e => setMontoEfectivo(e.target.value)} />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black text-gray-400 uppercase ml-2">Yape</label>
                                            <input disabled={solicitudIniciada} type="number" step="0.01" className="w-full bg-white border border-emerald-100 rounded-xl py-2.5 px-4 text-emerald-950 font-black text-base outline-none" placeholder="0.00" value={montoYape} onChange={e => setMontoYape(e.target.value)} />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[9px] font-black text-gray-400 uppercase ml-2">{medioPago === 'yape' ? 'Total Yape' : 'Recibido'}</label>
                                            {medioPago === 'efectivo' && (
                                                <div className="flex flex-wrap gap-2">
                                                    {[10, 20, 50, 100].map(v => (
                                                        <button
                                                            key={v}
                                                            type="button"
                                                            onClick={() => setMontoRecibido(v.toString())}
                                                            className="px-4 py-3 bg-white text-base font-black border-2 border-emerald-100 rounded-2xl text-emerald-700 hover:bg-emerald-700 hover:text-white hover:border-emerald-700 transition-all active:scale-90 shadow-sm flex-1 min-w-[70px]"
                                                        >
                                                            S/ {v}
                                                        </button>
                                                    ))}
                                                    <button
                                                        type="button"
                                                        onClick={() => setMontoRecibido(montoTotal.toFixed(2))}
                                                        className="px-4 py-3 bg-emerald-500 text-white text-xs font-black border-2 border-emerald-400 rounded-2xl hover:bg-emerald-600 transition-all active:scale-95 shadow-md flex-1 min-w-[80px] uppercase tracking-widest"
                                                    >
                                                        Exacto
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setMontoRecibido('')}
                                                        className="px-3 py-3 bg-rose-50 text-xs font-black border-2 border-rose-100 rounded-2xl text-rose-500 hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-all active:scale-90 shadow-sm"
                                                    >
                                                        X
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 font-black text-base">S/</span>
                                            <input disabled={solicitudIniciada}
                                                type="number"
                                                className="w-full bg-white border border-emerald-100 rounded-xl py-3 pl-8 pr-8 text-xl font-black text-emerald-950 focus:ring-2 focus:ring-emerald-600/20 outline-none"
                                                placeholder="0.00"
                                                value={montoRecibido}
                                                onChange={e => setMontoRecibido(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Indicador Dinámico de Vuelto/Saldo */}
                                {montoTotal > 0 && (
                                    <div className={`p-4 rounded-3xl border-2 transition-all duration-500 shadow-sm ${
                                        Math.abs(vuelto) < 0.01 && parseFloat(montoRecibido) > 0 ? 'bg-emerald-50 border-emerald-200' :
                                        vuelto > 0 ? 'bg-emerald-50 border-emerald-200' :
                                        vuelto < 0 && parseFloat(montoRecibido) > 0 ? 'bg-rose-50 border-rose-200' :
                                        'bg-gray-50 border-gray-200/50'
                                    }`}>
                                        <div className="flex justify-between items-center px-1">
                                            <div className="flex flex-col">
                                                <span className={`text-[10px] font-black uppercase tracking-[0.2em] ${
                                                    Math.abs(vuelto) < 0.01 && parseFloat(montoRecibido) > 0 ? 'text-emerald-600' :
                                                    vuelto > 0 ? 'text-emerald-700' :
                                                    vuelto < 0 && parseFloat(montoRecibido) > 0 ? 'text-rose-600' :
                                                    'text-gray-400'
                                                }`}>
                                                    {Math.abs(vuelto) < 0.01 && parseFloat(montoRecibido) > 0 ? '✨ Pago Exacto' :
                                                     vuelto > 0 ? (medioPago === 'yape' ? 'Verificado' : 'Vuelto') :
                                                     vuelto < 0 && parseFloat(montoRecibido) > 0 ? 'Falta' :
                                                     'Pendiente'}
                                                </span>
                                            </div>
                                            <div className="flex flex-col items-end">
                                                <span className={`text-2xl font-black tracking-tighter font-mono ${
                                                    Math.abs(vuelto) < 0.01 && parseFloat(montoRecibido) > 0 ? 'text-emerald-700' :
                                                    vuelto > 0 ? 'text-emerald-700' :
                                                    vuelto < 0 && parseFloat(montoRecibido) > 0 ? 'text-rose-700' :
                                                    'text-gray-300'
                                                }`}>
                                                    S/ {Math.abs(vuelto).toFixed(2)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* TOTAL Y BOTONES */}
                        <div className="mt-4 space-y-3 pt-3 border-t border-gray-200">
                            <div className="flex justify-between items-center px-2">
                                <span className="text-[11px] font-black text-emerald-900/40 uppercase tracking-widest leading-none">Total</span>
                                <span className="text-3xl font-black text-emerald-950 tracking-tighter leading-none">S/ {montoTotal.toFixed(2)}</span>
                            </div>

                            <div className="flex flex-col gap-2">
                                <button
                                    form="cobro-form"
                                    type="submit"
                                    disabled={pagoEnDuda || loading || alquileresActivos.length > 0 || llavesDevueltas.length + visitaState.llaves.filter(l => l.estado === 'perdido').length !== visitaState.llaves.length || !isPaymentValid()}
                                    className="w-full bg-emerald-700 hover:bg-emerald-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black py-4 rounded-2xl shadow-xl shadow-emerald-700/10 transition-all flex items-center justify-center gap-2 active:scale-95 text-base"
                                >
                                    {loading ? <Loader2 className="animate-spin" /> : <> <CheckCircle2 size={18} /> <span>Finalizar</span> </>}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => procesarPago('parcial')}
                                    disabled={pagoEnDuda || loading || montoTotal === 0 || !isPaymentValid()}
                                    className="w-full text-gray-400 hover:text-emerald-700 font-bold py-1 text-[9px] uppercase tracking-widest transition-all"
                                >
                                    Registrar pago parcial
                                </button>

                                {montoTotal > 0 && can('visitas.condonar_saldo') && (
                                    <button
                                        type="button"
                                        onClick={handleCondonarYFinalizar}
                                        disabled={pagoEnDuda || loading || alquileresActivos.length > 0 || llavesDevueltas.length + visitaState.llaves.filter(l => l.estado === 'perdido').length !== visitaState.llaves.length}
                                        className="w-full text-amber-600 hover:text-amber-700 disabled:text-gray-300 font-black py-1 text-[9px] uppercase tracking-widest transition-all"
                                    >
                                        Condonar saldo y finalizar
                                    </button>
                                )}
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
        emerald: active ? 'bg-white text-emerald-600 shadow-md' : 'text-gray-400 hover:text-gray-600',
        sky: active ? 'bg-white text-emerald-700 shadow-md' : 'text-gray-400 hover:text-gray-600',
        violet: active ? 'bg-white text-violet-600 shadow-md' : 'text-gray-400 hover:text-gray-600',
    };

    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex-1 flex flex-col items-center justify-center py-4 rounded-3xl transition-all duration-300 relative z-10 ${colors[color]}`}
        >
            <div className={`mb-1 transition-transform duration-500 ${active ? 'scale-110' : 'scale-90 opacity-60'}`}>
                {icon}
            </div>
            <span className={`text-[9px] font-black uppercase tracking-widest transition-all ${active ? 'opacity-100' : 'opacity-60'}`}>{label}</span>
            {active && (
                <div className="absolute inset-0 bg-white rounded-2xl -z-10 shadow-[0_4px_12px_rgba(0,0,0,0.05)]"></div>
            )}
        </button>
    );
};

export default CobroModal;
