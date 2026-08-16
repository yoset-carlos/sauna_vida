import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { X, User as UserIcon, Users, Key, Search, Loader2, CheckCircle2, AlertCircle, Package, Zap, Plus, Minus, Trash2, Gift } from 'lucide-react';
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

    // Esc cierra el modal, como en los demas modales grandes del dashboard.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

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

    /** Suma o resta personas sin dejar el campo en blanco (antes eran inputs number). */
    const ajustarPersonas = (campo: 'cantidad_adultos' | 'cantidad_ninos', delta: number) => {
        setFormData(prev => {
            const actual = parseInt(prev[campo]?.toString() || '0') || 0;
            return { ...prev, [campo]: Math.max(0, actual + delta) };
        });
    };

    /** Anade un item a la lista de consumos, o le suma 1 si ya estaba. */
    const agregarConsumo = (item: Item) => {
        setFormData(prev => {
            const existing = prev.consumos.find(c => c.id === item.id && c.tipo === item.tipo);
            if (existing) {
                return {
                    ...prev,
                    consumos: prev.consumos.map(c =>
                        (c.id === item.id && c.tipo === item.tipo) ? { ...c, cantidad: c.cantidad + 1 } : c
                    )
                };
            }
            return { ...prev, consumos: [...prev.consumos, { ...item, cantidad: 1 }] };
        });
    };

    const itemsFiltrados = allItems.filter(item =>
        (item.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.categoria?.toLowerCase().includes(searchTerm.toLowerCase())) &&
        !item.nombre.toLowerCase().includes('multa')
    );

    const total = calculateTotal();
    const montoPagado = formData.monto_pago === '' ? 0 : parseFloat(formData.monto_pago.toString()) || 0;
    const diferencia = montoPagado - total;

    const etiquetaCampo = "text-[9px] font-black text-emerald-800/60 uppercase tracking-[0.2em] ml-1";

    return ReactDOM.createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-emerald-950/80 animate-fade-in"
            onClick={onClose}
        >
            {/* Altura acotada + flex column: el panel ya no crece hasta 1500px arrastrando al
                overlay. Header y footer quedan fijos y solo scrollan las columnas si hace falta. */}
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className="bg-white max-w-6xl w-full max-h-[92vh] rounded-[2.5rem] shadow-2xl animate-slide-up border border-emerald-100 overflow-hidden flex flex-col"
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-emerald-100 flex justify-between items-center bg-emerald-50/50 shrink-0">
                    <div className="flex gap-4 items-center">
                        <div className="w-11 h-11 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-600/20 rotate-3 shrink-0">
                            <UserIcon size={20} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-emerald-950 tracking-tight leading-tight">Acceso Cliente</h2>
                            <p className="text-emerald-600/60 font-black uppercase tracking-[0.2em] text-[9px]">Sincronización de Llave &amp; Perfil</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-10 h-10 flex items-center justify-center bg-emerald-50 hover:bg-rose-100 rounded-xl text-emerald-400 hover:text-rose-500 transition-all shrink-0"
                    >
                        <X size={18} />
                    </button>
                </div>

                {message && (
                    <div className={`mx-5 mt-3 p-3 rounded-2xl flex items-center gap-3 animate-fade-in shrink-0 ${
                        message.type === 'success' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' :
                        message.type === 'warning' ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' :
                            'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                    }`}>
                        {message.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                        <p className="text-[10px] font-black uppercase tracking-widest">{message.text}</p>
                    </div>
                )}

                {/* Cuerpo en dos columnas. En tablet vertical se apilan y scrollan juntas. */}
                <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden custom-scrollbar">

                    {/* ── Columna izquierda: quien entra y con que llave ── */}
                    <div className="flex-1 min-h-0 lg:overflow-y-auto custom-scrollbar p-4 space-y-3">

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <div className="flex justify-between items-center">
                                    <label className={etiquetaCampo}>DNI / Llave</label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFormData(prev => ({ ...prev, dni: '', nombre: '' }));
                                            const nameInput = document.getElementById('client-name-input');
                                            if (nameInput) nameInput.focus();
                                        }}
                                        className="text-[8px] font-black text-emerald-600 uppercase tracking-widest bg-emerald-50 px-2 py-1 rounded-lg hover:bg-emerald-600 hover:text-white transition-all"
                                    >
                                        Sin DNI
                                    </button>
                                </div>
                                <div className="relative group">
                                    <Search className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${searchingDni ? 'text-emerald-600 animate-pulse' : 'text-emerald-300 group-focus-within:text-emerald-600'}`} size={16} />
                                    <input
                                        type="text"
                                        autoFocus
                                        maxLength={12}
                                        className="w-full h-12 bg-emerald-50 border border-emerald-100 rounded-xl pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all text-sm"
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
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[8px] font-black text-emerald-600 uppercase tracking-widest bg-white/80 px-2 py-1 rounded-lg hover:bg-emerald-600 hover:text-white transition-all shadow-sm border border-emerald-100"
                                        >
                                            Buscar
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className={etiquetaCampo}>Nombre Completo</label>
                                <div className="relative group">
                                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors" size={16} />
                                    <input
                                        id="client-name-input"
                                        type="text"
                                        className="w-full h-12 bg-emerald-50 border border-emerald-100 rounded-xl pl-12 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all uppercase text-sm"
                                        placeholder="Nombre del cliente"
                                        value={formData.nombre}
                                        onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Contadores en vez de inputs number: los spinners nativos son
                            inservibles con el dedo en la tablet de recepcion. */}
                        <div className="grid grid-cols-2 gap-4">
                            {([
                                { campo: 'cantidad_adultos' as const, etiqueta: 'Adultos' },
                                { campo: 'cantidad_ninos' as const, etiqueta: 'Niños' }
                            ]).map(({ campo, etiqueta }) => (
                                <div key={campo} className="space-y-1.5">
                                    <label className={etiquetaCampo}>{etiqueta}</label>
                                    <div className="flex items-center bg-emerald-50 border border-emerald-100 rounded-xl h-12 px-1.5">
                                        <button
                                            type="button"
                                            aria-label={`Quitar ${etiqueta.toLowerCase()}`}
                                            onClick={() => ajustarPersonas(campo, -1)}
                                            className="w-11 h-9 flex items-center justify-center rounded-lg text-emerald-500 hover:bg-white hover:text-emerald-700 transition-all active:scale-90"
                                        >
                                            <Minus size={16} />
                                        </button>
                                        <span className="flex-1 text-center text-lg font-black text-emerald-950 tabular-nums">
                                            {formData[campo] === '' ? 0 : formData[campo]}
                                        </span>
                                        <button
                                            type="button"
                                            aria-label={`Agregar ${etiqueta.toLowerCase()}`}
                                            onClick={() => ajustarPersonas(campo, 1)}
                                            className="w-11 h-9 flex items-center justify-center rounded-lg text-emerald-500 hover:bg-white hover:text-emerald-700 transition-all active:scale-90"
                                        >
                                            <Plus size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Los dos flags ocupaban 172px con titulo, subtitulo y pastilla animada. */}
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setFormData({ ...formData, is_invitado: !formData.is_invitado })}
                                className={`h-12 px-4 rounded-xl border-2 transition-all flex items-center gap-2.5 ${
                                    formData.is_invitado
                                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                                        : 'bg-emerald-50/50 border-emerald-100 text-emerald-700 hover:border-emerald-300'
                                }`}
                            >
                                <Gift size={18} className="shrink-0" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-left leading-tight">
                                    {formData.is_invitado ? 'Cortesía S/ 0.00' : 'Modo Invitado'}
                                </span>
                            </button>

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
                                className={`h-12 px-4 rounded-xl border-2 transition-all flex items-center gap-2.5 ${
                                    formData.is_solo_ducha
                                        ? 'bg-emerald-950 border-emerald-800 text-white shadow-lg shadow-emerald-950/20'
                                        : 'bg-emerald-50/50 border-emerald-100 text-emerald-700 hover:border-emerald-300'
                                }`}
                            >
                                <Zap size={18} className="shrink-0" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-left leading-tight">Sólo Ducha</span>
                            </button>
                        </div>

                        {/* Llaves: grilla ancha. Los botones solo muestran 1-2 digitos, asi que
                            40 llaves caben en 4-5 filas y desaparece el scroll anidado. */}
                        <div className="space-y-1.5">
                            <div className="flex justify-between items-center">
                                <label className={etiquetaCampo}>
                                    <Key size={11} className="inline mr-1 -mt-0.5" />
                                    Asignación de Llaves
                                </label>
                                <span className="text-[8px] font-bold text-emerald-400 uppercase italic">
                                    {formData.llaves_ids.length > 0 ? `${formData.llaves_ids.length} seleccionada(s)` : 'Opcional'}
                                </span>
                            </div>
                            <div className="bg-emerald-50/30 rounded-2xl border border-emerald-100 p-3">
                                {fetchingLlaves ? (
                                    <div className="py-8 flex flex-col items-center justify-center text-emerald-400 gap-2 animate-pulse">
                                        <Loader2 size={26} className="animate-spin" />
                                        <p className="text-[10px] font-black uppercase tracking-widest">Sincronizando llaves...</p>
                                    </div>
                                ) : llavesError ? (
                                    <div className="py-6 flex flex-col items-center justify-center text-rose-500 text-center gap-2">
                                        <AlertCircle size={22} />
                                        <p className="text-[10px] font-black uppercase tracking-widest">Error de Conexión</p>
                                        <p className="text-[8px] opacity-70 px-4">{llavesError}</p>
                                        <button type="button" onClick={fetchLlaves} className="mt-1 px-4 py-2 bg-rose-100 hover:bg-rose-500 hover:text-white rounded-xl text-[9px] font-black uppercase transition-all">Reintentar</button>
                                    </div>
                                ) : llaves.length === 0 ? (
                                    <div className="py-8 flex flex-col items-center justify-center text-emerald-300 gap-2">
                                        <AlertCircle size={22} />
                                        <p className="text-[9px] font-black uppercase tracking-widest italic">Aforo completo</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-10 gap-1.5">
                                        {/* 10 por fila desde lg: en tablet horizontal la columna
                                            mide ~640px y con 8 por fila se iba una fila extra. */}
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
                                                className={`h-11 rounded-xl border text-sm font-black transition-all ${formData.llaves_ids.includes(llave.id.toString())
                                                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-600/20 scale-105'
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

                    {/* ── Columna derecha: extras opcionales, compactos pero siempre a la vista ── */}
                    <div className="w-full lg:w-[380px] shrink-0 lg:border-l border-emerald-100 bg-emerald-50/20 lg:overflow-y-auto custom-scrollbar p-4 space-y-3 min-h-0">

                        <div className="flex items-center gap-2">
                            <div className="w-7 h-7 bg-white rounded-lg flex items-center justify-center text-emerald-500 border border-emerald-100">
                                <Package size={14} />
                            </div>
                            <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-widest">Consumos Rápidos</h3>
                        </div>

                        <div className="relative group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-600 transition-colors" size={15} />
                            <input
                                ref={consumoSearchRef}
                                type="text"
                                placeholder="Buscar producto o servicio..."
                                className="w-full h-11 bg-white border border-emerald-100 rounded-xl pl-11 pr-4 text-emerald-950 font-black placeholder-emerald-300 focus:outline-none focus:border-emerald-600/40 transition-all text-xs"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => {
                                    // Enter aqui agrega el primer resultado; nunca envia el formulario.
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (searchTerm && itemsFiltrados.length > 0) {
                                            agregarConsumo(itemsFiltrados[0]);
                                            setSearchTerm('');
                                        }
                                    }
                                }}
                            />
                        </div>

                        {searchTerm && (
                            <div className="bg-white border border-emerald-100 rounded-2xl shadow-xl max-h-[180px] overflow-y-auto custom-scrollbar p-2 space-y-1">
                                {itemsFiltrados.length === 0 ? (
                                    <div className="p-3 text-center text-emerald-300">
                                        <p className="text-[10px] font-black uppercase tracking-widest italic">Sin resultados</p>
                                    </div>
                                ) : (
                                    itemsFiltrados.map(item => (
                                        <button
                                            key={`${item.tipo}-${item.id}`}
                                            type="button"
                                            onClick={() => {
                                                agregarConsumo(item);
                                                setSearchTerm('');
                                                consumoSearchRef.current?.focus();
                                            }}
                                            className="w-full flex items-center justify-between p-2.5 hover:bg-emerald-50 rounded-xl transition-all"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                {item.tipo === 'servicio' ? <Zap size={13} className="text-emerald-500 shrink-0" /> : <Package size={13} className="text-emerald-600 shrink-0" />}
                                                <div className="text-left min-w-0">
                                                    <p className="text-[11px] font-bold text-emerald-950 truncate">{item.nombre}</p>
                                                    <p className="text-[8px] font-black text-emerald-300 uppercase">{item.categoria}</p>
                                                </div>
                                            </div>
                                            <span className="text-[10px] font-black text-emerald-600 shrink-0 ml-2">S/ {parseFloat(item.precio).toFixed(2)}</span>
                                        </button>
                                    ))
                                )}
                            </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                            {allItems.filter(i => i.tipo === 'servicio' && !i.nombre.toLowerCase().includes('multa')).slice(0, 5).map(service => (
                                <button
                                    key={service.id}
                                    type="button"
                                    onClick={() => agregarConsumo(service)}
                                    className="px-3 h-9 bg-white hover:bg-emerald-600 hover:text-white border border-emerald-100 hover:border-emerald-600 rounded-lg text-[10px] font-black text-emerald-700 transition-all"
                                >
                                    + {service.nombre}
                                </button>
                            ))}
                        </div>

                        {formData.consumos.length > 0 && (
                            <div className="space-y-2">
                                {formData.consumos.map((item, idx) => (
                                    <div key={idx} className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-emerald-100 animate-fade-in gap-2">
                                        <div className="min-w-0">
                                            <p className="text-[11px] font-bold text-emerald-950 truncate">{item.nombre}</p>
                                            <p className="text-[9px] font-black text-emerald-500">S/ {(parseFloat(item.precio) * item.cantidad).toFixed(2)}</p>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <div className="flex items-center bg-emerald-50 rounded-lg border border-emerald-100">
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
                                                    className="w-8 h-8 flex items-center justify-center text-emerald-400 hover:text-emerald-600 rounded-lg transition-colors"
                                                >
                                                    <Minus size={13} />
                                                </button>
                                                <span className="text-xs font-black text-emerald-950 w-5 text-center">{item.cantidad}</span>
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
                                                    className="w-8 h-8 flex items-center justify-center text-emerald-400 hover:text-emerald-600 rounded-lg transition-colors"
                                                >
                                                    <Plus size={13} />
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
                                                className="w-9 h-9 flex items-center justify-center text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Pago adelantado */}
                        <div className="pt-3 border-t border-emerald-100 space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-widest">Pago Adelantado</h3>
                                <button
                                    type="button"
                                    onClick={handleSetTotalPago}
                                    className="text-[9px] font-black text-emerald-600 uppercase tracking-widest hover:underline"
                                >
                                    Cobrar S/ {total.toFixed(2)}
                                </button>
                            </div>

                            <div className="relative group">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 font-black text-sm">S/</span>
                                <input
                                    type="number"
                                    step="0.10"
                                    className="w-full h-12 bg-white border border-emerald-100 rounded-xl pl-10 pr-4 text-emerald-950 font-black placeholder-emerald-200 focus:outline-none focus:border-emerald-600/40 transition-all text-sm"
                                    placeholder="0.00"
                                    value={formData.monto_pago}
                                    onChange={(e) => setFormData({ ...formData, monto_pago: e.target.value })}
                                />
                            </div>

                            {formData.medio_pago === 'Efectivo' && (
                                <div className="grid grid-cols-5 gap-1.5">
                                    {[10, 20, 50, 100].map(v => (
                                        <button
                                            key={v}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, monto_pago: v.toString() })}
                                            className="h-10 bg-white text-xs font-black border border-emerald-100 rounded-lg text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all active:scale-90"
                                        >
                                            {v}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        disabled={total <= 0}
                                        onClick={() => setFormData({ ...formData, monto_pago: total.toFixed(2) })}
                                        className="h-10 bg-emerald-600 text-white text-[9px] font-black rounded-lg hover:bg-emerald-700 disabled:opacity-30 transition-all active:scale-90 uppercase tracking-widest"
                                    >
                                        Exacto
                                    </button>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2">
                                {['Efectivo', 'Yape'].map((metodo) => (
                                    <button
                                        key={metodo}
                                        type="button"
                                        onClick={() => setFormData({ ...formData, medio_pago: metodo })}
                                        className={`h-10 rounded-lg border-2 text-[10px] font-black transition-all ${formData.medio_pago === metodo
                                            ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/20'
                                            : 'bg-white border-emerald-100 text-emerald-600 hover:bg-emerald-50'
                                            }`}
                                    >
                                        {metodo}
                                    </button>
                                ))}
                            </div>

                            {total > 0 && montoPagado > 0 && (
                                <div className={`px-4 py-2.5 rounded-xl border-2 flex justify-between items-center ${
                                    Math.abs(diferencia) < 0.01 ? 'bg-emerald-50 border-emerald-200' :
                                    diferencia > 0 ? 'bg-emerald-100 border-emerald-300' :
                                    'bg-rose-50 border-rose-200'
                                }`}>
                                    <span className={`text-[9px] font-black uppercase tracking-[0.2em] ${
                                        Math.abs(diferencia) < 0.01 ? 'text-emerald-600' :
                                        diferencia > 0 ? 'text-emerald-700' : 'text-rose-600'
                                    }`}>
                                        {Math.abs(diferencia) < 0.01 ? 'Pago exacto' : diferencia > 0 ? 'Vuelto' : 'Falta'}
                                    </span>
                                    <span className={`text-lg font-black tracking-tighter font-mono ${
                                        Math.abs(diferencia) < 0.01 ? 'text-emerald-700' :
                                        diferencia > 0 ? 'text-emerald-800' : 'text-rose-700'
                                    }`}>
                                        S/ {Math.abs(diferencia).toFixed(2)}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer anclado: el total y el boton ya no se pierden al hacer scroll. */}
                <div className="shrink-0 px-5 py-4 border-t border-emerald-100 bg-white flex items-center gap-4">
                    <div className="shrink-0">
                        <p className="text-[8px] font-black text-emerald-800/50 uppercase tracking-[0.2em]">Total</p>
                        <p className="text-2xl font-black text-emerald-950 tracking-tighter leading-none">S/ {total.toFixed(2)}</p>
                    </div>
                    <button
                        type="submit"
                        disabled={loading || searchingDni}
                        className="flex-1 relative group overflow-hidden bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 disabled:opacity-30 text-white h-14 rounded-2xl transition-all shadow-xl shadow-emerald-900/20 flex items-center justify-center gap-3 active:scale-95"
                    >
                        {loading ? (
                            <Loader2 className="animate-spin" />
                        ) : (
                            <>
                                <CheckCircle2 size={20} className="group-hover:rotate-12 transition-transform" />
                                <span className="font-black uppercase tracking-[0.2em] text-[11px]">Autorizar Ingreso</span>
                                <kbd className="hidden sm:inline text-[8px] font-black bg-white/20 px-2 py-1 rounded-md tracking-widest">Enter</kbd>
                            </>
                        )}
                    </button>
                </div>
            </form>
        </div>,
        document.body
    );
};

export default NuevoIngresoModal;
