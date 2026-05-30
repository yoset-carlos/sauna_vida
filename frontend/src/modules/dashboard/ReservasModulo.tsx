import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Calendar as CalendarIcon, Plus, Clock, Users, X, Save, Loader2, Trash2, LayoutList, ChevronLeft, ChevronRight } from 'lucide-react';

interface Reserva {
    id: number;
    cliente: {
        nombre: string;
        dni: string;
    };
    fecha_reserva: string;
    numero_personas: number;
    adelanto: string;
    observaciones: string;
    estado: string;
    servicios: { id: number, nombre: string, precio: string }[];
}

const ReservasModulo = () => {
    const [reservas, setReservas] = useState<Reserva[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);
    const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

    // Calendar State
    const [currentDate, setCurrentDate] = useState(new Date());

    const fetchReservas = async () => {
        try {
            const res = await api.get('/reservas');
            setReservas(res.data);
        } catch (error) {
            console.error('Error al cargar reservas:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReservas();
    }, []);

    const handleCancel = async (id: number) => {
        if (confirm('Â¿EstÃ¡s seguro de cancelar esta reserva?')) {
            try {
                await api.post(`/reservas/${id}/cancelar`);
                fetchReservas();
            } catch (error) {
                alert('Error al cancelar reserva');
            }
        }
    };

    // Funciones de Calendario
    const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
    const getFirstDayOfMonth = (year: number, month: number) => {
        let day = new Date(year, month, 1).getDay();
        return day === 0 ? 6 : day - 1; // Ajustar para que Lunes sea 0
    };

    const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
    const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));

    const renderCalendar = () => {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const daysInMonth = getDaysInMonth(year, month);
        const firstDay = getFirstDayOfMonth(year, month);
        const monthName = currentDate.toLocaleString('es-ES', { month: 'long' });

        const days = [];
        for (let i = 0; i < firstDay; i++) {
            days.push(<div key={`empty-${i}`} className="p-4 border border-sky-50 opacity-20 bg-sky-50/10"></div>);
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dayReservas = reservas.filter(r => r.fecha_reserva.startsWith(dateStr));
            const isToday = new Date().toISOString().split('T')[0] === dateStr;

            days.push(
                <div key={day} className={`p-4 border border-sky-50 min-h-[140px] transition-colors hover:bg-sky-50/50 flex flex-col group ${isToday ? 'bg-sky-500/5 border-sky-500/30 shadow-[inset_0_0_20px_rgba(14,165,233,0.05)]' : 'bg-white'}`}>
                    <div className="flex justify-between items-start mb-3">
                        <span className={`text-sm font-black ${isToday ? 'text-sky-500 bg-sky-500/10 w-8 h-8 rounded-full flex items-center justify-center' : 'text-sky-200'}`}>{day}</span>
                        {dayReservas.length > 0 && (
                            <span className="px-2 h-6 rounded-full bg-sky-500/20 border border-sky-500/30 text-sky-400 flex items-center justify-center text-[10px] font-black group-hover:bg-sky-500 group-hover:text-white transition-all">
                                {dayReservas.length} {dayReservas.length === 1 ? 'Res' : 'Reses'}
                            </span>
                        )}
                    </div>
                    <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar pr-1">
                        {dayReservas.map(res => (
                            <div key={res.id} className="text-[10px] bg-sky-500/5 px-2 py-2 rounded-xl border border-sky-100 truncate flex flex-col gap-0.5 group/item hover:border-sky-500/40 hover:bg-sky-500/10 transition-all cursor-pointer" title={`${res.cliente.nombre} - ${new Date(res.fecha_reserva).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}>
                                <div className="flex items-center gap-1.5 w-full">
                                    <div className="w-1.5 h-1.5 rounded-full bg-sky-500 group-hover/item:animate-pulse"></div>
                                    <span className="text-sky-950 font-black">{new Date(res.fecha_reserva).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                                <span className="text-sky-400 font-bold truncate pl-3">{res.cliente.nombre}</span>
                            </div>
                        ))}
                    </div>
                </div>
            );
        }

        return (
            <div className="bg-transparent backdrop-blur-[1px] rounded-3xl border-4 border-black/80 overflow-hidden flex flex-col animate-fade-in shadow-xl">
                <div className="p-6 border-b border-black/10 flex items-center justify-between bg-transparent">
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2">
                            <button onClick={prevMonth} className="w-10 h-10 rounded-xl bg-sky-500/5 hover:bg-sky-500/10 text-sky-500 flex items-center justify-center transition-colors active:scale-90 border border-sky-100"><ChevronLeft size={20} /></button>
                            <button onClick={nextMonth} className="w-10 h-10 rounded-xl bg-sky-500/5 hover:bg-sky-500/10 text-sky-500 flex items-center justify-center transition-colors active:scale-90 border border-sky-100"><ChevronRight size={20} /></button>
                        </div>
                        <h4 className="text-2xl font-black text-sky-950 capitalize tracking-tighter">{monthName} <span className="text-sky-300">{year}</span></h4>
                    </div>
                    <button onClick={() => setCurrentDate(new Date())} className="px-6 h-10 bg-white/5 hover:bg-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-stone-400 hover:text-white transition-all border border-white/5 active:scale-95">
                        Volver a Hoy
                    </button>
                </div>
                <div className="grid grid-cols-7 text-center border-b border-sky-50 bg-sky-50">
                    {['Lunes', 'Martes', 'MiÃ©rcoles', 'Jueves', 'Viernes', 'SÃ¡bado', 'Domingo'].map(d => (
                        <div key={d} className="py-4 text-[9px] font-black text-sky-300 uppercase tracking-widest">{d}</div>
                    ))}
                </div>
                <div className="grid grid-cols-7 flex-1">
                    {days}
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-8 animate-fade-in relative pb-12">
            <div className="flex flex-col gap-6 border-b border-white/5 pb-8">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                    <div>
                        <h3 className="text-2xl font-black text-sky-950 tracking-tighter leading-none">Reservas & Agenda</h3>
                        <div className="flex items-center gap-2 mt-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse"></div>
                            <p className="text-stone-500 text-[8px] font-black uppercase tracking-[0.3em]">PlanificaciÃ³n de Clientes</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 flex-wrap w-full xl:w-auto">
                        <div className="flex p-1 bg-white border border-sky-100 rounded-2xl w-full sm:w-auto shadow-sm">
                            <button
                                onClick={() => setViewMode('list')}
                                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 h-10 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'list' ? 'bg-sky-500 text-white shadow-lg' : 'text-sky-300 hover:text-sky-500 hover:bg-sky-50'}`}
                            >
                                <LayoutList size={16} /> Lista
                            </button>
                            <button
                                onClick={() => setViewMode('calendar')}
                                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 h-10 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'calendar' ? 'bg-sky-500 text-white shadow-lg' : 'text-sky-300 hover:text-sky-500 hover:bg-sky-50'}`}
                            >
                                <CalendarIcon size={16} /> Calendario
                            </button>
                        </div>

                        <button
                            onClick={() => setShowAddModal(true)}
                            className="bg-sky-500 hover:bg-sky-600 text-white h-12 px-6 rounded-2xl shadow-lg shadow-sky-500/20 transition-all active:scale-95 font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-3 group w-full sm:w-auto shrink-0"
                        >
                            <Plus size={18} className="group-hover:rotate-90 transition-transform" />
                            <span>Nueva Reserva</span>
                        </button>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-24 text-white/5">
                    <Loader2 className="w-12 h-12 animate-spin mb-4 text-sky-500" />
                    <p className="font-black text-[8px] uppercase tracking-[0.4em] animate-pulse">Cargando Agenda</p>
                </div>
            ) : viewMode === 'list' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-fade-in">
                    {reservas.length === 0 ? (
                        <div className="col-span-full glass-card p-16 rounded-3xl border border-sky-100 flex flex-col items-center text-center bg-white/40">
                            <CalendarIcon className="text-sky-100 mb-6 animate-pulse" size={64} />
                            <p className="text-sky-300 font-black uppercase tracking-[0.4em] text-[10px]">Sin Reservas Pendientes</p>
                        </div>
                    ) : (
                        reservas.map((res) => (
                            <div key={res.id} className="glass-card p-6 rounded-3xl border border-sky-50 hover:border-sky-500/30 transition-all group overflow-hidden relative active:scale-[0.98] duration-500 flex flex-col h-full">
                                <div className="absolute top-0 right-0 p-6 text-sky-500/5 group-hover:text-sky-500/10 transition-colors pointer-events-none">
                                    <CalendarIcon size={64} strokeWidth={1} />
                                </div>

                                <div className="relative z-10 flex flex-col h-full">
                                    <div className="flex justify-between items-start mb-6">
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 bg-sky-500/5 rounded-2xl flex items-center justify-center text-sky-400 border border-sky-100 group-hover:bg-sky-500 group-hover:text-white transition-all duration-700">
                                                <Users size={20} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h4 className="text-sm font-black text-sky-950 tracking-tight truncate leading-tight">{res.cliente.nombre}</h4>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-stone-600 text-[9px] font-black uppercase tracking-widest truncate">DNI: {res.cliente.dni}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4 mb-6">
                                        <div className="bg-sky-500/5 p-4 rounded-2xl border border-sky-50">
                                            <p className="text-[8px] font-black text-sky-300 uppercase tracking-widest mb-1.5">Fecha & DÃ­a</p>
                                            <div className="flex items-center gap-2 text-sky-950">
                                                <CalendarIcon size={14} className="text-sky-500" />
                                                <span className="text-xs font-black tracking-tight">
                                                    {new Date(res.fecha_reserva).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="bg-sky-500/5 p-4 rounded-2xl border border-sky-50">
                                            <p className="text-[8px] font-black text-sky-300 uppercase tracking-widest mb-1.5">Hora Pactada</p>
                                            <div className="flex items-center gap-2 text-sky-950">
                                                <Clock size={14} className="text-blue-500" />
                                                <span className="text-xs font-black tracking-tight">
                                                    {new Date(res.fecha_reserva).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {res.servicios && res.servicios.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 mb-6">
                                            {res.servicios.map(s => (
                                                <span key={s.id} className="px-3 py-1 bg-sky-500/5 text-sky-400 text-[8px] font-black uppercase tracking-widest rounded-lg border border-sky-100 truncate max-w-full">
                                                    {s.nombre}
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    {res.observaciones && (
                                        <div className="mb-6 p-4 bg-amber-500/5 border border-amber-500/10 rounded-xl">
                                            <p className="text-amber-500/60 text-[10px] italic line-clamp-2">"{res.observaciones}"</p>
                                        </div>
                                    )}

                                    <div className="mt-auto flex gap-4 items-center pt-2">
                                        <button
                                            onClick={() => handleCancel(res.id)}
                                            className="h-10 w-10 rounded-xl bg-white hover:bg-red-50 text-sky-200 hover:text-red-500 border border-sky-100 hover:border-red-500/20 transition-all flex items-center justify-center shrink-0 active:scale-90 shadow-sm"
                                            title="Cancelar Reserva"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                        <div className="flex-1 h-10 rounded-xl bg-sky-500/5 border border-sky-100 flex items-center justify-between px-4">
                                            <span className="text-[8px] font-black text-sky-300 uppercase tracking-[0.2em]">Adelanto</span>
                                            <span className="text-sm font-black text-sky-950 leading-none">S/ {parseFloat(res.adelanto).toFixed(2)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            ) : (
                renderCalendar()
            )}

            {showAddModal && <AddReservaModal onClose={() => setShowAddModal(false)} onSuccess={() => { setShowAddModal(false); fetchReservas(); }} />}
        </div>
    );
};

const AddReservaModal = ({ onClose, onSuccess }: { onClose: () => void, onSuccess: () => void }) => {
    const [services, setServices] = useState<{ id: number, nombre: string, precio: string }[]>([]);
    const [selectedServices, setSelectedServices] = useState<number[]>([]);
    const [form, setForm] = useState({
        dni: '',
        nombre: '',
        fecha: '',
        hora: '',
        personas: '1',
        adelanto: '0',
        observaciones: ''
    });
    const [saving, setSaving] = useState(false);
    const [searchingDni, setSearchingDni] = useState(false);

    useEffect(() => {
        api.get('/servicios').then(res => setServices(res.data));
    }, []);

    useEffect(() => {
        if (form.dni.length === 8) {
            buscarDni();
        }
    }, [form.dni]);

    const buscarDni = async () => {
        setSearchingDni(true);
        try {
            const res = await api.get(`/clientes/buscar/${form.dni}`);
            setForm(prev => ({
                ...prev,
                nombre: res.data.cliente.nombre
            }));
        } catch (error: any) {
            if (error.response?.status !== 404) {
                console.error('Error al buscar DNI:', error);
            }
        } finally {
            setSearchingDni(false);
        }
    };

    const toggleService = (id: number) => {
        setSelectedServices(prev =>
            prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]
        );
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.post('/reservas', {
                dni: form.dni,
                nombre: form.nombre,
                fecha_reserva: `${form.fecha} ${form.hora}`,
                numero_personas: parseInt(form.personas),
                adelanto: parseFloat(form.adelanto),
                observaciones: form.observaciones,
                servicio_ids: selectedServices
            });
            onSuccess();
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al guardar reserva');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#064e3b]/80  px-4">
            <div className="glass-card max-w-lg w-full rounded-[2rem] border border-sky-100 p-6 space-y-6 animate-slide-up bg-white">
                <div className="flex justify-between items-center bg-sky-500/5 -mx-6 -mt-6 p-6 rounded-t-[2rem] border-b border-sky-50">
                    <div>
                        <h2 className="text-xl font-black text-sky-950 tracking-tight">Nueva Reserva</h2>
                        <p className="text-[10px] font-black uppercase tracking-widest text-sky-300 mt-1">Programar Cita</p>
                    </div>
                    <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/5 text-stone-400 hover:text-white hover:bg-white/10 transition-colors">
                        <X size={16} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5 relative group">
                            <label className="text-[8px] font-black uppercase tracking-widest text-sky-200">DNI</label>
                            <input
                                required
                                maxLength={8}
                                className="w-full bg-white border border-sky-100 rounded-xl h-10 px-4 text-xs text-sky-950 focus:border-sky-500/50 outline-none pr-10"
                                value={form.dni}
                                onChange={e => setForm({ ...form, dni: e.target.value })}
                            />
                            <div className="absolute right-3 top-[26px]">
                                {searchingDni ? <Loader2 className="animate-spin text-sky-500" size={14} /> : null}
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[8px] font-black uppercase tracking-widest text-sky-200">Nombre</label>
                            <input required className="w-full bg-white border border-sky-100 rounded-xl h-10 px-4 text-xs text-sky-950 focus:border-sky-500/50 outline-none transition-colors" value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[8px] font-black uppercase tracking-widest text-stone-500">Fecha</label>
                            <input type="date" required className="w-full bg-white/5 border border-white/10 rounded-xl h-10 px-4 text-xs text-stone-300 focus:border-sky-500/50 outline-none [color-scheme:dark]" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[8px] font-black uppercase tracking-widest text-stone-500">Hora</label>
                            <input type="time" required className="w-full bg-white/5 border border-white/10 rounded-xl h-10 px-4 text-xs text-stone-300 focus:border-sky-500/50 outline-none [color-scheme:dark]" value={form.hora} onChange={e => setForm({ ...form, hora: e.target.value })} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[8px] font-black uppercase tracking-widest text-stone-500">Num. Personas</label>
                            <input type="number" min="1" required className="w-full bg-white/5 border border-white/10 rounded-xl h-10 px-4 text-xs text-white focus:border-sky-500/50 outline-none" value={form.personas} onChange={e => setForm({ ...form, personas: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[8px] font-black uppercase tracking-widest text-stone-500">Adelanto (S/)</label>
                            <input type="number" step="0.1" className="w-full bg-white/5 border border-white/10 rounded-xl h-10 px-4 text-xs text-white focus:border-sky-500/50 outline-none" value={form.adelanto} onChange={e => setForm({ ...form, adelanto: e.target.value })} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[8px] font-black uppercase tracking-widest text-stone-500">Servicios</label>
                        <div className="flex flex-wrap gap-2 p-3 bg-white/[0.02] rounded-xl border border-white/5">
                            {services.map(s => (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => toggleService(s.id)}
                                    className={`px-3 py-1.5 rounded-lg text-[10px] uppercase font-black tracking-widest transition-all border ${selectedServices.includes(s.id)
                                        ? 'bg-sky-500/20 text-sky-400 border-sky-500/30'
                                        : 'bg-white/5 text-stone-500 border-white/5 hover:border-white/20 hover:text-stone-300'
                                        }`}
                                >
                                    {s.nombre}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[8px] font-black uppercase tracking-widest text-sky-200">Observaciones</label>
                        <textarea className="w-full bg-white border border-sky-100 rounded-xl p-3 text-xs text-sky-950 focus:border-sky-500/50 outline-none min-h-[60px] custom-scrollbar" value={form.observaciones} onChange={e => setForm({ ...form, observaciones: e.target.value })} />
                    </div>

                    <button
                        className="w-full h-12 bg-sky-500 hover:bg-sky-600 rounded-xl text-white font-black text-[10px] uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 active:scale-95 shadow-lg shadow-sky-500/20 mt-2"
                        disabled={saving || searchingDni}
                    >
                        {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                        Guardar Reserva
                    </button>
                </form>
            </div>
        </div>
    );
};

export default ReservasModulo;



