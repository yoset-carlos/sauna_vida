import React, { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import api from '../../api/axios';
import { User, Key, Clock, CreditCard, ChevronRight, Loader2, Search, Plus, Minus, UserPlus, Sliders, Check, X as CloseIcon, Users, GlassWater, Trash2, Gift, Edit2, LogOut } from 'lucide-react';
import CobroModal from './CobroModal';
import AgregarConsumoModal from './AgregarConsumoModal';
import SalidaParcialModal from './visitas/SalidaParcialModal';
import { Insignia } from '../../ui';
import { useCaja } from '../../context/CajaContext';
import { guardarBackupEmergencia } from '../../utils/localCache';
import { usePermissions } from '../../hooks/usePermissions';
import { useConfirmarOperacion } from '../../context/ConfirmacionOperativaContext';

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
    fecha_entrada: string;
    estado: string;
    cantidad_adultos: number;
    cantidad_ninos: number;
    adultos_salidos?: number;
    ninos_salidos?: number;
    adultos_presentes?: number;
    ninos_presentes?: number;
    personas_presentes?: number;
    total_personas?: number;
    consumos_sum_subtotal?: string | number;
    pagos_sum_monto_total?: string | number;
    consumos_pendientes_count?: number;
    is_invitado?: boolean;
}

interface VisitasActivasProps {
    searchTerm?: string;
    /** Máximo de tarjetas por fila en pantallas grandes. En pantallas chicas sigue bajando. */
    columnas?: number;
    /** Contador: cada incremento (Enter en el buscador) intenta cobrar la única coincidencia. */
    cobroSignal?: number;
}

/**
 * Clases literales: Tailwind purga lo que no encuentra escrito en el código,
 * así que no se pueden construir por interpolación.
 */
const GRID_COLS: Record<number, string> = {
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

const VisitasActivas = ({ searchTerm = '', columnas = 4, cobroSignal = 0 }: VisitasActivasProps) => {
    const { can } = usePermissions();
    const confirmarOperacion = useConfirmarOperacion();
    const { refrescarEstado, lastUpdate, caja, abierta, balance } = useCaja();
    const [visitas, setVisitas] = useState<Visita[]>([]);
    const [loading, setLoading] = useState(true);
    const [visitaSeleccionada, setVisitaSeleccionada] = useState<Visita | null>(null);
    const [visitaParaConsumo, setVisitaParaConsumo] = useState<Visita | null>(null);
    const [visitaSalidaParcial, setVisitaSalidaParcial] = useState<Visita | null>(null);
    const [visitaParaLlaves, setVisitaParaLlaves] = useState<Visita | null>(null);
    const [availableLlaves, setAvailableLlaves] = useState<any[]>([]);
    const [selectedLlavesIds, setSelectedLlavesIds] = useState<number[]>([]);
    const [actionLoading, setActionLoading] = useState<number | null>(null); // visitaId
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [visitaToDelete, setVisitaToDelete] = useState<Visita | null>(null);
    const [editingCliente, setEditingCliente] = useState<{ id: number; nombre: string } | null>(null);
    const [nuevoNombre, setNuevoNombre] = useState('');
    const [guardandoNombre, setGuardandoNombre] = useState(false);

    const fetchVisitas = async () => {
        try {
            const res = await api.get('/visitas/activas');
            setVisitas(res.data);
            guardarBackupEmergencia(res.data, caja, abierta, balance);
        } catch (error) {
            console.error('Error al cargar visitas:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVisitas();
        const interval = setInterval(fetchVisitas, 30000); // Refrescar cada 30s
        return () => clearInterval(interval);
    }, [lastUpdate]);

    const calcularTiempo = (fechaEntrada: string) => {
        const entrada = new Date(fechaEntrada);
        const ahora = new Date();
        const difMs = ahora.getTime() - entrada.getTime();
        const difMins = Math.floor(difMs / 60000);
        const horas = Math.floor(difMins / 60);
        const mins = difMins % 60;
        return `${horas}h ${mins}m`;
    };

    const handleAgregarPersona = async (visitaId: number, tipo: 'adulto' | 'nino') => {
        setActionLoading(visitaId);
        try {
            await api.post(`/visitas/${visitaId}/personas`, { tipo });
            await fetchVisitas();
        } catch (error) {
            console.error('Error al añadir persona:', error);
            alert('No se pudo añadir la persona');
        } finally {
            setActionLoading(null);
        }
    };

    const handleQuitarPersona = async (visitaId: number, tipo: 'adulto' | 'nino') => {
        setActionLoading(visitaId);
        try {
            await api.post(`/visitas/${visitaId}/personas/quitar`, { tipo });
            await fetchVisitas();
        } catch (error: any) {
            console.error('Error al quitar persona:', error);
            alert(error.response?.data?.message || 'No se pudo quitar la persona');
        } finally {
            setActionLoading(null);
        }
    };

    const handleEliminarVisita = async () => {
        if (!visitaToDelete) return;
        const confirmacion = await confirmarOperacion({
            titulo: 'Cancelar ingreso',
            descripcion: 'La cancelación conserva el historial. Si la visita tiene pagos o alquileres en uso debe resolverse por su flujo autorizado; marca reposición solo si hubo productos que regresaron físicamente.',
            reposicion: true,
        });
        if (!confirmacion) return;
        
        const visitaId = visitaToDelete.id;
        setDeletingId(visitaId);
        try {
            await api.delete(`/visitas/${visitaId}`, { data: confirmacion });
            await fetchVisitas();
            setVisitaToDelete(null);
        } catch (error: any) {
            console.error('Error al eliminar visita:', error);
            alert(error.response?.data?.message || 'No se pudo cancelar la visita');
        } finally {
            setDeletingId(null);
        }
    };

    const fetchAvailableLlaves = async () => {
        try {
            const res = await api.get('/llaves/disponibles');
            setAvailableLlaves(res.data);
        } catch (error) {
            console.error('Error fetching llaves:', error);
        }
    };

    const openManageLlaves = (visita: Visita) => {
        setVisitaParaLlaves(visita);
        setSelectedLlavesIds(visita.llaves.map(l => l.id));
        fetchAvailableLlaves();
    };

    const handleUpdateLlaves = async () => {
        if (!visitaParaLlaves) return;
        setLoading(true);
        try {
            await api.post(`/visitas/${visitaParaLlaves.id}/llaves`, {
                llaves_ids: selectedLlavesIds,
                llaves_actuales_ids: visitaParaLlaves.llaves.map((llave) => llave.id),
            });
            setVisitaParaLlaves(null);
            await fetchVisitas();
        } catch (error) {
            console.error('Error updating llaves:', error);
            if (isAxiosError(error) && error.response?.status === 409) {
                setVisitaParaLlaves(null);
                await fetchVisitas();
                alert(error.response.data.message);
            } else {
                alert('Error al actualizar llaves');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleActualizarNombre = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingCliente || !nuevoNombre.trim()) return;
        setGuardandoNombre(true);
        try {
            await api.put(`/clientes/${editingCliente.id}`, {
                nombre: nuevoNombre
            });
            setEditingCliente(null);
            await fetchVisitas();
        } catch (error) {
            console.error('Error al actualizar nombre:', error);
            alert('No se pudo actualizar el nombre del cliente');
        } finally {
            setGuardandoNombre(false);
        }
    };

    const visitasFiltradas = (Array.isArray(visitas) ? visitas : [])
        .filter(v =>
            v.cliente.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
            v.llaves.some(ll => ll.numero.toString().includes(searchTerm))
        )
        .sort((a, b) => b.id - a.id);

    // Enter en el buscador cobra sin tocar el mouse, pero solo si no hay ambigüedad: con cero o
    // varias coincidencias no se abre nada, para no cobrarle a la cuenta equivocada.
    useEffect(() => {
        if (!cobroSignal) return;
        if (visitasFiltradas.length === 1) setVisitaSeleccionada(visitasFiltradas[0]);
    }, [cobroSignal]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="w-10 h-10 animate-spin mb-3 text-emerald-500" />
                <p className="text-[10px] font-black uppercase tracking-widest animate-pulse text-emerald-600">Consultando Sala...</p>
            </div>
        );
    }

    // Sin encabezado propio: el titulo y el conteo "En Sala" viven en la fila de pestanas
    // de ClientesModulo, para que las tarjetas entren sin scroll.
    return (
        <div className="space-y-6 animate-fade-in pb-2">
            {visitasFiltradas.length === 0 ? (
                <div className="bg-emerald-50/50 border-2 border-emerald-100 rounded-[2.5rem] p-24 flex flex-col items-center text-center group shadow-sm">
                    <div className="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-400 mb-6 border border-emerald-200 shadow-sm">
                        <User size={32} strokeWidth={1} />
                    </div>
                    <h4 className="text-lg font-black text-emerald-900 mb-1 uppercase tracking-tighter">Ocupación Cero</h4>
                    <p className="text-emerald-500 font-black text-[8px] uppercase tracking-[0.4em]">Sin clientes activos</p>
                </div>
            ) : (
                <div className={`grid ${GRID_COLS[columnas] || GRID_COLS[4]} gap-5`}>
                    {visitasFiltradas.map((visita) => {
                        const tienePedidosPendientes = (visita.consumos_pendientes_count ?? 0) > 0;
                        const saldoPendiente = Math.max(
                            0,
                            parseFloat((visita.consumos_sum_subtotal || 0).toString()) -
                                parseFloat((visita.pagos_sum_monto_total || 0).toString())
                        );
                        const adultosPres = visita.adultos_presentes ?? visita.cantidad_adultos;
                        const ninosPres = visita.ninos_presentes ?? visita.cantidad_ninos;
                        const presentesTotales = adultosPres + ninosPres;
                        const ingresadosTotales = visita.total_personas ?? (visita.cantidad_adultos + visita.cantidad_ninos);
                        const salidosTotales = Math.max(
                            0,
                            (visita.adultos_salidos ?? 0) + (visita.ninos_salidos ?? 0) || (ingresadosTotales - presentesTotales)
                        );
                        const llavesDevueltasUnicas = Array.from(
                            new Map((visita.llaves_devueltas || []).map((l) => [l.id, l])).values()
                        ).sort((a, b) => a.numero - b.numero);
                        const todasLlavesDevueltas = visita.llaves.length === 0 && llavesDevueltasUnicas.length > 0;
                        const textoLlaves = visita.llaves.length > 0
                            ? visita.llaves.map(ll => ll.numero).sort((a, b) => a - b).join(', ')
                            : todasLlavesDevueltas
                              ? llavesDevueltasUnicas.map(ll => ll.numero).join(', ')
                              : 'S/L';
                        const claseTamanoLlaves =
                            textoLlaves.length >= 7
                                ? 'text-[11px] leading-tight'
                                : textoLlaves.length >= 4
                                  ? 'text-sm leading-tight'
                                  : 'text-xl leading-none';

                        return (
                        <div
                            key={visita.id}
                            className={`h-full flex flex-col bg-white p-5 rounded-3xl group relative overflow-hidden border border-t-4 shadow-sm hover:-translate-y-0.5 hover:shadow-xl transition-all duration-300 ${
                                tienePedidosPendientes
                                    ? 'border-amber-200 border-t-amber-500 hover:border-amber-300 hover:shadow-amber-900/10'
                                    : 'border-emerald-200 border-t-emerald-500 hover:border-emerald-300 hover:shadow-emerald-900/10'
                            }`}
                        >
                            <div className="flex-1 flex flex-col justify-between gap-3.5 relative z-10">
                                <div className="flex items-center gap-3">
                                    <div className="relative shrink-0">
                                        <div
                                            title={
                                                todasLlavesDevueltas
                                                    ? `Llaves ya devueltas: ${llavesDevueltasUnicas.map((l) => l.numero).join(', ')}`
                                                    : `Llaves: ${textoLlaves}`
                                            }
                                            className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center border shadow-sm transition-colors duration-300 px-1.5 py-1 ${
                                                visita.llaves.length > 0
                                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-emerald-600/20'
                                                    : todasLlavesDevueltas
                                                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                      : 'bg-gray-100 text-gray-500 border-gray-200'
                                            }`}
                                        >
                                            <span className={`${claseTamanoLlaves} font-black tracking-tight text-center tabular-nums line-clamp-2`}>
                                                {textoLlaves}
                                            </span>
                                            {todasLlavesDevueltas && (
                                                <span className="text-[7px] font-black uppercase tracking-wider text-sky-600 mt-0.5 leading-none">
                                                    Devuelta
                                                </span>
                                            )}
                                        </div>
                                        <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center">
                                            <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></div>
                                        </div>
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <h4 className="text-base font-black text-emerald-950 tracking-tight truncate leading-tight" title={visita.cliente.nombre}>
                                                {visita.cliente.nombre}
                                            </h4>
                                            {can('clientes.editar') && (
                                                <button
                                                    onClick={() => {
                                                        setEditingCliente(visita.cliente);
                                                        setNuevoNombre(visita.cliente.nombre);
                                                    }}
                                                    className="text-violet-700 hover:text-violet-900 bg-violet-50 hover:bg-violet-100 border border-violet-200 hover:border-violet-300 transition-all shrink-0 p-1.5 rounded-lg"
                                                    title="Editar nombre"
                                                >
                                                    <Edit2 size={11} strokeWidth={2.5} />
                                                </button>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 mt-1 overflow-hidden">
                                            <span className="text-emerald-700 text-[9px] font-black uppercase tracking-widest shrink-0">En sala</span>
                                            {visita.is_invitado && (
                                                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200 shrink-0" title="Cliente Invitado">
                                                    <Gift size={10} />
                                                    <span className="text-[8px] font-black uppercase tracking-wider">Invitado</span>
                                                </div>
                                            )}
                                            {visita.llaves.length > 0 && llavesDevueltasUnicas.length > 0 && (
                                                <span
                                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-sky-50 text-sky-700 rounded-md border border-sky-200 text-[8px] font-black uppercase tracking-wider tabular-nums truncate"
                                                    title={`Llaves ya entregadas en salida parcial: #${llavesDevueltasUnicas.map((l) => l.numero).join(', #')}`}
                                                >
                                                    <Check size={9} strokeWidth={3} className="shrink-0" />
                                                    Dev #{llavesDevueltasUnicas.map((l) => l.numero).join(',')}
                                                </span>
                                            )}
                                            {tienePedidosPendientes && (
                                                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-500 rounded-md shadow-sm shrink-0" title="Pedido en preparación">
                                                    <GlassWater size={11} className="text-white" />
                                                    <span className="text-[9px] font-black text-white tabular-nums">{visita.consumos_pendientes_count}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Botones de Gestión en Cabecera */}
                                    <div className="flex gap-1.5 shrink-0">
                                        {can('llaves.asignar') && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    openManageLlaves(visita);
                                                }}
                                                className="w-8 h-8 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-xl border border-sky-200 transition-all flex items-center justify-center active:scale-90"
                                                title="Gestionar Llaves"
                                            >
                                                <Sliders size={14} />
                                            </button>
                                        )}

                                        {can('visitas.cancelar') && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setVisitaToDelete(visita);
                                                }}
                                                disabled={deletingId === visita.id}
                                                className="w-8 h-8 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl border border-rose-200 transition-all flex items-center justify-center disabled:opacity-50 active:scale-90"
                                                title="Cancelar Visita"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 bg-emerald-50/45 p-3.5 rounded-2xl border border-emerald-100">
                                    <div className="space-y-0.5">
                                        <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Tiempo</p>
                                        <div className="flex items-center gap-1.5">
                                            <Clock size={14} className="text-sky-600 shrink-0" />
                                            <span className="text-sm font-black tracking-tight text-emerald-950 tabular-nums">{calcularTiempo(visita.fecha_entrada)}</span>
                                        </div>
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Por Cobrar</p>
                                        <div className="flex items-center gap-1.5">
                                            <CreditCard size={14} className="text-emerald-600 shrink-0" />
                                            <span className="text-base font-black tracking-tight text-emerald-950 tabular-nums">
                                                S/ {saldoPendiente.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="col-span-2 pt-2.5 border-t border-emerald-100 h-9 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Users size={13} className="text-emerald-600 shrink-0" />
                                            <span className="text-xs font-black text-emerald-950 tabular-nums whitespace-nowrap">
                                                {presentesTotales} en sala
                                            </span>
                                            <span className="text-[10px] font-bold text-gray-500 tabular-nums whitespace-nowrap">
                                                ({adultosPres}A · {ninosPres}N)
                                            </span>
                                            {salidosTotales > 0 && (
                                                <Insignia
                                                    tamano="sm"
                                                    tono="stock"
                                                    clase="tabular-nums !px-1.5 !py-0.5 !text-[8px]"
                                                >
                                                    {salidosTotales} {salidosTotales === 1 ? 'salió' : 'salieron'}
                                                </Insignia>
                                            )}
                                        </div>

                                        {can('visitas.finalizar') && presentesTotales > 1 ? (
                                            <button
                                                type="button"
                                                aria-label="Registrar salida parcial"
                                                title="Registrar salida parcial del grupo (sin alterar la cuenta)"
                                                onClick={(evento) => {
                                                    evento.stopPropagation();
                                                    setVisitaSalidaParcial(visita);
                                                }}
                                                className="h-7 px-2.5 rounded-lg bg-white hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200 hover:border-sky-600 shadow-sm font-black uppercase text-[9px] tracking-wider transition-all inline-flex items-center gap-1 shrink-0 active:scale-95"
                                            >
                                                <LogOut size={11} strokeWidth={2.5} />
                                                <span>Salida</span>
                                            </button>
                                        ) : salidosTotales > 0 ? (
                                            <span
                                                title={`Ingresaron ${ingresadosTotales}, ya salieron ${salidosTotales}`}
                                                className="text-[9px] font-extrabold uppercase tracking-wider text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md shrink-0 tabular-nums"
                                            >
                                                de {ingresadosTotales}
                                            </span>
                                        ) : (
                                            <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 shrink-0">
                                                Individual
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div className="flex bg-white rounded-xl overflow-hidden border border-emerald-200 shadow-sm">
                                            {can('visitas.cancelar') && (
                                                <button
                                                    onClick={() => handleQuitarPersona(visita.id, 'adulto')}
                                                    disabled={actionLoading === visita.id || adultosPres <= 0}
                                                    className="w-10 h-10 flex items-center justify-center bg-rose-50 text-rose-600 hover:bg-rose-100 transition-all disabled:opacity-30 border-r border-emerald-200"
                                                    title="Corregir error de ingreso: restar 1 Adulto (revierte cargo)"
                                                >
                                                    <Minus size={15} strokeWidth={3} />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => handleAgregarPersona(visita.id, 'adulto')}
                                                disabled={actionLoading === visita.id || (Boolean(visita.is_invitado) && !can('visitas.autorizar_cortesia'))}
                                                className="flex-1 h-10 font-black uppercase text-[10px] tracking-wider text-emerald-800 hover:bg-emerald-50 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
                                                title="Agregar 1 Adulto adicional a la cuenta"
                                            >
                                                <UserPlus size={15} strokeWidth={2.5} className="text-emerald-600" />
                                                <span>Adulto</span>
                                            </button>
                                        </div>

                                        <div className="flex bg-white rounded-xl overflow-hidden border border-emerald-200 shadow-sm">
                                            {can('visitas.cancelar') && (
                                                <button
                                                    onClick={() => handleQuitarPersona(visita.id, 'nino')}
                                                    disabled={actionLoading === visita.id || ninosPres <= 0}
                                                    className="w-10 h-10 flex items-center justify-center bg-rose-50 text-rose-600 hover:bg-rose-100 transition-all disabled:opacity-30 border-r border-emerald-200"
                                                    title="Corregir error de ingreso: restar 1 Niño (revierte cargo)"
                                                >
                                                    <Minus size={15} strokeWidth={3} />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => handleAgregarPersona(visita.id, 'nino')}
                                                disabled={actionLoading === visita.id || (Boolean(visita.is_invitado) && !can('visitas.autorizar_cortesia'))}
                                                className="flex-1 h-10 font-black uppercase text-[10px] tracking-wider text-emerald-800 hover:bg-emerald-50 transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
                                                title="Agregar 1 Niño adicional a la cuenta"
                                            >
                                                <UserPlus size={15} strokeWidth={2.5} className="text-emerald-600" />
                                                <span>Niño</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex gap-2.5">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setVisitaParaConsumo(visita);
                                            }}
                                            className="flex-1 bg-violet-50 hover:bg-violet-100 text-violet-900 h-11 rounded-xl font-black uppercase text-[10px] tracking-wider border border-violet-300/80 hover:border-violet-400 shadow-sm transition-all flex items-center justify-center gap-1.5 active:scale-95"
                                        >
                                            <Plus size={15} strokeWidth={2.5} className="text-violet-600" />
                                            Consumo
                                        </button>

                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setVisitaSeleccionada(visita);
                                            }}
                                            className="flex-[1.4] h-11 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl shadow-md shadow-emerald-600/15 transition-all flex items-center justify-center gap-1.5 font-black text-[11px] uppercase tracking-widest"
                                        >
                                            COBRAR
                                            <ChevronRight size={17} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        );
                    })}
                </div>
            )}

            {visitaSalidaParcial && (
                <SalidaParcialModal
                    visitaId={visitaSalidaParcial.id}
                    titular={visitaSalidaParcial.cliente.nombre}
                    adultosPresentes={visitaSalidaParcial.adultos_presentes ?? visitaSalidaParcial.cantidad_adultos}
                    ninosPresentes={visitaSalidaParcial.ninos_presentes ?? visitaSalidaParcial.cantidad_ninos}
                    adultosSalidos={visitaSalidaParcial.adultos_salidos ?? 0}
                    ninosSalidos={visitaSalidaParcial.ninos_salidos ?? 0}
                    totalIngresados={visitaSalidaParcial.total_personas ?? (visitaSalidaParcial.cantidad_adultos + visitaSalidaParcial.cantidad_ninos)}
                    saldoPendiente={Math.max(
                        0,
                        parseFloat((visitaSalidaParcial.consumos_sum_subtotal || 0).toString()) -
                            parseFloat((visitaSalidaParcial.pagos_sum_monto_total || 0).toString())
                    )}
                    llaves={visitaSalidaParcial.llaves}
                    llavesDevueltasPrevias={Array.from(
                        new Map((visitaSalidaParcial.llaves_devueltas || []).map((l) => [l.id, l])).values()
                    ).sort((a, b) => a.numero - b.numero)}
                    puedeAsignarLlaves={can('llaves.asignar')}
                    puedeReportarPerdida={can('llaves.reportar_perdida')}
                    onCerrar={() => setVisitaSalidaParcial(null)}
                    onIrACobrar={() => {
                        const actual = visitaSalidaParcial;
                        setVisitaSalidaParcial(null);
                        setVisitaSeleccionada(actual);
                    }}
                    onCambioVisita={() => {
                        void fetchVisitas();
                        void refrescarEstado();
                    }}
                    onExito={() => {
                        setVisitaSalidaParcial(null);
                        void refrescarEstado();
                        void fetchVisitas();
                    }}
                />
            )}

            {/* Modal de Cobro */}
            {visitaSeleccionada && (
                <CobroModal
                    visita={visitaSeleccionada}
                    onClose={() => setVisitaSeleccionada(null)}
                    onSuccess={() => {
                        setVisitaSeleccionada(null);
                        fetchVisitas();
                        // Un cobro mueve el dinero de la caja: sin esto la tarjeta
                        // "Caja actual" seguía mostrando el saldo de antes del cobro.
                        refrescarEstado();
                    }}
                />
            )}

            {/* Modal de Agregar Consumo */}
            {visitaParaConsumo && (
                <AgregarConsumoModal
                    visitaId={visitaParaConsumo.id}
                    clienteNombre={visitaParaConsumo.cliente.nombre}
                    llaves={visitaParaConsumo.llaves.map(ll => ll.numero).sort((a, b) => a - b).join(', ')}
                    totalPersonas={
                        (visitaParaConsumo.adultos_presentes ?? visitaParaConsumo.cantidad_adultos) +
                        (visitaParaConsumo.ninos_presentes ?? visitaParaConsumo.cantidad_ninos)
                    }
                    onClose={() => setVisitaParaConsumo(null)}
                    onSuccess={() => {
                        setVisitaParaConsumo(null);
                        fetchVisitas();
                    }}
                />
            )}

            {/* Modal de Gestionar Llaves */}
            {visitaParaLlaves && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-6 bg-emerald-950/40 animate-fade-in">
                    <div className="glass-card max-w-lg w-full rounded-[2.5rem] shadow-2xl animate-slide-up bg-white">
                        <div className="p-8 border-b border-sky-50 flex justify-between items-center">
                            <div className="flex gap-4 items-center">
                                <div className="w-12 h-12 bg-sky-500 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-sky-500/20">
                                    <Key size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-sky-950 tracking-tight">Gestionar Llaves</h2>
                                    <p className="text-[10px] text-sky-400 font-black uppercase tracking-widest mt-1">{visitaParaLlaves.cliente.nombre}</p>
                                </div>
                            </div>
                            <button onClick={() => setVisitaParaLlaves(null)} className="w-10 h-10 flex items-center justify-center bg-sky-500/5 hover:bg-rose-500/20 rounded-xl text-sky-200 hover:text-rose-500 transition-all">
                                <CloseIcon size={18} />
                            </button>
                        </div>

                        <div className="p-8 space-y-6">
                            <div className="grid grid-cols-4 gap-3 max-h-[300px] overflow-y-auto custom-scrollbar p-1">
                                {/* Combinar llaves actuales de la visita con las disponibles */}
                                {[...visitaParaLlaves.llaves, ...availableLlaves.filter(al => !visitaParaLlaves.llaves.find(vl => vl.id === al.id))]
                                    .sort((a, b) => a.numero - b.numero)
                                    .map((llave) => {
                                        const isSelected = selectedLlavesIds.includes(llave.id);
                                        return (
                                            <button
                                                key={llave.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedLlavesIds(prev =>
                                                        prev.includes(llave.id)
                                                            ? prev.filter(id => id !== llave.id)
                                                            : [...prev, llave.id]
                                                    );
                                                }}
                                                className={`h-14 rounded-2xl border transition-all flex flex-col items-center justify-center gap-1 group relative
                                                    ${isSelected
                                                        ? 'bg-sky-500 border-sky-400 text-white shadow-lg shadow-sky-500/20'
                                                        : 'bg-sky-500/5 border-sky-100 text-sky-300 hover:border-sky-500/30'}`}
                                            >
                                                <span className="text-sm font-black tracking-tighter">{llave.numero}</span>
                                                {isSelected && <Check size={10} className="absolute top-2 right-2" />}
                                                {!isSelected && availableLlaves.find(al => al.id === llave.id) && (
                                                    <div className="w-1 h-1 bg-sky-500 rounded-full"></div>
                                                )}
                                            </button>
                                        );
                                    })
                                }
                            </div>

                            <button
                                onClick={handleUpdateLlaves}
                                disabled={loading}
                                className="w-full h-14 bg-sky-500 hover:bg-sky-600 text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-2xl transition-all disabled:opacity-50"
                            >
                                {loading ? 'Actualizando...' : 'Guardar Cambios'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Confirmación de Eliminación de Visita */}
            {visitaToDelete && (
                <div className="fixed inset-0 z-[350] flex items-center justify-center p-4 bg-emerald-950/40  animate-fade-in">
                    <div className="bg-white rounded-[2rem] p-8 max-w-sm w-full shadow-2xl border border-rose-100 animate-slide-up text-center">
                        <div className="w-16 h-16 bg-rose-500/10 rounded-2xl flex items-center justify-center text-rose-600 mb-6 mx-auto">
                            <Trash2 size={32} />
                        </div>
                        <h3 className="text-xl font-black text-sky-950 mb-2 tracking-tighter uppercase">¿Eliminar Visita?</h3>
                        <p className="text-gray-500 text-[10px] mb-8 leading-relaxed font-black uppercase tracking-widest leading-loose">
                            Vas a eliminar la visita de <span className="text-rose-600 underline decoration-2">{visitaToDelete.cliente.nombre}</span>.
                            <br /><br />
                            <span className="text-rose-400 bg-rose-50 px-2 py-1 rounded-lg">Esto liberará la llave {visitaToDelete.llaves.map(l => l.numero).join(', ')} y cancelará los registros actuales.</span>
                        </p>
                        
                        <div className="flex gap-3 mt-4">
                            <button
                                onClick={() => setVisitaToDelete(null)}
                                className="flex-1 h-12 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl font-black uppercase text-[9px] tracking-widest transition-all active:scale-95"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleEliminarVisita}
                                disabled={!!deletingId}
                                className="flex-[1.5] h-12 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl font-black uppercase text-[9px] tracking-widest shadow-lg shadow-rose-600/20 flex items-center justify-center gap-2 active:scale-95"
                            >
                                {deletingId ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {editingCliente && (
                <div className="fixed inset-0 z-[350] flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in">
                    <div className="bg-white rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl border border-emerald-100 animate-slide-up">
                        <h3 className="text-xl font-black text-emerald-950 mb-4 tracking-tighter uppercase">Editar Socio</h3>
                        <form onSubmit={handleActualizarNombre} className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-emerald-600 uppercase tracking-widest block mb-2">Nombre Completo</label>
                                <input
                                    type="text"
                                    required
                                    value={nuevoNombre}
                                    onChange={e => setNuevoNombre(e.target.value)}
                                    className="w-full bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 text-emerald-900 font-bold focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                                />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setEditingCliente(null)}
                                    className="flex-1 h-12 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl font-black uppercase text-[9px] tracking-widest transition-all active:scale-95"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={guardandoNombre || !nuevoNombre.trim()}
                                    className="flex-[1.5] h-12 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black uppercase text-[9px] tracking-widest shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                                >
                                    {guardandoNombre ? <Loader2 size={16} className="animate-spin" /> : 'Guardar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default VisitasActivas;



