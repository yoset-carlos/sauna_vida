import React, { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import api from '../../api/axios';
import { User, Key, Clock, CreditCard, ChevronRight, Loader2, Search, Plus, Minus, UserPlus, Sliders, Check, X as CloseIcon, Users, GlassWater, Trash2, Gift, Edit2, LogOut } from 'lucide-react';
import CobroModal from './CobroModal';
import AgregarConsumoModal from './AgregarConsumoModal';
import SalidaParcialModal from './visitas/SalidaParcialModal';
import { BotonIcono } from '../../ui';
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
    fecha_entrada: string;
    estado: string;
    cantidad_adultos: number;
    cantidad_ninos: number;
    adultos_presentes?: number;
    ninos_presentes?: number;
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
                <div className={`grid ${GRID_COLS[columnas] || GRID_COLS[4]} gap-6`}>
                    {visitasFiltradas.map((visita) => (
                        <div key={visita.id} className="bg-white p-6 rounded-[2.5rem] group relative overflow-hidden border-2 border-emerald-200 hover:border-emerald-400 shadow-xl shadow-emerald-900/5 hover:shadow-2xl hover:shadow-emerald-900/10 transition-all duration-300">
                            <div className="flex flex-col gap-4 relative z-10">
                                <div className="flex items-center gap-4">
                                    <div className="relative shrink-0">
                                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border shadow-sm transition-colors duration-300 p-2 ${visita.llaves.length > 0 
                                            ? 'bg-emerald-600 text-white border-emerald-500' 
                                            : 'bg-gray-100 text-gray-400 border-gray-200'}`}>
                                            <span className="text-xl font-black tracking-tighter text-center leading-none">
                                                {visita.llaves.length > 0 
                                                    ? visita.llaves.map(ll => ll.numero).sort((a, b) => a - b).join(', ')
                                                    : 'S/L'}
                                            </span>
                                        </div>
                                        <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center">
                                            <div className="w-1 h-1 bg-white rounded-full animate-ping"></div>
                                        </div>
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-base font-black text-gray-900 tracking-tight truncate leading-tight">{visita.cliente.nombre}</h4>
                                            {can('clientes.editar') && (
                                                <button
                                                    onClick={() => {
                                                        setEditingCliente(visita.cliente);
                                                        setNuevoNombre(visita.cliente.nombre);
                                                    }}
                                                    className="text-gray-400 hover:text-emerald-600 transition-all shrink-0 p-0.5 rounded"
                                                    title="Editar nombre"
                                                >
                                                    <Edit2 size={12} />
                                                </button>
                                            )}
                                            {visita.is_invitado && (
                                                <div className="flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-600 rounded-full border border-emerald-200" title="Cliente Invitado">
                                                    <Gift size={10} />
                                                    <span className="text-[7px] font-black uppercase tracking-widest">Invitado</span>
                                                </div>
                                            )}
                                            {(visita.consumos_pendientes_count ?? 0) > 0 && (
                                                <div className="flex items-center gap-1 px-2 py-0.5 bg-amber-500 rounded-full animate-bounce" title="Bebida en preparación">
                                                    <GlassWater size={12} className="text-white" />
                                                    <span className="text-[8px] font-black text-white">{visita.consumos_pendientes_count}</span>
                                                </div>
                                            )}
                                        </div>
                                        <p className="text-emerald-600 text-[8px] font-black uppercase tracking-widest mt-1">Activo</p>
                                    </div>

                                    {/* Botones de Gestión Movidos al Header */}
                                    <div className="flex gap-2 shrink-0">
                                        {can('visitas.finalizar') && (
                                            (visita.adultos_presentes ?? visita.cantidad_adultos)
                                            + (visita.ninos_presentes ?? visita.cantidad_ninos) > 1
                                        ) && (
                                            <BotonIcono tono="editar" tamano="sm" titulo="Registrar salida parcial"
                                                icono={<LogOut size={14} />} onClick={(evento) => {
                                                    evento.stopPropagation();
                                                    setVisitaSalidaParcial(visita);
                                                }} />
                                        )}
                                        {can('llaves.asignar') && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    openManageLlaves(visita);
                                                }}
                                                className="w-8 h-8 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-xl border border-emerald-200 transition-all flex items-center justify-center active:scale-90"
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
                                                className="w-8 h-8 bg-rose-50 hover:bg-rose-100 text-rose-500 rounded-xl border border-rose-200 transition-all flex items-center justify-center disabled:opacity-50 active:scale-90"
                                                title="Cancelar Visita"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black uppercase tracking-widest text-gray-500">Tiempo</p>
                                        <div className="flex items-center gap-2">
                                            <Clock size={14} className="text-emerald-500" />
                                            <span className="text-sm font-black tracking-tight text-gray-900">{calcularTiempo(visita.fecha_entrada)}</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[8px] font-black uppercase tracking-widest text-gray-500">Balance</p>
                                        <div className="flex items-center gap-2">
                                            <CreditCard size={14} className="text-emerald-600" />
                                            <span className="text-sm font-black tracking-tight text-emerald-900">
                                                S/ {Math.max(0, parseFloat((visita.consumos_sum_subtotal || 0).toString()) - parseFloat((visita.pagos_sum_monto_total || 0).toString())).toFixed(2)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="col-span-2 pt-2 border-t border-gray-200 flex items-center justify-between">
                                        <p className="text-[8px] font-black uppercase tracking-widest text-gray-500">Personas en sala</p>
                                        <div className="flex items-center gap-2">
                                            <Users size={12} className="text-gray-400" />
                                            <span className="text-[10px] font-black text-gray-700">
                                                {(visita.adultos_presentes ?? visita.cantidad_adultos) + (visita.ninos_presentes ?? visita.cantidad_ninos)} ({visita.adultos_presentes ?? visita.cantidad_adultos} A · {visita.ninos_presentes ?? visita.cantidad_ninos} N)
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 mt-2">
                                    <div className="flex bg-gray-50 rounded-2xl overflow-hidden border border-emerald-200 shadow-sm">
                                        {can('visitas.cancelar') && (
                                            <button
                                                onClick={() => handleQuitarPersona(visita.id, 'adulto')}
                                                disabled={actionLoading === visita.id}
                                                className="w-12 h-12 flex items-center justify-center bg-rose-50 text-rose-500 hover:bg-rose-100 transition-all disabled:opacity-30 border-r border-emerald-200"
                                                title="Restar Adulto"
                                            >
                                                <Minus size={18} strokeWidth={3} />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleAgregarPersona(visita.id, 'adulto')}
                                            disabled={actionLoading === visita.id || (Boolean(visita.is_invitado) && !can('visitas.autorizar_cortesia'))}
                                            className="flex-1 h-12 font-black uppercase text-[10px] tracking-[0.1em] text-emerald-700 hover:bg-emerald-100 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                                        >
                                            <UserPlus size={18} strokeWidth={2.5} />
                                            <span>Adulto</span>
                                        </button>
                                    </div>

                                    <div className="flex bg-gray-50 rounded-2xl overflow-hidden border border-emerald-200 shadow-sm">
                                        {can('visitas.cancelar') && (
                                            <button
                                                onClick={() => handleQuitarPersona(visita.id, 'nino')}
                                                disabled={actionLoading === visita.id}
                                                className="w-12 h-12 flex items-center justify-center bg-rose-50 text-rose-500 hover:bg-rose-100 transition-all disabled:opacity-30 border-r border-emerald-200"
                                                title="Restar Niño"
                                            >
                                                <Minus size={18} strokeWidth={3} />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleAgregarPersona(visita.id, 'nino')}
                                            disabled={actionLoading === visita.id || (Boolean(visita.is_invitado) && !can('visitas.autorizar_cortesia'))}
                                            className="flex-1 h-12 font-black uppercase text-[10px] tracking-[0.1em] text-emerald-700 hover:bg-emerald-100 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                                        >
                                            <UserPlus size={18} strokeWidth={2.5} />
                                            <span>Niño</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setVisitaParaConsumo(visita);
                                        }}
                                        className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 h-11 rounded-xl font-black uppercase text-[9px] tracking-widest border border-emerald-200 transition-all flex items-center justify-center gap-2"
                                    >
                                        <Plus size={16} />
                                        Consumo
                                    </button>

                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setVisitaSeleccionada(visita);
                                        }}
                                        className="flex-[1.5] h-11 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 font-black text-[10px] uppercase tracking-widest"
                                    >
                                        COBRAR
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {visitaSalidaParcial && (
                <SalidaParcialModal
                    visitaId={visitaSalidaParcial.id}
                    titular={visitaSalidaParcial.cliente.nombre}
                    adultosPresentes={visitaSalidaParcial.adultos_presentes ?? visitaSalidaParcial.cantidad_adultos}
                    ninosPresentes={visitaSalidaParcial.ninos_presentes ?? visitaSalidaParcial.cantidad_ninos}
                    llaves={can('llaves.asignar') ? visitaSalidaParcial.llaves : []}
                    onCerrar={() => setVisitaSalidaParcial(null)}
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
                    totalPersonas={visitaParaConsumo.cantidad_adultos + visitaParaConsumo.cantidad_ninos}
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



