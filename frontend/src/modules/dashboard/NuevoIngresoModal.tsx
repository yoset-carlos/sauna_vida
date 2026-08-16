import React, { useState, useEffect, useRef } from 'react';
import api from '../../api/axios';
import { X, User as UserIcon, Users, Key, Search, Loader2, CheckCircle2, Phone, AlertCircle, Package, Zap, Plus, Minus, Trash2, Gift } from 'lucide-react';
import ComandaTicket from './ComandaTicket';

interface Item {
    id: number;
    nombre: string;
    precio: string;
    tipo: 'producto' | 'servicio';
    stock?: number;
    categoria?: string;
    requiere_preparacion?: boolean;
}

interface Llave {
    id: number;
    numero: number;
}

interface NuevoIngresoModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const NuevoIngresoModal = ({ onClose, onSuccess }: NuevoIngresoModalProps) => {
    const [loading, setLoading] = useState(false);
    const [searchingDni, setSearchingDni] = useState(false);
    const [llaves, setLlaves] = useState<Llave[]>([]);
    const [fetchingLlaves, setFetchingLlaves] = useState(true);
    const [llavesError, setLlavesError] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        dni: '',
        nombre: '',
        telefono: '',
        llaves_ids: [] as string[],
        cantidad_adultos: 1 as number | string,
        cantidad_ninos: 0 as number | string,
        consumos: [] as any[],
        monto_pago: 0 as number | string,
        medio_pago: 'Efectivo',
        is_invitado: false,
        is_solo_ducha: false
    });

    const [allItems, setAllItems] = useState<Item[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [fetchingItems, setFetchingItems] = useState(false);
    const consumoSearchRef = useRef<HTMLInputElement>(null);

    const [message, setMessage] = useState<{ text: string, type: 'error' | 'success' | 'warning' } | null>(null);
    const [showComanda, setShowComanda] = useState(false);
    const [comandaData, setComandaData] = useState<any>(null);
    const [visitaData, setVisitaData] = useState<any>(null);

    useEffect(() => {
        fetchLlaves();
        fetchItems();
    }, []);

    const fetchItems = async () => {
        setFetchingItems(true);
        try {
            const res = await api.get('/inventario');

            const filteredItems = res.data
                .filter((item: any) => !item.nombre.toLowerCase().includes('multa'))
                .map((item: any) => ({
                    id: item.id,
                    nombre: item.nombre,
                    precio: item.precio,
                    tipo: item.tipo === 'servicio' ? 'servicio' : 'producto',
                    stock: item.inventario?.stock_actual || 0,
                    categoria: item.categoria || (item.tipo === 'servicio' ? 'Servicio' : 'General'),
                    requiere_preparacion: item.requiere_preparacion === true || item.requiere_preparacion === 1 || item.requiere_preparacion === '1'
                }));

            setAllItems(filteredItems);
        } catch (error) {
            console.error('Error al cargar items:', error);
        } finally {
            setFetchingItems(false);
        }
    };

    useEffect(() => {
        if (formData.dni.length === 8) {
            buscarDni();
        }
    }, [formData.dni]);

    const fetchLlaves = async () => {
        setFetchingLlaves(true);
        setLlavesError(null);
        try {
            const res = await api.get('/llaves/disponibles');
            setLlaves(res.data);
        } catch (error: any) {
            console.error('Error al cargar llaves:', error);
            setLlavesError(error.response?.data?.message || 'Error al conectar con el servidor.');
        } finally {
            setFetchingLlaves(false);
        }
    };

    const buscarDni = async () => {
        setSearchingDni(true);
        setMessage(null);
        try {
            const res = await api.get(`/clientes/buscar/${formData.dni}`);
            setFormData(prev => ({
                ...prev,
                nombre: res.data.cliente.nombre,
                telefono: res.data.cliente.telefono || ''
            }));

            if (res.data.visita_activa) {
                setMessage({ text: res.data.message, type: 'warning' });
            }
        } catch (error: any) {
            if (error.response?.status !== 404) {
                console.error('Error al buscar DNI:', error);
            }
        } finally {
            setSearchingDni(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) return;

        setLoading(true);
        setMessage(null);

        const totalPersonas = (Number(formData.cantidad_adultos) || 0) + (Number(formData.cantidad_ninos) || 0);
        if (totalPersonas <= 0) {
            setMessage({ text: 'Debe ingresar al menos 1 persona (Adulto o Niño)', type: 'error' });
            setLoading(false);
            return;
        }

        const payload = {
            dni: formData.dni,
            nombre: formData.nombre,
            llaves_ids: formData.llaves_ids,
            telefono: formData.telefono,
            cantidad_adultos: formData.cantidad_adultos === '' ? 1 : parseInt(formData.cantidad_adultos.toString()),
            cantidad_ninos: formData.cantidad_ninos === '' ? 0 : parseInt(formData.cantidad_ninos.toString()),
            consumos: formData.consumos,
            monto_pago: formData.monto_pago === '' ? 0 : parseFloat(formData.monto_pago.toString()),
            medio_pago: formData.medio_pago,
            is_invitado: formData.is_invitado,
            is_solo_ducha: formData.is_solo_ducha
        };

        try {
            const res = await api.post('/ingresos', payload);
            setMessage({ type: 'success', text: 'Ingreso registrado correctamente' });
            
            const visit = res.data.visita;
            const prepItem = formData.consumos.find(c => c.requiere_preparacion);

            if (prepItem) {
                setVisitaData(visit);
                setComandaData({
                    itemNombre: prepItem.nombre,
                    cantidad: prepItem.cantidad
                });
                setShowComanda(true);
            } else {
                setTimeout(() => {
                    onSuccess();
                    onClose();
                }, 1000);
            }
        } catch (error: any) {
            setMessage({
                text: error.response?.data?.message || 'Error al registrar el ingreso',
                type: 'error'
            });
        } finally {
            setLoading(false);
        }
    };

    if (showComanda && comandaData && visitaData) {
        return (
            <ComandaTicket
                items={[{ cantidad: comandaData.cantidad, nombre: comandaData.itemNombre }]}
                clienteNombre={formData.nombre}
                llaves={visitaData.llaves?.map((l: any) => l.numero).join(', ') || 'N/A'}
                totalPersonas={(Number(formData.cantidad_adultos) || 0) + (Number(formData.cantidad_ninos) || 0)}
                hora={new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                onClose={() => {
                    setShowComanda(false);
                    onSuccess();
                    onClose();
                }}
                onPrintAndClose={() => {
                    setShowComanda(false);
                    onSuccess();
                    onClose();
                }}
            />
        );
    }

    const calculateTotal = () => {
        if (formData.is_invitado || formData.is_solo_ducha) {
            return formData.consumos.reduce((acc, item) => acc + (parseFloat(item.precio) * item.cantidad), 0);
        }
        const adultos = (parseInt(formData.cantidad_adultos?.toString() || '0')) * 10;
        const ninos = (parseInt(formData.cantidad_ninos?.toString() || '0')) * 5;
        const consumos = formData.consumos.reduce((acc, item) => acc + (parseFloat(item.precio) * item.cantidad), 0);
        return adultos + ninos + consumos;
    };

    const handleSetTotalPago = () => {
        setFormData(prev => ({ ...prev, monto_pago: calculateTotal() }));
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-6 bg-emerald-950/80 animate-fade-in overflow-y-auto">
            <div className="bg-white max-w-5xl w-full rounded-[2.5rem] shadow-2xl animate-slide-up relative my-auto border border-emerald-100 overflow-hidden">

                {/* Header */}
                <div className="p-8 border-b border-emerald-100 flex justify-between items-center relative z-10 bg-emerald-50/50">
                    <div className="flex gap-5 items-center">
                        <div className="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-emerald-600/20 rotate-3">
                            <UserIcon size={24} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-emerald-950 tracking-tight leading-tight">Acceso Cliente</h2>
                            <p className="text-emerald-600/60 font-black uppercase tracking-[0.2em] text-[9px] mt-1">Sincronización de Llave & Perfil</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-10 h-10 flex items-center justify-center bg-emerald-50 hover:bg-rose-100 rounded-xl text-emerald-400 hover:text-rose-500 transition-all duration-500"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-8 space-y-8 relative z-10">

                    {message && (
                        <div className={`p-4 rounded-3xl flex items-center gap-4 animate-fade-in ${
                            message.type === 'success' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' :
                            message.type === 'warning' ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' :
                                'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                        }`}>
                            {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                            <p className="text-[10px] font-black uppercase tracking-widest">{message.text}</p>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* Columna Izquierda: Datos Cliente */}
                        <div className="space-y-6">
                            <div className="space-y-2">
                                <div className="flex justify-between items-center ml-1">
                                    <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em]">Buscador Cliente (DNI / Llave)</label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFormData(prev => ({ ...prev, dni: '', nombre: '' }));
                                            const nameInput = document.getElementById('client-name-input');
                                            if (nameInput) nameInput.focus();
                                        }}
                                        className="text-[8px] font-black text-emerald-600 uppercase tracking-widest bg-emerald-50 px-2 py-1 rounded-lg hover:bg-emerald-600 hover:text-white transition-all"
                                    >
                                        Persona sin DNI
                                    </button>
                                </div>
                                <div className="relative group">
                                    <Search className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors duration-500 ${searchingDni ? 'text-emerald-600 animate-pulse' : 'text-emerald-300 group-focus-within:text-emerald-600'}`} size={16} />
                                    <input
                                        type="text"
                                        maxLength={12}
                                        className="w-full bg-emerald-50 border border-emerald-100 rounded-xl py-4 pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all duration-500 text-sm"
                                        placeholder="DNI o Nro. de Llave"
                                        value={formData.dni}
                                        onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                buscarDni();
                                            }
                                        }}
                                    />
                                    {formData.dni.length > 0 && formData.dni.length !== 8 && (
                                        <button
                                            type="button"
                                            onClick={buscarDni}
                                            className="absolute right-4 top-1/2 -translate-y-1/2 text-[8px] font-black text-emerald-600 uppercase tracking-widest bg-white/80 px-2 py-1 rounded-lg hover:bg-emerald-600 hover:text-white transition-all shadow-sm border border-emerald-100"
                                        >
                                            Buscar
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em] ml-1">Nombre Completo</label>
                                <div className="relative group">
                                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors duration-500" size={16} />
                                    <input
                                        id="client-name-input"
                                        type="text"
                                        className="w-full bg-emerald-50 border border-emerald-100 rounded-xl py-4 pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all duration-500 uppercase text-sm"
                                        placeholder="Nombre del cliente"
                                        value={formData.nombre}
                                        onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em] ml-1">Adultos</label>
                                    <div className="relative group">
                                        <Users className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors duration-500" size={16} />
                                        <input
                                            type="number"
                                            min="0"
                                            className="w-full bg-emerald-50 border border-emerald-100 rounded-xl py-4 pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all duration-500 text-sm"
                                            value={formData.cantidad_adultos}
                                            onChange={(e) => setFormData({ ...formData, cantidad_adultos: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em] ml-1">Niños</label>
                                    <div className="relative group">
                                        <Users className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors duration-500" size={16} />
                                        <input
                                            type="number"
                                            min="0"
                                            className="w-full bg-emerald-50 border border-emerald-100 rounded-xl py-4 pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all duration-500 text-sm"
                                            value={formData.cantidad_ninos}
                                            onChange={(e) => setFormData({ ...formData, cantidad_ninos: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Switches */}
                            <div className="pt-2 flex flex-col gap-3">
                                {/* Switch de Cortesía */}
                                <button
                                    type="button"
                                    onClick={() => setFormData({ ...formData, is_invitado: !formData.is_invitado })}
                                    className={`w-full p-4 rounded-2xl border-2 transition-all duration-500 flex items-center justify-between group ${
                                        formData.is_invitado 
                                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-600/20' 
                                        : 'bg-emerald-50/50 border-emerald-100 text-emerald-400 hover:border-emerald-300 hover:bg-emerald-100/50'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-xl transition-colors ${formData.is_invitado ? 'bg-white/20' : 'bg-white text-emerald-400 group-hover:text-emerald-600'}`}>
                                            <Gift size={20} className={formData.is_invitado ? 'animate-bounce' : ''} />
                                        </div>
                                        <div className="text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.is_invitado ? 'text-white' : 'text-emerald-800'}`}>Modo Invitado / Cortesía</p>
                                            <p className={`text-[8px] font-bold uppercase tracking-widest ${formData.is_invitado ? 'text-emerald-100' : 'text-emerald-500/60'}`}>
                                                {formData.is_invitado ? 'Entrada Libre S/ 0.00' : 'Aplicar Entrada Gratuita'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className={`w-10 h-6 rounded-full relative transition-colors duration-500 ${formData.is_invitado ? 'bg-white' : 'bg-emerald-200'}`}>
                                        <div className={`absolute top-1 w-4 h-4 rounded-full transition-all duration-500 ${formData.is_invitado ? 'right-1 bg-emerald-600' : 'left-1 bg-white shadow-sm'}`}></div>
                                    </div>
                                </button>
                                
                                {/* Switch de Sólo Ducha */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        const newVal = !formData.is_solo_ducha;
                                        if (newVal) {
                                            const duchaService = allItems.find(i => i.tipo === 'servicio' && i.nombre.toLowerCase().includes('ducha'));
                                            if (duchaService) {
                                                const exists = formData.consumos.find(c => c.id === duchaService.id && c.tipo === 'servicio');
                                                if (!exists) {
                                                    setFormData({ ...formData, is_solo_ducha: true, consumos: [...formData.consumos, { ...duchaService, cantidad: 1 }] });
                                                } else {
                                                    setFormData({ ...formData, is_solo_ducha: true });
                                                }
                                            } else {
                                                setFormData({ ...formData, is_solo_ducha: true });
                                            }
                                        } else {
                                            const filtered = formData.consumos.filter(c => !(c.tipo === 'servicio' && c.nombre.toLowerCase().includes('ducha')));
                                            setFormData({ ...formData, is_solo_ducha: false, consumos: filtered });
                                        }
                                    }}
                                    className={`w-full p-4 rounded-2xl border-2 transition-all duration-500 flex items-center justify-between group ${
                                        formData.is_solo_ducha 
                                        ? 'bg-emerald-950 border-emerald-800 text-white shadow-lg shadow-emerald-950/20' 
                                        : 'bg-emerald-50/50 border-emerald-100 text-emerald-400 hover:border-emerald-300 hover:bg-emerald-100/50'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-xl transition-colors ${formData.is_solo_ducha ? 'bg-white/20' : 'bg-white text-emerald-400 group-hover:text-emerald-600'}`}>
                                            <Zap size={20} className={formData.is_solo_ducha ? 'animate-pulse' : ''} />
                                        </div>
                                        <div className="text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.is_solo_ducha ? 'text-white' : 'text-emerald-800'}`}>Servicio: Sólo Ducha</p>
                                            <p className={`text-[8px] font-bold uppercase tracking-widest ${formData.is_solo_ducha ? 'text-emerald-100' : 'text-emerald-500/60'}`}>
                                                {formData.is_solo_ducha ? 'Ducha incluida automáticamente' : 'Habilitar para omitir entrada'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className={`w-10 h-6 rounded-full relative transition-colors duration-500 ${formData.is_solo_ducha ? 'bg-white' : 'bg-emerald-200'}`}>
                                        <div className={`absolute top-1 w-4 h-4 rounded-full transition-all duration-500 ${formData.is_solo_ducha ? 'right-1 bg-emerald-950' : 'left-1 bg-white shadow-sm'}`}></div>
                                    </div>
                                </button>
                            </div>
                        </div>

                        {/* Columna Derecha: Selección de Llaves */}
                        <div className="space-y-4">
                            <div className="flex justify-between items-center ml-1">
                                <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em]">Asignación de Llaves (Opcional)</label>
                                <span className="text-[8px] font-bold text-emerald-400 uppercase italic">Opcional</span>
                            </div>
                            <div className="bg-emerald-50/30 rounded-3xl border border-emerald-100 p-6 h-[250px] overflow-y-auto custom-scrollbar relative">
                                {fetchingLlaves ? (
                                    <div className="h-full flex flex-col items-center justify-center text-emerald-400 text-center gap-3 animate-pulse">
                                        <Loader2 size={32} className="animate-spin" />
                                        <p className="text-[10px] font-black uppercase tracking-widest">Sincronizando llaves...</p>
                                    </div>
                                ) : llavesError ? (
                                    <div className="h-full flex flex-col items-center justify-center text-rose-500 text-center gap-3">
                                        <div className="w-12 h-12 bg-rose-50 rounded-full flex items-center justify-center text-rose-500">
                                            <AlertCircle size={24} />
                                        </div>
                                        <p className="text-[10px] font-black uppercase tracking-widest mb-1">Error de Conexión</p>
                                        <p className="text-[8px] opacity-70 mb-2 px-4">{llavesError}</p>
                                        <button onClick={fetchLlaves} className="px-4 py-2 bg-rose-100 hover:bg-rose-500 hover:text-white rounded-xl text-[9px] font-black uppercase transition-all">Reintentar</button>
                                    </div>
                                ) : llaves.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-emerald-300 text-center gap-3">
                                        <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center">
                                            <AlertCircle size={24} />
                                        </div>
                                        <p className="text-[9px] font-black uppercase tracking-widest italic">Aforo completo</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-4 lg:grid-cols-5 gap-2">
                                        {llaves.map((llave) => (
                                            <button
                                                key={llave.id}
                                                type="button"
                                                onClick={() => {
                                                    const isSelected = formData.llaves_ids.includes(llave.id.toString());
                                                    const newLlavesIds = isSelected
                                                        ? formData.llaves_ids.filter(id => id !== llave.id.toString())
                                                        : [...formData.llaves_ids, llave.id.toString()];
                                                    setFormData({ ...formData, llaves_ids: newLlavesIds });
                                                }}
                                                className={`p-3 rounded-xl border text-xs font-black transition-all duration-300 ${formData.llaves_ids.includes(llave.id.toString())
                                                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-xl shadow-emerald-600/20 scale-[1.05]'
                                                    : 'bg-white border-emerald-100 text-emerald-600 hover:bg-emerald-600 hover:text-white'
                                                    }`}
                                            >
                                                {llave.numero}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Sección de Consumos Adicionales */}
                    <div className="border-t border-emerald-100 pt-8 space-y-6">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-500 border border-emerald-100">
                                <Package size={16} />
                            </div>
                            <h3 className="text-sm font-black text-emerald-950 uppercase tracking-widest">Consumos Rápidos</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            {/* Selector de Consumos */}
                            <div className="space-y-4">
                                <div className="relative group">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors" size={16} />
                                    <input
                                        ref={consumoSearchRef}
                                        type="text"
                                        placeholder="Buscar producto o servicio..."
                                        className="w-full bg-emerald-50 border border-emerald-100 rounded-xl py-3 pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-300 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all text-xs"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                </div>

                                {searchTerm && (
                                    <div className="bg-white border border-emerald-100 rounded-2xl shadow-xl max-h-[150px] overflow-y-auto custom-scrollbar p-2 space-y-1 z-20">
                                        {allItems
                                            .filter(item => 
                                                (item.nombre.toLowerCase().includes(searchTerm.toLowerCase()) || 
                                                item.categoria?.toLowerCase().includes(searchTerm.toLowerCase())) &&
                                                !item.nombre.toLowerCase().includes('multa')
                                            )
                                            .length === 0 ? (
                                                <div className="p-4 text-center text-emerald-300">
                                                    <p className="text-[10px] font-black uppercase tracking-widest italic">Sin resultados</p>
                                                </div>
                                            ) : (
                                                allItems
                                                    .filter(item => 
                                                        (item.nombre.toLowerCase().includes(searchTerm.toLowerCase()) || 
                                                        item.categoria?.toLowerCase().includes(searchTerm.toLowerCase())) &&
                                                        !item.nombre.toLowerCase().includes('multa')
                                                    )
                                                    .map(item => (
                                                        <button
                                                            key={`${item.tipo}-${item.id}`}
                                                            type="button"
                                                            onClick={() => {
                                                                const existing = formData.consumos.find(c => c.id === item.id && c.tipo === item.tipo);
                                                                if (existing) {
                                                                    setFormData({
                                                                        ...formData,
                                                                        consumos: formData.consumos.map(c =>
                                                                            (c.id === item.id && c.tipo === item.tipo) ? { ...c, cantidad: c.cantidad + 1 } : c
                                                                        )
                                                                    });
                                                                } else {
                                                                    setFormData({
                                                                        ...formData,
                                                                        consumos: [...formData.consumos, { ...item, cantidad: 1 }]
                                                                    });
                                                                }
                                                                // Dejar el buscador limpio y enfocado para el siguiente producto
                                                                setSearchTerm('');
                                                                consumoSearchRef.current?.focus();
                                                            }}
                                                            className="w-full flex items-center justify-between p-3 hover:bg-emerald-50 rounded-xl transition-all"
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                {item.tipo === 'servicio' ? <Zap size={14} className="text-emerald-500" /> : <Package size={14} className="text-emerald-600" />}
                                                                <div className="text-left">
                                                                    <p className="text-xs font-bold text-emerald-950">{item.nombre}</p>
                                                                    <p className="text-[8px] font-black text-emerald-300 uppercase">{item.categoria}</p>
                                                                </div>
                                                            </div>
                                                            <span className="text-[10px] font-black text-emerald-600">S/ {parseFloat(item.precio).toFixed(2)}</span>
                                                        </button>
                                                    ))
                                            )
                                        }
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <p className="text-[8px] font-black text-emerald-800/60 uppercase tracking-widest ml-1">Servicios Frecuentes</p>
                                    <div className="flex flex-wrap gap-2">
                                        {allItems.filter(i => i.tipo === 'servicio' && !i.nombre.toLowerCase().includes('multa')).slice(0, 5).map(service => (
                                            <button
                                                key={service.id}
                                                type="button"
                                                onClick={() => {
                                                    const existing = formData.consumos.find(c => c.id === service.id && c.tipo === service.tipo);
                                                    if (existing) {
                                                        setFormData({
                                                            ...formData,
                                                            consumos: formData.consumos.map(c =>
                                                                (c.id === service.id && c.tipo === service.tipo) ? { ...c, cantidad: c.cantidad + 1 } : c
                                                            )
                                                        });
                                                    } else {
                                                        setFormData({
                                                            ...formData,
                                                            consumos: [...formData.consumos, { ...service, cantidad: 1 }]
                                                        });
                                                    }
                                                }}
                                                className="px-4 py-2 bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-emerald-100 hover:border-emerald-600 rounded-lg text-[10px] font-black text-emerald-700 transition-all"
                                            >
                                                + {service.nombre}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Lista de Consumidos */}
                            <div className="bg-emerald-50/30 border border-emerald-100 rounded-3xl p-5 space-y-4 h-[250px] overflow-y-auto custom-scrollbar">
                                {formData.consumos.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-emerald-200 text-center space-y-2">
                                        <Package size={32} className="opacity-50" />
                                        <p className="text-[9px] font-black uppercase tracking-widest">Sin consumos extra</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {formData.consumos.map((item, idx) => (
                                            <div key={idx} className="flex items-center justify-between bg-white p-3 rounded-2xl border border-emerald-100 animate-fade-in group/item">
                                                <div className="flex items-center gap-3">
                                                    <div className={`p-2 rounded-lg ${item.tipo === 'servicio' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-emerald-50 text-emerald-600'}`}>
                                                        {item.tipo === 'servicio' ? <Zap size={14} /> : <Package size={14} />}
                                                    </div>
                                                    <div>
                                                        <p className="text-[11px] font-bold text-emerald-950">{item.nombre}</p>
                                                        <p className="text-[9px] font-black text-emerald-500">S/ {(parseFloat(item.precio) * item.cantidad).toFixed(2)}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <div className="flex items-center bg-emerald-50 rounded-xl p-1 border border-emerald-100 gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (item.cantidad > 1) {
                                                                    setFormData({
                                                                        ...formData,
                                                                        consumos: formData.consumos.map(c =>
                                                                            (c.id === item.id && c.tipo === item.tipo) ? { ...c, cantidad: c.cantidad - 1 } : c
                                                                        )
                                                                    });
                                                                }
                                                            }}
                                                            className="w-8 h-8 flex items-center justify-center text-emerald-400 hover:text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors"
                                                        >
                                                            <Minus size={14} />
                                                        </button>
                                                        <span className="text-xs font-black text-emerald-950 w-6 text-center">{item.cantidad}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setFormData({
                                                                    ...formData,
                                                                    consumos: formData.consumos.map(c =>
                                                                        (c.id === item.id && c.tipo === item.tipo) ? { ...c, cantidad: c.cantidad + 1 } : c
                                                                    )
                                                                });
                                                            }}
                                                            className="w-8 h-8 flex items-center justify-center text-emerald-400 hover:text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors"
                                                        >
                                                            <Plus size={14} />
                                                        </button>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setFormData({
                                                                ...formData,
                                                                consumos: formData.consumos.filter(c => !(c.id === item.id && c.tipo === item.tipo))
                                                            });
                                                        }}
                                                        className="w-10 h-10 flex items-center justify-center text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors shrink-0"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Sección de Pago Adelantado */}
                    <div className="border-t border-emerald-100 pt-8 space-y-6">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-500 border border-emerald-100">
                                    <CheckCircle2 size={16} />
                                </div>
                                <h3 className="text-sm font-black text-emerald-950 uppercase tracking-widest">Pago Adelantado (Opcional)</h3>
                            </div>
                            <button 
                                type="button" 
                                onClick={handleSetTotalPago}
                                className="text-[10px] font-black text-emerald-600 uppercase tracking-widest hover:underline"
                            >
                                Cobrar Total: S/ {calculateTotal().toFixed(2)}
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 bg-emerald-50/30 p-8 rounded-[2.5rem] border border-emerald-100">
                            <div className="space-y-2">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em] ml-1">Monto a Pagar</label>
                                    {formData.medio_pago === 'Efectivo' && (
                                        <div className="flex flex-wrap gap-2">
                                            {[10, 20, 50, 100].map(v => (
                                                <button 
                                                    key={v} 
                                                    type="button" 
                                                    onClick={() => setFormData({ ...formData, monto_pago: v.toString() })} 
                                                    className="px-4 py-2 bg-white text-sm font-black border-2 border-emerald-100 rounded-2xl text-emerald-600 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-all active:scale-90 shadow-sm flex-1 min-w-[60px]"
                                                >
                                                    S/ {v}
                                                </button>
                                            ))}
                                            {calculateTotal() > 0 && (
                                                <button 
                                                    type="button" 
                                                    onClick={() => setFormData({ ...formData, monto_pago: calculateTotal().toFixed(2) })} 
                                                    className="px-4 py-2 bg-emerald-600 text-white text-[10px] font-black border-2 border-emerald-500 rounded-2xl hover:bg-emerald-700 transition-all active:scale-95 shadow-md flex-1 min-w-[70px] uppercase tracking-widest"
                                                >
                                                    Exacto
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                                <div className="relative group">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 font-black text-sm">S/</span>
                                    <input
                                        type="number"
                                        step="0.10"
                                        className="w-full bg-white border border-emerald-100 rounded-xl py-4 pl-10 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 transition-all text-sm"
                                        placeholder="0.00"
                                        value={formData.monto_pago}
                                        onChange={(e) => setFormData({ ...formData, monto_pago: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em] ml-1">Medio de Pago</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {['Efectivo', 'Yape'].map((metodo) => (
                                        <button
                                            key={metodo}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, medio_pago: metodo })}
                                            className={`py-3 rounded-xl border-2 text-[10px] font-black transition-all ${formData.medio_pago === metodo
                                                ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                                                : 'bg-white border-emerald-100 text-emerald-600 hover:bg-emerald-50'
                                                }`}
                                        >
                                            {metodo}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Indicador Dinámico de Vuelto/Saldo */}
                        {calculateTotal() > 0 && formData.monto_pago !== '' && parseFloat(formData.monto_pago.toString()) > 0 && (
                            <div className={`p-5 rounded-[2.5rem] border-2 transition-all duration-500 shadow-sm ${
                                Math.abs(parseFloat(formData.monto_pago.toString()) - calculateTotal()) < 0.01 ? 'bg-emerald-50 border-emerald-200 shadow-emerald-500/10' :
                                parseFloat(formData.monto_pago.toString()) > calculateTotal() ? 'bg-emerald-100 border-emerald-300 shadow-emerald-500/10' :
                                'bg-rose-50 border-rose-200 shadow-rose-500/10'
                            }`}>
                                <div className="flex justify-between items-center px-2">
                                    <div className="flex flex-col">
                                        <span className={`text-[10px] font-black uppercase tracking-[0.2em] ${
                                            Math.abs(parseFloat(formData.monto_pago.toString()) - calculateTotal()) < 0.01 ? 'text-emerald-600' :
                                            parseFloat(formData.monto_pago.toString()) > calculateTotal() ? 'text-emerald-700' :
                                            'text-rose-600'
                                        }`}>
                                            {Math.abs(parseFloat(formData.monto_pago.toString()) - calculateTotal()) < 0.01 ? '✨ Pago Exacto' : 
                                             parseFloat(formData.monto_pago.toString()) > calculateTotal() ? 'Vuelto a entregar' : 
                                             'Falta pagar'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className={`text-2xl font-black tracking-tighter font-mono ${
                                            Math.abs(parseFloat(formData.monto_pago.toString()) - calculateTotal()) < 0.01 ? 'text-emerald-700' :
                                            parseFloat(formData.monto_pago.toString()) > calculateTotal() ? 'text-emerald-800' :
                                            'text-rose-700'
                                        }`}>
                                            S/ {Math.abs(parseFloat(formData.monto_pago.toString()) - calculateTotal()).toFixed(2)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="pt-2">
                        <button
                            type="submit"
                            disabled={loading || searchingDni}
                            className="w-full relative group overflow-hidden bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 disabled:opacity-30 text-white py-5 rounded-2xl transition-all duration-700 shadow-2xl shadow-emerald-900/30 flex items-center justify-center gap-3 active:scale-95"
                        >
                            {loading ? (
                                <Loader2 className="animate-spin" />
                            ) : (
                                <>
                                    <CheckCircle2 size={20} className="group-hover:rotate-12 transition-transform" />
                                    <span className="font-black uppercase tracking-[0.2em] text-[10px]">Autorizar Ingreso</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default NuevoIngresoModal;
