import React, { useState, useEffect } from 'react';
import { Key, PackageOpen, Plus, Loader2, Save, Trash2, Edit2, RotateCcw, AlertTriangle } from 'lucide-react';
import api from '../../api/axios';
import { APP_VERSION, APP_VERSION_FECHA } from '../../version';
import { usePermissions } from '../../hooks/usePermissions';

interface Llave {
    id: number;
    numero: number;
    estado: 'disponible' | 'en uso' | 'mantenimiento' | 'perdido';
}

interface Servicio {
    id: number;
    nombre: string;
    precio: string;
    duracion_minutos?: number;
    control_tiempo?: boolean;
}

const ConfiguracionModulo = () => {
    const { can } = usePermissions();
    const [activeTab, setActiveTab] = useState<'llaves' | 'servicios'>('llaves');
    
    // Llaves State
    const [llaves, setLlaves] = useState<Llave[]>([]);
    const [llavesLoading, setLlavesLoading] = useState(false);
    
    // Add Lote Llaves
    const [addLlaveStart, setAddLlaveStart] = useState('');
    const [addLlaveEnd, setAddLlaveEnd] = useState('');
    const [isAddingLlaves, setIsAddingLlaves] = useState(false);

    // Servicios State
    const [servicios, setServicios] = useState<Servicio[]>([]);
    const [serviciosLoading, setServiciosLoading] = useState(false);
    
    // Formulario Servicios
    const [isServicioModalOpen, setIsServicioModalOpen] = useState(false);
    const [editingServicio, setEditingServicio] = useState<Servicio | null>(null);
    const [servicioForm, setServicioForm] = useState({ 
        nombre: '', 
        precio: '', 
        duracion_minutos: '0',
        control_tiempo: false 
    });
    const [isSavingServicio, setIsSavingServicio] = useState(false);

    useEffect(() => {
        if (activeTab === 'llaves') fetchLlaves();
        else fetchServicios();
    }, [activeTab]);

    const fetchLlaves = async () => {
        setLlavesLoading(true);
        try {
            const res = await api.get('/llaves');
            setLlaves(res.data);
        } catch (error) {
            console.error('Error fetching llaves', error);
        } finally {
            setLlavesLoading(false);
        }
    };

    const fetchServicios = async () => {
        setServiciosLoading(true);
        try {
            const res = await api.get('/servicios');
            setServicios(res.data);
        } catch (error) {
            console.error('Error fetching servicios', error);
        } finally {
            setServiciosLoading(false);
        }
    };

    // --- LLAVES ACTIONS ---
    const handleCrearRangoLlaves = async (e: React.FormEvent) => {
        e.preventDefault();
        const start = parseInt(addLlaveStart);
        const end = parseInt(addLlaveEnd);
        
        if (!start || !end || start > end) {
            alert('Por favor ingrese un rango válido. Ej: 1 hasta 10');
            return;
        }

        setIsAddingLlaves(true);
        try {
            const res = await api.post('/llaves', { inicio: start, fin: end });
            alert(res.data.message);
            setAddLlaveStart('');
            setAddLlaveEnd('');
            fetchLlaves();
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al crear llaves');
        } finally {
            setIsAddingLlaves(false);
        }
    };

    const handleActualizarEstadoLlave = async (id: number, nuevoEstado: string) => {
        try {
            await api.put(`/llaves/${id}`, { estado: nuevoEstado });
            fetchLlaves();
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al actualizar el estado de la llave');
        }
    };

    const handleEliminarLlave = async (id: number) => {
        if (!confirm('¿Estás seguro de que deseas eliminar esta llave permanentemente?')) return;
        try {
            await api.delete(`/llaves/${id}`);
            fetchLlaves();
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al eliminar llave');
        }
    };

    // --- SERVICIOS ACTIONS ---
    const handleSaveServicio = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSavingServicio(true);
        try {
            if (editingServicio) {
                await api.put(`/servicios/${editingServicio.id}`, servicioForm);
            } else {
                await api.post('/servicios', servicioForm);
            }
            setIsServicioModalOpen(false);
            fetchServicios();
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al guardar servicio. Verifique los campos.');
        } finally {
            setIsSavingServicio(false);
        }
    };

    const handleEliminarServicio = async (id: number) => {
        if (!confirm('¿Eliminar servicio? No se puede deshacer y puede afectar tickets pasados.')) return;
        try {
            await api.delete(`/servicios/${id}`);
            fetchServicios();
        } catch (error: any) {
            alert(error.response?.data?.message || 'Error al eliminar servicio');
        }
    };

    return (
        <div className="space-y-8 animate-fade-in pb-12 w-full max-w-6xl mx-auto">
            <div className="flex items-center gap-4 border-b border-emerald-200/40 pb-6">
                <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                    <PackageOpen size={24} />
                </div>
                <div>
                    <h3 className="text-3xl font-black text-emerald-950 tracking-tighter">Configuración</h3>
                    <p className="text-emerald-600 text-[10px] font-black uppercase tracking-[0.3em] mt-1">
                        Llaves y Servicios del Sistema
                    </p>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-4 p-1 bg-emerald-50 rounded-2xl w-fit border border-emerald-100">
                <button
                    onClick={() => setActiveTab('llaves')}
                    className={`px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${
                        activeTab === 'llaves' 
                            ? 'bg-emerald-600 text-white shadow-sm' 
                            : 'text-emerald-700 hover:text-emerald-900'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        <Key size={14} />
                        Gestión de Llaves
                    </div>
                </button>
                <button
                    onClick={() => setActiveTab('servicios')}
                    className={`px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${
                        activeTab === 'servicios' 
                            ? 'bg-emerald-600 text-white shadow-sm' 
                            : 'text-emerald-700 hover:text-emerald-900'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        <PackageOpen size={14} />
                        Catálogo de Servicios
                    </div>
                </button>
            </div>

            {/* Content: Llaves */}
            {activeTab === 'llaves' && (
                <div className={`grid grid-cols-1 ${can('llaves.crear') ? 'lg:grid-cols-[300px_1fr]' : ''} gap-6 animate-fade-in`}>
                    {/* Añadir Llaves form */}
                    {can('llaves.crear') && (
                    <div className="bg-white p-6 rounded-[2rem] border border-emerald-100 shadow-sm h-fit">
                        <h4 className="text-sm font-black uppercase tracking-widest text-emerald-900 mb-6 flex items-center gap-2">
                            <Plus size={16} className="text-emerald-500" /> Añadir Llaves
                        </h4>
                        <form onSubmit={handleCrearRangoLlaves} className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-emerald-600 uppercase tracking-widest block mb-2">Desde la Llave N°</label>
                                <input 
                                    type="number" 
                                    min="1"
                                    required
                                    className="w-full bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 text-emerald-900 font-bold focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                                    placeholder="Ej: 1"
                                    value={addLlaveStart}
                                    onChange={e => setAddLlaveStart(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-emerald-600 uppercase tracking-widest block mb-2">Hasta la Llave N° (Inclusive)</label>
                                <input 
                                    type="number" 
                                    min="1"
                                    required
                                    className="w-full bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 text-emerald-900 font-bold focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                                    placeholder="Ej: 100"
                                    value={addLlaveEnd}
                                    onChange={e => setAddLlaveEnd(e.target.value)}
                                />
                            </div>
                            <p className="text-[10px] text-emerald-400 italic font-medium leading-relaxed">
                                Si necesitas añadir 1 sola llave, pon el mismo número en ambos campos. 
                                Las llaves repetidas serán ignoradas automáticamente.
                            </p>
                            <button
                                type="submit"
                                disabled={isAddingLlaves}
                                className="w-full mt-4 bg-emerald-500 hover:bg-emerald-600 active:scale-95 transition-all outline-none text-white py-3 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-sm disabled:opacity-50 flex justify-center items-center gap-2"
                            >
                                {isAddingLlaves ? <Loader2 className="animate-spin" size={16} /> : <><Plus size={16} /> Generar Llaves</>}
                            </button>
                        </form>
                    </div>
                    )}

                    {/* Lista de llaves */}
                    <div className="bg-white p-6 rounded-[2rem] border border-emerald-100 shadow-sm">
                        <div className="flex justify-between items-center mb-6">
                            <h4 className="text-sm font-black uppercase tracking-widest text-emerald-900 flex items-center gap-2">
                                <Key size={16} className="text-emerald-500" /> Inventario de Llaves
                            </h4>
                            <div className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                                Total Registradas: {llaves.length}
                            </div>
                        </div>

                        {llavesLoading ? (
                            <div className="flex justify-center p-12"><Loader2 className="animate-spin text-emerald-500" /></div>
                        ) : (
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-3 max-h-[600px] overflow-y-auto custom-scrollbar p-2">
                                {llaves.map(llave => {
                                    const isPerdido = llave.estado === 'perdido';
                                    const isEnUso = llave.estado === 'en uso';
                                    const isMantenimiento = llave.estado === 'mantenimiento';
                                    
                                    return (
                                        <div key={llave.id} className={`group relative flex flex-col items-center p-3 rounded-2xl border-2 transition-all duration-300
                                            ${isPerdido ? 'bg-rose-50 border-rose-200 text-rose-600' :
                                              isEnUso ? 'bg-emerald-100 border-emerald-300 text-emerald-700' :
                                              isMantenimiento ? 'bg-amber-50 border-amber-200 text-amber-600' :
                                              'bg-emerald-50 border-emerald-100 hover:border-emerald-300 text-emerald-800'}
                                        `}>
                                            <span className="text-lg font-black tracking-tighter">{llave.numero}</span>
                                            <span className="text-[8px] font-black uppercase tracking-widest opacity-60">
                                                {llave.estado}
                                            </span>

                                            {/* Hover Actions */}
                                            <div className="absolute inset-0 bg-black/60  rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col items-center justify-center gap-1.5 pointer-events-none group-hover:pointer-events-auto p-1">
                                                {!isEnUso && can('llaves.administrar_estado') && (
                                                    <button 
                                                        onClick={() => handleEliminarLlave(llave.id)}
                                                        className="w-full text-center py-1 bg-rose-500 hover:bg-rose-600 text-white rounded font-bold text-[8px] uppercase tracking-widest"
                                                    >
                                                        Eliminar
                                                    </button>
                                                )}
                                                {isPerdido && can('llaves.reponer') && (
                                                    <button 
                                                        onClick={() => handleActualizarEstadoLlave(llave.id, 'disponible')}
                                                        className="w-full text-center py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded font-bold text-[8px] uppercase tracking-widest"
                                                    >
                                                        Reponer (Dar Alta)
                                                    </button>
                                                )}
                                                {!isPerdido && llave.estado !== 'mantenimiento' && !isEnUso && can('llaves.administrar_estado') && (
                                                    <button 
                                                        onClick={() => handleActualizarEstadoLlave(llave.id, 'mantenimiento')}
                                                        className="w-full text-center py-1 bg-amber-500 hover:bg-amber-600 text-white rounded font-bold text-[8px] uppercase tracking-widest"
                                                    >
                                                        Mantenimiento
                                                    </button>
                                                )}
                                                {isMantenimiento && can('llaves.administrar_estado') && (
                                                    <button 
                                                        onClick={() => handleActualizarEstadoLlave(llave.id, 'disponible')}
                                                        className="w-full text-center py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded font-bold text-[8px] uppercase tracking-widest"
                                                    >
                                                        Activar
                                                    </button>
                                                )}
                                                {isEnUso && (
                                                    <span className="text-white text-[8px] font-black text-center tracking-widest uppercase px-1">En control de cuenta</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    
                    {/* Control de Llaves Perdidas */}
                    <div className="lg:col-span-2 bg-white p-6 rounded-[2rem] border border-emerald-100 shadow-sm mt-6">
                        <div className="flex justify-between items-center mb-6">
                            <h4 className="text-sm font-black uppercase tracking-widest text-emerald-900 flex items-center gap-2">
                                <AlertTriangle size={16} className="text-rose-500" /> Control de Llaves Perdidas
                            </h4>
                            <div className="text-[10px] font-black uppercase tracking-widest text-rose-500 bg-rose-50 px-3 py-1 rounded-lg border border-rose-100">
                                Perdidas actualmente: {llaves.filter(l => l.estado === 'perdido').length}
                            </div>
                        </div>

                        {llaves.filter(l => l.estado === 'perdido').length === 0 ? (
                            <p className="text-xs text-emerald-600/50 italic text-center py-8">No hay llaves reportadas como perdidas actualmente.</p>
                        ) : (
                            <div className="overflow-x-auto custom-scrollbar">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-emerald-100">
                                            <th className="py-3 text-[10px] font-black text-emerald-800 uppercase tracking-wider">N° Llave</th>
                                            <th className="py-3 text-[10px] font-black text-emerald-800 uppercase tracking-wider">Último Cliente</th>
                                            <th className="py-3 text-[10px] font-black text-emerald-800 uppercase tracking-wider">DNI</th>
                                            <th className="py-3 text-[10px] font-black text-emerald-800 uppercase tracking-wider">Fecha Pérdida</th>
                                            <th className="py-3 text-[10px] font-black text-emerald-800 uppercase tracking-wider text-right">Acción</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {llaves.filter(l => l.estado === 'perdido').map(llave => {
                                            const ultimaVisita = (llave as any).visitas?.[0];
                                            const cliente = ultimaVisita?.cliente;
                                            const fecha = ultimaVisita ? new Date(ultimaVisita.created_at).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A';
                                            
                                            return (
                                                <tr key={llave.id} className="border-b border-emerald-100/50 hover:bg-gray-50/50">
                                                    <td className="py-3 text-sm font-black text-emerald-950">#{llave.numero}</td>
                                                    <td className="py-3 text-xs font-bold text-gray-800">{cliente?.nombre || 'N/A'}</td>
                                                    <td className="py-3 text-xs text-gray-600 font-bold">{cliente?.dni || 'N/A'}</td>
                                                    <td className="py-3 text-xs text-gray-500 font-medium">{fecha}</td>
                                                    <td className="py-3 text-right">
                                                        {can('llaves.reponer') && (
                                                            <button
                                                                onClick={() => handleActualizarEstadoLlave(llave.id, 'disponible')}
                                                                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[9px] uppercase tracking-widest transition-all active:scale-95"
                                                            >
                                                                Reponer Llave
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Content: Servicios */}
            {activeTab === 'servicios' && (
                <div className="bg-white p-6 rounded-[2rem] border border-emerald-100 shadow-sm animate-fade-in">
                    <div className="flex justify-between items-center mb-6">
                        <h4 className="text-sm font-black uppercase tracking-widest text-emerald-900 flex items-center gap-2">
                            <PackageOpen size={16} className="text-emerald-500" /> Lista de Servicios Generales
                        </h4>
                        {can('servicios.crear') && (
                        <button
                            onClick={() => {
                                setEditingServicio(null);
                                setServicioForm({ 
                                    nombre: '', 
                                    precio: '', 
                                    duracion_minutos: '0', 
                                    control_tiempo: false 
                                });
                                setIsServicioModalOpen(true);
                            }}
                            className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-all text-white px-4 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm flex items-center gap-2"
                        >
                            <Plus size={14} /> Nuevo Servicio
                        </button>
                        )}
                    </div>

                    {serviciosLoading ? (
                        <div className="flex justify-center p-12"><Loader2 className="animate-spin text-emerald-500" /></div>
                    ) : (
                        <div className="grid lg:grid-cols-2 gap-4">
                            {servicios.map(srv => {
                                const isRequiredHardcoded = ['Entrada Adulto', 'Entrada Niño'].includes(srv.nombre);
                                return (
                                <div key={srv.id} className="flex items-center justify-between p-4 bg-emerald-50 border border-emerald-100 rounded-2xl hover:bg-white hover:border-emerald-300 transition-all group">
                                    <div>
                                        <p className="font-black text-emerald-950 text-sm flex items-center gap-2">
                                            {srv.nombre} 
                                            {isRequiredHardcoded && <span className="px-2 py-0.5 bg-emerald-200 text-emerald-700 text-[8px] uppercase rounded-full tracking-widest">Esencial</span>}
                                            {srv.control_tiempo && <span className="px-2 py-0.5 bg-emerald-100 text-emerald-600 text-[8px] uppercase rounded-full tracking-widest flex items-center gap-1"><RotateCcw size={8} /> {srv.duracion_minutos} min</span>}
                                        </p>
                                        <p className="text-emerald-600 font-bold text-xs mt-0.5">S/ {parseFloat(srv.precio).toFixed(2)}</p>
                                    </div>
                                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {can('servicios.editar') && (
                                            <button 
                                                onClick={() => {
                                                    setEditingServicio(srv);
                                                    setServicioForm({ 
                                                        nombre: srv.nombre, 
                                                        precio: parseFloat(srv.precio).toString(),
                                                        duracion_minutos: (srv.duracion_minutos || 0).toString(),
                                                        control_tiempo: !!srv.control_tiempo
                                                    });
                                                    setIsServicioModalOpen(true);
                                                }}
                                                className="w-8 h-8 flex items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-all shadow-sm"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                        )}
                                        {!isRequiredHardcoded && can('servicios.desactivar') && (
                                            <button 
                                                onClick={() => handleEliminarServicio(srv.id)}
                                                className="w-8 h-8 flex items-center justify-center rounded-lg bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white transition-all shadow-sm"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )})}
                        </div>
                    )}
                </div>
            )}

            {/* Servicio Modal Form */}
            {isServicioModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-emerald-950/40  animate-fade-in">
                    <div className="bg-white rounded-[2rem] p-8 max-w-sm w-full shadow-2xl animate-slide-up">
                        <h4 className="text-lg font-black text-gray-800 mb-6">
                            {editingServicio ? 'Editar Servicio' : 'Nuevo Servicio'}
                        </h4>
                        <form onSubmit={handleSaveServicio} className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Nombre del Servicio</label>
                                <input 
                                    type="text" 
                                    required
                                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-800 font-bold focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                                    placeholder="Ej: Toalla extra"
                                    value={servicioForm.nombre}
                                    onChange={e => setServicioForm({...servicioForm, nombre: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Precio Fijo (S/)</label>
                                <input 
                                    type="number" 
                                    required
                                    min="0"
                                    step="0.10"
                                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-800 font-bold focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                                    placeholder="0.00"
                                    value={servicioForm.precio}
                                    onChange={e => setServicioForm({...servicioForm, precio: e.target.value})}
                                />
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] font-black text-emerald-600 uppercase tracking-widest block mb-2">Duración (min)</label>
                                    <input 
                                        type="number" 
                                        required
                                        min="0"
                                        className="w-full bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-3 text-emerald-900 font-bold focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                                        placeholder="0"
                                        value={servicioForm.duracion_minutos}
                                        onChange={e => setServicioForm({...servicioForm, duracion_minutos: e.target.value, control_tiempo: parseInt(e.target.value) > 0})}
                                    />
                                </div>
                                <div className="flex flex-col justify-end">
                                    <label className="flex items-center gap-2 p-3 bg-gray-50 border border-gray-200 rounded-xl cursor-pointer hover:bg-gray-100 transition-all">
                                        <input 
                                            type="checkbox"
                                            className="w-4 h-4 rounded text-violet-500 focus:ring-violet-500"
                                            checked={servicioForm.control_tiempo}
                                            onChange={e => setServicioForm({...servicioForm, control_tiempo: e.target.checked})}
                                        />
                                        <span className="text-[9px] font-black text-gray-600 uppercase tracking-widest">Control Tiempo</span>
                                    </label>
                                </div>
                            </div>
                            <div className="flex gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsServicioModalOpen(false)}
                                    className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingServicio}
                                    className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {isSavingServicio ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                    Guardar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Saber qué versión está instalada es lo primero que hace falta cuando alguien
                reporta que "el sistema no tiene tal cosa". */}
            <p className="text-center text-[10px] font-black uppercase tracking-widest text-gray-300 pt-6">
                Sauna Vida y Salud · versión {APP_VERSION} · {APP_VERSION_FECHA}
            </p>
        </div>
    );
};

export default ConfiguracionModulo;

