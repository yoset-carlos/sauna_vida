import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { Clock, Loader2, Calendar, DollarSign, CheckCircle2, History, Trash2, Eye, Printer, X, ChevronRight } from 'lucide-react';
import TicketPago from './TicketPago';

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
    /** Máximo de tarjetas por fila en pantallas grandes. En pantallas chicas sigue bajando. */
    columnas?: number;
}

/** Clases literales: Tailwind purga lo que no encuentra escrito en el código. */
const GRID_COLS: Record<number, string> = {
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

const VisitasFinalizadas = ({ searchTerm = '', columnas = 4 }: VisitasFinalizadasProps) => {
    const [visitas, setVisitas] = useState<VisitaFinalizada[]>([]);
    const [loading, setLoading] = useState(true);
    const [visitaParaDetalle, setVisitaParaDetalle] = useState<VisitaFinalizada | null>(null);
    const [visitaParaTicket, setVisitaParaTicket] = useState<VisitaFinalizada | null>(null);
    const [idParaEliminar, setIdParaEliminar] = useState<number | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const fetchVisitas = async () => {
        try {
            const res = await api.get(`/visitas/finalizadas?t=${Date.now()}`);
            setVisitas(res.data);
        } catch (error) {
            console.error('Error al cargar historial de visitas:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!idParaEliminar) return;

        setConfirmingDelete(true);
        try {
            const res = await api.delete(`/visitas/${idParaEliminar}`);
            alert(res.data.message || 'Eliminado correctamente');
            
            // Refrescar la lista desde el servidor para estar 100% seguros
            await fetchVisitas();
            
            setConfirmingDelete(false);
            setIdParaEliminar(null);
        } catch (error: any) {
            console.error('Error eliminando visita:', error);
            const msg = error.response?.data?.message || 'Hubo un error al eliminar el historial.';
            alert(msg);
            setConfirmingDelete(false);
            setIdParaEliminar(null);
        }
    };

    useEffect(() => {
        fetchVisitas();
    }, []);

    const formatearFecha = (fecha: string) => {
        return new Date(fecha).toLocaleString('es-PE', {
            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
        });
    };

    const visitasFiltradas = visitas.filter(v =>
        v.cliente.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
        v.llaves?.some(ll => ll.numero.toString().includes(searchTerm))
    );

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-12 bg-emerald-50/50 rounded-[2rem] border border-emerald-100">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-500 mb-4" />
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 animate-pulse">Cargando Historial</p>
            </div>
        );
    }

    if (visitasFiltradas.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center p-12 bg-emerald-50/50 rounded-[2rem] border border-emerald-100 text-center">
                <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-400 mb-4 mx-auto border border-emerald-200">
                    <History size={24} />
                </div>
                <h3 className="text-lg font-black text-emerald-900">No hay historial reciente</h3>
                <p className="text-xs text-emerald-600 mt-2 font-medium">Las cuentas canceladas recientemente aparecerán aquí.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <h3 className="text-sm font-black text-emerald-900 uppercase tracking-widest flex items-center gap-2">
                <History size={16} className="text-emerald-500" />
                Cuentas Canceladas Recientemente
            </h3>
            
            <div className={`grid ${GRID_COLS[columnas] || GRID_COLS[4]} gap-6`}>
                {visitasFiltradas.map((visita) => (
                    <div key={visita.id} className="group relative bg-white rounded-[2rem] border border-emerald-100 p-6 transition-all duration-300 flex flex-col gap-5 shadow-sm hover:shadow-md hover:-translate-y-1">
                        
                        {/* Status & Amount Header */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 px-3 py-1 bg-emerald-50 rounded-full border border-emerald-200">
                                <CheckCircle2 size={12} className="text-emerald-600" />
                                <span className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Pagado</span>
                            </div>
                            <div className="text-right">
                                <span className="text-[8px] font-black uppercase tracking-widest text-emerald-400 block mb-0.5">Total</span>
                                <span className="text-xl font-black text-emerald-900 leading-none tracking-tighter">
                                    S/ {parseFloat(visita.pagos_sum_monto_total?.toString() || '0').toFixed(0)}
                                </span>
                            </div>
                        </div>
                        
                        {/* Client Info */}
                        <div className="space-y-1">
                            <h4 className="text-lg font-black text-gray-900 tracking-tight leading-tight truncate">
                                {visita.cliente.nombre}
                            </h4>
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5 text-gray-500 text-[10px] font-bold">
                                    <span className="opacity-50 uppercase tracking-widest text-[8px]">DNI</span>
                                    <span className="text-gray-700">{visita.cliente.dni || '---'}</span>
                                </div>
                                <div className="w-1 h-1 bg-gray-200 rounded-full"></div>
                                <div className="flex items-center gap-1.5 text-gray-500 text-[10px] font-bold">
                                    <Clock size={10} className="text-emerald-500" />
                                    <span className="text-gray-700">{formatearFecha(visita.fecha_salida)}</span>
                                </div>
                            </div>
                        </div>

                        {/* Actions Row - Optimized for Touch */}
                        <div className="grid grid-cols-3 gap-2 pt-4 border-t border-gray-100">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setVisitaParaDetalle(visita);
                                }}
                                className="h-12 rounded-xl bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200 flex items-center justify-center transition-all active:scale-90 shadow-sm"
                                title="Ver detalle"
                            >
                                <Eye size={20} />
                            </button>
                            
                            <button
                                onClick={() => setVisitaParaTicket(visita)}
                                className="h-12 rounded-xl bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200 flex items-center justify-center transition-all active:scale-90 shadow-sm"
                                title="Re-imprimir"
                            >
                                <Printer size={20} />
                            </button>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIdParaEliminar(visita.id);
                                }}
                                className="h-12 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white border border-rose-200 flex items-center justify-center transition-all active:scale-90 shadow-sm"
                                title="Eliminar"
                            >
                                <Trash2 size={20} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Modal Detalle de Visita */}
            {visitaParaDetalle && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-emerald-950/80 animate-fade-in" onClick={() => setVisitaParaDetalle(null)}>
                    <div className="bg-white rounded-[2rem] w-full max-w-2xl max-h-[85vh] overflow-y-auto custom-scrollbar shadow-2xl animate-slide-up border border-emerald-100" onClick={(e) => e.stopPropagation()}>
                        <div className="bg-emerald-600 p-6 text-white relative rounded-t-[2rem]">
                            <button 
                                onClick={() => setVisitaParaDetalle(null)}
                                className="absolute top-5 right-5 w-8 h-8 bg-white/10 hover:bg-white/20 rounded-lg flex items-center justify-center transition-all"
                            >
                                <X size={18} />
                            </button>
                            <span className="text-[9px] font-black uppercase tracking-[0.2em] opacity-80 block mb-1">Detalle de Cuenta Cerrada</span>
                            <h2 className="text-2xl font-black tracking-tighter uppercase leading-tight">{visitaParaDetalle.cliente.nombre}</h2>
                            <p className="text-emerald-100 text-xs font-bold mt-0.5 opacity-90 italic">DNI: {visitaParaDetalle.cliente.dni}</p>
                        </div>

                        <div className="p-6">
                            <div className="grid grid-cols-2 gap-3 mb-6">
                                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100">
                                    <span className="text-[8px] font-black text-emerald-400 uppercase tracking-widest block mb-0.5">Fecha de Ingreso</span>
                                    <span className="text-[11px] font-bold text-gray-800">{formatearFecha(visitaParaDetalle.fecha_entrada)}</span>
                                </div>
                                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100">
                                    <span className="text-[8px] font-black text-emerald-400 uppercase tracking-widest block mb-0.5">Fecha de Salida</span>
                                    <span className="text-[11px] font-bold text-gray-800">{formatearFecha(visitaParaDetalle.fecha_salida)}</span>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <h4 className="text-[9px] font-black text-gray-800 uppercase tracking-[0.15em] mb-3 flex items-center gap-2">
                                        <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div>
                                        RESUMEN DE CONSUMOS
                                    </h4>
                                    <div className="space-y-1.5 max-h-[200px] overflow-y-auto custom-scrollbar pr-1">
                                        {visitaParaDetalle.consumos.map((c) => (
                                            <div key={c.id} className="flex justify-between items-center p-2.5 bg-gray-50 rounded-xl border border-gray-100">
                                                <div className="flex items-center gap-2.5">
                                                    <span className="font-black text-emerald-600 bg-white w-7 h-7 flex items-center justify-center rounded-lg text-[11px] shadow-sm">{c.cantidad}</span>
                                                    <span className="text-xs font-bold text-gray-800 uppercase tracking-tight">{c.producto?.nombre || c.servicio?.nombre}</span>
                                                </div>
                                                <span className="text-xs font-black text-gray-800">S/ {parseFloat(c.subtotal).toFixed(2)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-emerald-100 flex justify-between items-center">
                                    <div>
                                        <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-0.5">Total Pagado</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-2xl font-black text-gray-800 tracking-tighter italic">S/ {parseFloat(visitaParaDetalle.pagos_sum_monto_total?.toString() || '0').toFixed(2)}</span>
                                            <div className="px-2 py-0.5 bg-emerald-500/10 text-emerald-600 rounded text-[8px] font-black uppercase tracking-widest border border-emerald-500/20">
                                                OK
                                            </div>
                                        </div>
                                    </div>
                                    <button 
                                        onClick={() => {
                                            setVisitaParaTicket(visitaParaDetalle);
                                            setVisitaParaDetalle(null);
                                        }}
                                        className="h-10 px-4 bg-emerald-600 text-white rounded-xl font-black uppercase text-[9px] tracking-widest flex items-center gap-2 hover:bg-emerald-700 transition-all active:scale-95 shadow-sm"
                                    >
                                        <Printer size={14} />
                                        Imprimir
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Modal para Ticket (Re-usando component TicketPago) */}
            {visitaParaTicket && (
                <TicketPago 
                    pago={visitaParaTicket.pagos[0] || { // Tomar el primer pago como referencia
                        id: visitaParaTicket.id,
                        created_at: visitaParaTicket.fecha_salida,
                        monto_total: parseFloat(visitaParaTicket.pagos_sum_monto_total?.toString() || '0'),
                        medio_pago: 'EFECTIVO' // Fallback si no hay pagos registrados (raro)
                    }}
                    cliente={visitaParaTicket.cliente}
                    consumos={visitaParaTicket.consumos}
                    llaves={visitaParaTicket.llaves}
                    onClose={() => setVisitaParaTicket(null)}
                />
            )}

            {/* Modal de ConfirmaciÃ³n de EliminaciÃ³n */}
            {idParaEliminar && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-emerald-950/80 animate-fade-in">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-md p-8 shadow-2xl animate-scale-in border border-rose-100 flex flex-col items-center text-center">
                        <div className="w-20 h-20 bg-rose-50 rounded-3xl flex items-center justify-center text-rose-500 mb-6 border border-rose-100 shadow-inner">
                            <Trash2 size={40} />
                        </div>
                        <h3 className="text-xl font-black text-gray-800 tracking-tight uppercase leading-tight mb-4">¿Eliminar Historial?</h3>
                        <p className="text-sm text-gray-500 font-medium mb-8 leading-relaxed">
                            Esta acción creará una <span className="text-rose-600 font-bold">SALIDA de dinero</span> en la caja actual y devolverá los productos al stock.
                        </p>
                        <div className="flex gap-3 w-full">
                            <button 
                                onClick={() => setIdParaEliminar(null)}
                                className="flex-1 h-14 bg-gray-100 text-gray-500 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-gray-200 transition-all active:scale-95"
                                disabled={confirmingDelete}
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={handleDelete}
                                className="flex-1 h-14 bg-rose-600 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-rose-700 transition-all active:scale-95 shadow-lg shadow-rose-600/20 flex items-center justify-center gap-2"
                                disabled={confirmingDelete}
                            >
                                {confirmingDelete ? <Loader2 size={16} className="animate-spin" /> : 'Sí, Eliminar'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default VisitasFinalizadas;

