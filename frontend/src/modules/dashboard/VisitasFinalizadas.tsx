import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../api/axios';
import { Clock, Loader2, History, Eye, Printer, RotateCcw, KeyRound, Receipt, Search, X } from 'lucide-react';
import TicketPago from './TicketPago';
import useDebounce from '../../hooks/useDebounce';
import { Boton, BotonIcono, Campo, Insignia, Modal, Tarjeta, TONOS, cx } from '../../ui';

interface Consumo {
    id: number;
    cantidad: number;
    subtotal: string;
    producto?: { nombre: string };
    servicio?: { nombre: string };
}

interface VisitaFinalizada {
    id: number;
    cliente: {
        id: number;
        nombre: string;
        dni: string;
    };
    fecha_entrada: string;
    fecha_salida: string;
    estado: string;
    consumos_sum_subtotal?: string | number;
    pagos_sum_monto_total?: string | number;
    consumos: Consumo[];
    llaves: Array<{ id: number; numero: number }>;
    pagos: Array<{ id: number; monto_total: number; medio_pago: string; created_at: string }>;
}

interface VisitasFinalizadasProps {
    searchTerm?: string;
}

const inicialesDe = (nombre?: string) => {
    const partes = (nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return 'SV';
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
};

const formatearFecha = (fecha?: string) => {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-PE', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const calcularEstancia = (entrada?: string, salida?: string) => {
    if (!entrada || !salida) return null;
    const ms = new Date(salida).getTime() - new Date(entrada).getTime();
    if (!Number.isFinite(ms) || ms <= 0) return null;
    const minutos = Math.round(ms / 60000);
    if (minutos < 60) return `${minutos} min`;
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

const VisitasFinalizadas = ({ searchTerm = '' }: VisitasFinalizadasProps) => {
    const [visitas, setVisitas] = useState<VisitaFinalizada[]>([]);
    const [busqueda, setBusqueda] = useState('');
    const [loading, setLoading] = useState(true);
    const [buscandoServidor, setBuscandoServidor] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [errorCarga, setErrorCarga] = useState('');
    const [visitaParaDetalle, setVisitaParaDetalle] = useState<VisitaFinalizada | null>(null);
    const [visitaParaTicket, setVisitaParaTicket] = useState<VisitaFinalizada | null>(null);

    const terminoActivo = (busqueda || searchTerm).trim();
    const terminoDebounced = useDebounce(terminoActivo, 300);
    const seqRef = useRef(0);

    const fetchVisitas = useCallback(async (filtro: string, opciones?: { esRecarga?: boolean; esBusqueda?: boolean }) => {
        const seq = ++seqRef.current;
        if (opciones?.esRecarga) setRefreshing(true);
        if (opciones?.esBusqueda) setBuscandoServidor(true);
        setErrorCarga('');

        try {
            const res = await api.get('/visitas/finalizadas', {
                params: {
                    t: Date.now(),
                    ...(filtro ? { buscar: filtro } : {}),
                },
            });
            if (seq !== seqRef.current) return;
            setVisitas(Array.isArray(res.data) ? res.data : []);
        } catch (error) {
            if (seq !== seqRef.current) return;
            console.error('Error al cargar historial de visitas:', error);
            setErrorCarga('No se pudo cargar el historial reciente. Verifica tu conexión e intenta nuevamente.');
        } finally {
            if (seq === seqRef.current) {
                setLoading(false);
                setRefreshing(false);
                setBuscandoServidor(false);
            }
        }
    }, []);

    // Carga inicial y búsqueda en servidor cuando cambia el término con debounce
    useEffect(() => {
        void fetchVisitas(terminoDebounced, { esBusqueda: !loading });
    }, [terminoDebounced, fetchVisitas]); // eslint-disable-line react-hooks/exhaustive-deps

    // Filtrado inmediato en cliente mientras llega la respuesta del servidor
    const terminoLower = terminoActivo.toLowerCase();
    const visitasFiltradas = visitas.filter((v) =>
        (v.cliente?.nombre || '').toLowerCase().includes(terminoLower) ||
        (v.cliente?.dni || '').toLowerCase().includes(terminoLower) ||
        v.llaves?.some((ll) => ll.numero.toString().includes(terminoLower))
    );

    if (loading) {
        return (
            <Tarjeta sinRelleno clase="!rounded-3xl animate-fade-in">
                <div role="status" className="flex flex-col items-center justify-center gap-3 px-6 py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-hidden="true" />
                    <p className="text-xs font-black uppercase tracking-widest text-emerald-700 animate-pulse">
                        Cargando visitas recientes…
                    </p>
                </div>
            </Tarjeta>
        );
    }

    if (errorCarga) {
        return (
            <Tarjeta sinRelleno clase="!rounded-3xl animate-fade-in">
                <div role="alert" className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
                    <p className={cx('rounded-2xl border px-4 py-3 text-sm font-medium', TONOS.eliminar.insignia)}>
                        {errorCarga}
                    </p>
                    <Boton
                        tono="neutro"
                        variante="suave"
                        icono={<RotateCcw size={16} />}
                        onClick={() => {
                            setLoading(true);
                            void fetchVisitas(terminoDebounced);
                        }}
                    >
                        Volver a intentar
                    </Boton>
                </div>
            </Tarjeta>
        );
    }

    return (
        <div className="space-y-4 animate-fade-in">
            <Tarjeta sinRelleno clase="!rounded-3xl">
                {/* Cabecera + buscador integrado */}
                <div className="flex flex-col gap-4 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                            <History size={18} aria-hidden="true" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h2 className="text-sm font-black uppercase tracking-widest text-emerald-950">
                                    Visitas Recientes
                                </h2>
                                <Insignia tono="crear" tamano="sm" clase="tabular-nums normal-case tracking-normal">
                                    {visitasFiltradas.length} {visitasFiltradas.length === 1 ? 'registro' : 'registros'}
                                </Insignia>
                            </div>
                            <p className="mt-0.5 text-xs font-medium text-gray-500">
                                {terminoActivo
                                    ? `Resultados para "${terminoActivo}".`
                                    : 'Últimas 50 cuentas cerradas. Usa el buscador para encontrar cualquier visita anterior.'}
                            </p>
                        </div>
                    </div>

                    <div className="flex w-full items-center gap-2.5 lg:w-auto">
                        <div className="relative flex-1 lg:w-80">
                            <Campo
                                id="buscar-visitas-recientes"
                                aria-label="Buscar en visitas recientes"
                                type="text"
                                icono={<Search size={17} aria-hidden="true" />}
                                placeholder="Buscar por nombre, DNI o llave..."
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape' && busqueda) {
                                        e.stopPropagation();
                                        setBusqueda('');
                                    }
                                }}
                                clase="!h-11 pr-10"
                            />
                            {(buscandoServidor || busqueda) && (
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                                    {buscandoServidor ? (
                                        <Loader2 size={16} className="animate-spin text-emerald-600" aria-hidden="true" />
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setBusqueda('')}
                                            aria-label="Limpiar búsqueda"
                                            title="Limpiar búsqueda"
                                            className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-emerald-50 hover:text-emerald-700"
                                        >
                                            <X size={15} />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        <BotonIcono
                            tono="neutro"
                            titulo="Actualizar visitas recientes"
                            clase="!h-11 !w-11 shrink-0"
                            icono={<RotateCcw size={16} className={refreshing ? 'animate-spin' : ''} />}
                            disabled={refreshing}
                            onClick={() => void fetchVisitas(terminoDebounced, { esRecarga: true })}
                        />
                    </div>
                </div>

                {visitasFiltradas.length === 0 ? (
                    <div className="border-t border-emerald-100 px-6 py-14 text-center">
                        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-500">
                            <History size={24} aria-hidden="true" />
                        </div>
                        <h3 className="text-base font-black text-emerald-950">
                            {terminoActivo ? 'Sin coincidencias en el historial' : 'No hay visitas recientes'}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-gray-500">
                            {terminoActivo
                                ? `No se encontraron cuentas cerradas para "${terminoActivo}".`
                                : 'Las cuentas pagadas y finalizadas aparecerán en esta lista.'}
                        </p>
                        {busqueda && (
                            <div className="mt-4">
                                <Boton
                                    tono="neutro"
                                    variante="suave"
                                    tamano="sm"
                                    onClick={() => setBusqueda('')}
                                >
                                    Limpiar búsqueda
                                </Boton>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        {/* Encabezado de columnas en escritorio */}
                        <div
                            aria-hidden="true"
                            className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_140px_120px_104px] items-center gap-4 border-y border-emerald-100 bg-emerald-50/40 px-6 py-3 text-xs font-bold uppercase tracking-wider text-gray-500 lg:grid"
                        >
                            <span>Cliente / Llaves</span>
                            <span>Salida y Estancia</span>
                            <span>Estado</span>
                            <span className="text-right">Total</span>
                            <span className="text-right">Acciones</span>
                        </div>

                        <ul aria-label="Lista de visitas recientes" className="divide-y divide-emerald-100/70">
                            {visitasFiltradas.map((visita, i) => {
                                const totalPagado = parseFloat(visita.pagos_sum_monto_total?.toString() || '0');
                                const esCortesia = totalPagado <= 0;
                                const estancia = calcularEstancia(visita.fecha_entrada, visita.fecha_salida);
                                const medioPago = visita.pagos?.[0]?.medio_pago;
                                const totalItems = visita.consumos?.reduce((acc, c) => acc + (c.cantidad || 1), 0) || 0;

                                return (
                                    <li
                                        key={visita.id}
                                        style={{ animationDelay: `${Math.min(i, 12) * 30}ms`, animationFillMode: 'backwards' }}
                                        className="group animate-slide-up grid grid-cols-1 items-center gap-3 px-4 py-4 transition-colors hover:bg-emerald-50/40 sm:px-5 md:grid-cols-[minmax(0,1fr)_104px] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_140px_120px_104px] lg:gap-4 lg:px-6 lg:py-3.5"
                                    >
                                        {/* Cliente e información principal */}
                                        <div className="flex min-w-0 items-center gap-3.5">
                                            <div
                                                aria-hidden="true"
                                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-sm font-black text-emerald-700 transition-transform duration-300 group-hover:scale-105"
                                            >
                                                {inicialesDe(visita.cliente?.nombre)}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="min-w-0 truncate text-sm font-bold leading-6 text-emerald-950">
                                                        {visita.cliente?.nombre || 'Cliente'}
                                                    </h3>
                                                    {visita.llaves?.map((ll) => (
                                                        <Insignia
                                                            key={ll.id}
                                                            tono="editar"
                                                            tamano="sm"
                                                            icono={<KeyRound size={10} aria-hidden="true" />}
                                                            clase="normal-case tracking-normal"
                                                        >
                                                            Llave #{ll.numero}
                                                        </Insignia>
                                                    ))}
                                                </div>
                                                <p className="truncate text-xs font-medium text-gray-500">
                                                    {visita.cliente?.dni ? `DNI ${visita.cliente.dni}` : 'Sin DNI registrado'}
                                                    {totalItems > 0 && ` · ${totalItems} ${totalItems === 1 ? 'ítem' : 'ítems'}`}
                                                </p>

                                                {/* Resumen compacto en pantallas pequeñas */}
                                                <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">
                                                    <Insignia
                                                        punto
                                                        tono={esCortesia ? 'historial' : 'crear'}
                                                        tamano="sm"
                                                        clase="normal-case tracking-normal"
                                                    >
                                                        {esCortesia ? 'Cortesía' : 'Pagado'}
                                                    </Insignia>
                                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 tabular-nums">
                                                        <Clock size={12} className="text-emerald-600" aria-hidden="true" />
                                                        {formatearFecha(visita.fecha_salida)}
                                                    </span>
                                                    <span className="text-sm font-black text-emerald-950 tabular-nums">
                                                        S/ {totalPagado.toFixed(2)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Salida y duración */}
                                        <div className="hidden min-w-0 lg:block">
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 tabular-nums">
                                                <Clock size={13} className="shrink-0 text-emerald-600" aria-hidden="true" />
                                                <span className="truncate">{formatearFecha(visita.fecha_salida)}</span>
                                            </div>
                                            <p className="mt-0.5 text-xs font-medium text-gray-500">
                                                {estancia ? `Estancia: ${estancia}` : `Ingreso: ${formatearFecha(visita.fecha_entrada)}`}
                                            </p>
                                        </div>

                                        {/* Estado y medio de pago */}
                                        <div className="hidden lg:block">
                                            <Insignia
                                                punto
                                                tono={esCortesia ? 'historial' : 'crear'}
                                                clase="normal-case tracking-normal"
                                            >
                                                {esCortesia ? 'Cortesía' : 'Pagado'}
                                            </Insignia>
                                            {medioPago && (
                                                <p className="mt-1 text-[11px] font-semibold capitalize text-gray-500">
                                                    {medioPago}
                                                </p>
                                            )}
                                        </div>

                                        {/* Importe total */}
                                        <div className="hidden text-right lg:block">
                                            <span className="text-base font-black tracking-tight text-emerald-950 tabular-nums">
                                                S/ {totalPagado.toFixed(2)}
                                            </span>
                                        </div>

                                        {/* Botones de acción a la derecha */}
                                        <div
                                            role="group"
                                            aria-label={`Acciones para ${visita.cliente?.nombre || 'visita'}`}
                                            className="flex items-center justify-start gap-2 md:justify-end"
                                        >
                                            <BotonIcono
                                                tono="stock"
                                                titulo={`Ver detalle de ${visita.cliente?.nombre || 'visita'}`}
                                                clase="!h-10 !w-10 shrink-0"
                                                icono={<Eye size={17} aria-hidden="true" />}
                                                onClick={() => setVisitaParaDetalle(visita)}
                                            />
                                            <BotonIcono
                                                tono="historial"
                                                titulo={`Reimprimir ticket de ${visita.cliente?.nombre || 'visita'}`}
                                                clase="!h-10 !w-10 shrink-0"
                                                icono={<Printer size={17} aria-hidden="true" />}
                                                onClick={() => setVisitaParaTicket(visita)}
                                            />
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}
            </Tarjeta>

            {/* Modal Detalle de Visita */}
            {visitaParaDetalle && (
                <Modal
                    abierto={!!visitaParaDetalle}
                    onCerrar={() => setVisitaParaDetalle(null)}
                    titulo={visitaParaDetalle.cliente?.nombre || 'Detalle de Cuenta'}
                    subtitulo={`DNI: ${visitaParaDetalle.cliente?.dni || 'No registrado'} · Cuenta cerrada`}
                    icono={<Receipt size={20} />}
                    tono="crear"
                    ancho="lg"
                    pie={
                        <>
                            <Boton
                                tono="neutro"
                                variante="suave"
                                tamano="sm"
                                onClick={() => setVisitaParaDetalle(null)}
                            >
                                Cerrar
                            </Boton>
                            <Boton
                                tono="historial"
                                tamano="sm"
                                icono={<Printer size={15} />}
                                onClick={() => {
                                    setVisitaParaTicket(visitaParaDetalle);
                                    setVisitaParaDetalle(null);
                                }}
                            >
                                Imprimir Ticket
                            </Boton>
                        </>
                    }
                >
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5">
                                <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                    Ingreso
                                </span>
                                <span className="mt-1 block text-xs font-bold text-emerald-950 tabular-nums">
                                    {formatearFecha(visitaParaDetalle.fecha_entrada)}
                                </span>
                            </div>
                            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5">
                                <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                    Salida
                                </span>
                                <span className="mt-1 block text-xs font-bold text-emerald-950 tabular-nums">
                                    {formatearFecha(visitaParaDetalle.fecha_salida)}
                                </span>
                            </div>
                            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5">
                                <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                    Llaves usadas
                                </span>
                                <span className="mt-1 block text-xs font-bold text-emerald-950">
                                    {visitaParaDetalle.llaves?.length
                                        ? visitaParaDetalle.llaves.map((ll) => `#${ll.numero}`).join(', ')
                                        : 'Sin llaves'}
                                </span>
                            </div>
                        </div>

                        <div>
                            <h4 className="mb-3 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-gray-500">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Resumen de consumos
                            </h4>
                            <div className="max-h-60 space-y-2 overflow-y-auto pr-1 custom-scrollbar">
                                {visitaParaDetalle.consumos.map((c) => (
                                    <div
                                        key={c.id}
                                        className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-100/80 bg-emerald-50/30 px-3.5 py-2.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white text-xs font-black text-emerald-700 tabular-nums">
                                                {c.cantidad}
                                            </span>
                                            <span className="truncate text-xs font-bold text-emerald-950">
                                                {c.producto?.nombre || c.servicio?.nombre || 'Ítem'}
                                            </span>
                                        </div>
                                        <span className="shrink-0 text-xs font-black text-emerald-950 tabular-nums">
                                            S/ {parseFloat(c.subtotal || '0').toFixed(2)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3.5">
                            <div>
                                <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-700">
                                    Total pagado
                                </span>
                                <span className="text-2xl font-black tracking-tight text-emerald-950 tabular-nums">
                                    S/ {parseFloat(visitaParaDetalle.pagos_sum_monto_total?.toString() || '0').toFixed(2)}
                                </span>
                            </div>
                            <Insignia punto tono="crear">
                                Pagado
                            </Insignia>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Modal para Ticket (Re-usando componente térmico TicketPago) */}
            {visitaParaTicket && (
                <TicketPago
                    pago={visitaParaTicket.pagos[0] || {
                        id: visitaParaTicket.id,
                        created_at: visitaParaTicket.fecha_salida,
                        monto_total: parseFloat(visitaParaTicket.pagos_sum_monto_total?.toString() || '0'),
                        medio_pago: 'EFECTIVO',
                    }}
                    cliente={visitaParaTicket.cliente}
                    consumos={visitaParaTicket.consumos}
                    llaves={visitaParaTicket.llaves}
                    onClose={() => setVisitaParaTicket(null)}
                />
            )}
        </div>
    );
};

export default VisitasFinalizadas;
