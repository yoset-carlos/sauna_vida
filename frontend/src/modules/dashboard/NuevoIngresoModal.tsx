import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { usePermissions } from '../../hooks/usePermissions';
import { X, UserPlus, User, Smile, Search, Loader2, CheckCircle2, AlertCircle, Droplets, Plus, Minus, Gift } from 'lucide-react';
import { cx } from '../../ui';
import ComandaTicket from './ComandaTicket';
import IngresoLlaves, { Llave } from './ingreso/IngresoLlaves';
import IngresoConsumos, { Item } from './ingreso/IngresoConsumos';
import IngresoResumen from './ingreso/IngresoResumen';
import IngresoPago from './ingreso/IngresoPago';
import { TARIFA_ADULTO, TARIFA_NINO } from './ingreso/tarifas';

interface NuevoIngresoModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const NuevoIngresoModal = ({ onClose, onSuccess }: NuevoIngresoModalProps) => {
    const { can } = usePermissions();
    const [loading, setLoading] = useState(false);
    const [searchingDni, setSearchingDni] = useState(false);
    const [dniStatus, setDniStatus] = useState<{ text: string; type: 'info' | 'ok' | 'warn' } | null>(null);
    const nombreAutocompletadoRef = useRef<string | null>(null);
    const busquedaSeqRef = useRef(0);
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
        motivo_cortesia: '',
        is_solo_ducha: false
    });

    const [allItems, setAllItems] = useState<Item[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [fetchingItems, setFetchingItems] = useState(false);

    const [message, setMessage] = useState<{ text: string, type: 'error' | 'success' | 'warning' } | null>(null);
    const [showComanda, setShowComanda] = useState(false);
    const [comandaData, setComandaData] = useState<any>(null);
    const [visitaData, setVisitaData] = useState<any>(null);

    useEffect(() => {
        fetchLlaves();
        fetchItems();
    }, []);

    // Esc cierra, como en los demas modales grandes del dashboard.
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
            buscarDni(formData.dni);
        } else {
            busquedaSeqRef.current += 1;
            setSearchingDni(false);
            setDniStatus(null);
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

    const buscarDni = async (dniObjetivo?: string) => {
        const objetivo = (dniObjetivo ?? formData.dni).trim();
        if (objetivo.length !== 8 || searchingDni) return;

        const seq = ++busquedaSeqRef.current;

        setSearchingDni(true);
        setDniStatus({ text: 'Consultando DNI...', type: 'info' });
        setMessage(null);
        try {
            const res = await api.get(`/clientes/buscar/${objetivo}`, { params: { tipo: 'dni' } });
            if (seq !== busquedaSeqRef.current) return;

            const nombreEncontrado = res.data.cliente.nombre || '';
            nombreAutocompletadoRef.current = nombreEncontrado;

            setFormData(prev => ({
                ...prev,
                nombre: nombreEncontrado,
                telefono: res.data.cliente.telefono || ''
            }));

            if (res.data.visita_activa) {
                setMessage({ text: res.data.message, type: 'warning' });
                setDniStatus({ text: 'Con visita activa', type: 'warn' });
            } else if (res.data.origen === 'api_externa') {
                setDniStatus({ text: 'Autocompletado RENIEC', type: 'ok' });
            } else {
                setDniStatus({ text: 'Cliente registrado', type: 'ok' });
            }
        } catch (error: any) {
            if (seq !== busquedaSeqRef.current) return;
            if (error.response?.status === 404) {
                setDniStatus({ text: 'No encontrado, ingresa nombre', type: 'warn' });
            } else {
                console.error('Error al buscar DNI:', error);
                setDniStatus({ text: 'No se pudo consultar el DNI', type: 'warn' });
            }
        } finally {
            if (seq === busquedaSeqRef.current) {
                setSearchingDni(false);
            }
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

        if (formData.is_invitado && formData.motivo_cortesia.trim().length < 5) {
            setMessage({ text: 'Indica el motivo de la cortesía (mínimo 5 caracteres)', type: 'error' });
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
            motivo_cortesia: formData.is_invitado ? formData.motivo_cortesia.trim() : undefined,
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
        const adultos = (parseInt(formData.cantidad_adultos?.toString() || '0')) * TARIFA_ADULTO;
        const ninos = (parseInt(formData.cantidad_ninos?.toString() || '0')) * TARIFA_NINO;
        const consumos = formData.consumos.reduce((acc, item) => acc + (parseFloat(item.precio) * item.cantidad), 0);
        return adultos + ninos + consumos;
    };

    /** Suma o resta personas sin dejar el campo en blanco. */
    const ajustarPersonas = (campo: 'cantidad_adultos' | 'cantidad_ninos', delta: number) => {
        setFormData(prev => {
            const actual = parseInt(prev[campo]?.toString() || '0') || 0;
            return { ...prev, [campo]: Math.max(0, actual + delta) };
        });
    };

    const alternarLlave = (id: string) => {
        setFormData(prev => ({
            ...prev,
            llaves_ids: prev.llaves_ids.includes(id)
                ? prev.llaves_ids.filter(x => x !== id)
                : [...prev.llaves_ids, id]
        }));
    };

    const agregarConsumo = (item: Item) => {
        setFormData(prev => {
            const existe = prev.consumos.find(c => c.id === item.id && c.tipo === item.tipo);
            if (existe) {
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

    const cambiarCantidadConsumo = (item: any, delta: number) => {
        setFormData(prev => ({
            ...prev,
            consumos: prev.consumos.map(c =>
                (c.id === item.id && c.tipo === item.tipo)
                    ? { ...c, cantidad: Math.max(1, c.cantidad + delta) }
                    : c
            )
        }));
    };

    const quitarConsumo = (item: any) => {
        setFormData(prev => ({
            ...prev,
            consumos: prev.consumos.filter(c => !(c.id === item.id && c.tipo === item.tipo))
        }));
    };

    /** Sólo ducha agrega (o retira) el servicio de ducha junto con el flag. */
    const alternarSoloDucha = () => {
        const activar = !formData.is_solo_ducha;
        if (!activar) {
            setFormData({
                ...formData,
                is_solo_ducha: false,
                consumos: formData.consumos.filter(c => !(c.tipo === 'servicio' && c.nombre.toLowerCase().includes('ducha')))
            });
            return;
        }
        const ducha = allItems.find(i => i.tipo === 'servicio' && i.nombre.toLowerCase().includes('ducha'));
        const yaEsta = ducha && formData.consumos.find(c => c.id === ducha.id && c.tipo === 'servicio');
        setFormData({
            ...formData,
            is_solo_ducha: true,
            consumos: ducha && !yaEsta ? [...formData.consumos, { ...ducha, cantidad: 1 }] : formData.consumos
        });
    };

    const total = calculateTotal();
    const adultos = parseInt(formData.cantidad_adultos?.toString() || '0') || 0;
    const ninos = parseInt(formData.cantidad_ninos?.toString() || '0') || 0;

    const etiqueta = "text-[9px] font-black text-gray-500 uppercase tracking-[0.2em] mb-1 block";

    const contador = (
        campo: 'cantidad_adultos' | 'cantidad_ninos',
        texto: string,
        valor: number,
        acento: 'adulto' | 'nino',
    ) => {
        const esNino = acento === 'nino';
        return (
            <div>
                <span className={cx(etiqueta, 'flex items-center gap-1')}>
                    {esNino
                        ? <Smile size={11} className="text-sky-500" aria-hidden="true" />
                        : <User size={11} className="text-emerald-600" aria-hidden="true" />}
                    {texto}
                </span>
                <div className={cx(
                    'flex items-center bg-white border rounded-xl h-12 px-1',
                    esNino ? 'border-sky-200' : 'border-emerald-200',
                )}>
                    <button
                        type="button"
                        aria-label={`Quitar ${texto.toLowerCase()}`}
                        onClick={() => ajustarPersonas(campo, -1)}
                        className="w-9 h-9 flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition-colors active:scale-90"
                    >
                        <Minus size={15} />
                    </button>
                    <span className="w-8 text-center text-lg font-black text-emerald-950 tabular-nums">{valor}</span>
                    <button
                        type="button"
                        aria-label={`Agregar ${texto.toLowerCase()}`}
                        onClick={() => ajustarPersonas(campo, 1)}
                        className={cx(
                            'w-9 h-9 flex items-center justify-center rounded-lg transition-colors active:scale-90',
                            esNino
                                ? 'text-sky-600 hover:bg-sky-50 hover:text-sky-700'
                                : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700',
                        )}
                    >
                        <Plus size={15} />
                    </button>
                </div>
            </div>
        );
    };

    return ReactDOM.createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in"
            onClick={onClose}
        >
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className="bg-white max-w-6xl w-full max-h-[92vh] rounded-[2rem] shadow-2xl animate-slide-up border border-emerald-100 overflow-hidden flex flex-col"
            >
                {/* Cabecera y datos del cliente en una sola franja, para dejar el cuerpo
                    entero al tablero de llaves, que es lo que se usa en cada ingreso. */}
                <header className="shrink-0 bg-gray-50/80 border-b border-gray-200">
                    <div className="px-5 pt-4 pb-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-emerald-600/20">
                                <UserPlus size={18} />
                            </div>
                            <div>
                                <h2 className="text-lg font-black text-emerald-950 tracking-tight leading-none">Nuevo ingreso</h2>
                                <p className="text-gray-500 font-black uppercase tracking-[0.2em] text-[9px] mt-1">Registro de acceso</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Cerrar"
                            className="w-9 h-9 flex items-center justify-center bg-white border border-gray-200 hover:bg-rose-50 hover:border-rose-200 rounded-xl text-gray-400 hover:text-rose-500 transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="px-5 pb-6 grid grid-cols-2 lg:grid-cols-[minmax(175px,215px)_1fr_auto_auto_auto] gap-x-3 gap-y-7 items-end">
                        <div className="relative">
                            <div className="flex items-baseline justify-between mb-1">
                                <span className={cx(etiqueta, 'mb-0')}>DNI (8 dígitos)</span>
                                <span className="text-[9px] font-black tabular-nums text-gray-400">
                                    {formData.dni.length}/8
                                </span>
                            </div>
                            <div className="relative group">
                                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center justify-center">
                                    {searchingDni ? (
                                        <Loader2 className="text-sky-600 animate-spin" size={15} />
                                    ) : (
                                        <Search className="text-gray-400 group-focus-within:text-sky-600 transition-colors" size={15} />
                                    )}
                                </span>
                                <input
                                    type="text"
                                    autoFocus
                                    maxLength={8}
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    className={cx(
                                        'w-full h-12 bg-white border rounded-xl pl-10 pr-16 text-emerald-950 font-black tabular-nums placeholder:text-gray-300 focus:outline-none focus:ring-4 transition-all text-sm',
                                        searchingDni
                                            ? 'border-sky-400 ring-4 ring-sky-500/10 bg-sky-50/30'
                                            : 'border-gray-200 focus:border-sky-400 focus:ring-sky-500/10'
                                    )}
                                    placeholder="8 dígitos"
                                    value={formData.dni}
                                    onChange={(e) => {
                                        const soloDigitos = e.target.value.replace(/\D/g, '').slice(0, 8);
                                        if (soloDigitos === formData.dni) return;
                                        busquedaSeqRef.current += 1;
                                        setSearchingDni(false);
                                        setDniStatus(null);
                                        setMessage(null);
                                        setFormData(prev => {
                                            const limpiarNombre = prev.dni.length > 0 || nombreAutocompletadoRef.current !== null;
                                            nombreAutocompletadoRef.current = null;
                                            return {
                                                ...prev,
                                                dni: soloDigitos,
                                                nombre: limpiarNombre ? '' : prev.nombre,
                                                telefono: limpiarNombre ? '' : prev.telefono,
                                            };
                                        });
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            buscarDni();
                                        }
                                    }}
                                />
                                {searchingDni ? (
                                    <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center">
                                        <span className="text-[9px] font-black uppercase tracking-wider text-sky-700 bg-sky-100 px-2 py-0.5 rounded-md animate-pulse">
                                            Cargando
                                        </span>
                                    </span>
                                ) : dniStatus && (
                                    <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center">
                                        <span
                                            title={dniStatus.text}
                                            className={cx(
                                                'text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md',
                                                dniStatus.type === 'ok'
                                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                            )}
                                        >
                                            {dniStatus.type === 'ok' ? 'OK' : 'Aviso'}
                                        </span>
                                    </span>
                                )}
                            </div>
                            <p
                                role="status"
                                aria-live="polite"
                                className={cx(
                                    'absolute top-full left-0 text-[11px] font-bold mt-1 whitespace-nowrap',
                                    searchingDni
                                        ? 'text-sky-700 animate-pulse'
                                        : dniStatus?.type === 'ok'
                                          ? 'text-emerald-700'
                                          : dniStatus?.type === 'warn'
                                            ? 'text-amber-700'
                                            : 'text-gray-500'
                                )}
                            >
                                {searchingDni ? 'Obteniendo datos de RENIEC...' : dniStatus?.text}
                            </p>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <span className={cx(etiqueta, 'mb-0 inline-flex items-center gap-1.5')}>
                                    <span>Nombre</span>
                                    {searchingDni && (
                                        <span className="text-sky-600 font-extrabold animate-pulse normal-case tracking-normal text-[10px]">
                                            · Autocompletando...
                                        </span>
                                    )}
                                    {!searchingDni && dniStatus?.type === 'ok' && formData.nombre && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-emerald-800 text-[8px] font-black uppercase tracking-wider animate-fade-in">
                                            <CheckCircle2 size={10} className="text-emerald-600" />
                                            Autocompletado
                                        </span>
                                    )}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        busquedaSeqRef.current += 1;
                                        nombreAutocompletadoRef.current = null;
                                        setSearchingDni(false);
                                        setDniStatus(null);
                                        setMessage(null);
                                        setFormData(prev => ({ ...prev, dni: '', nombre: '', telefono: '' }));
                                        document.getElementById('client-name-input')?.focus();
                                    }}
                                    className="text-[8px] font-black text-sky-600 uppercase tracking-widest hover:text-sky-800 transition-colors"
                                >
                                    Sin DNI
                                </button>
                            </div>
                            <div className="relative overflow-hidden rounded-xl">
                                <input
                                    id="client-name-input"
                                    type="text"
                                    className={cx(
                                        'w-full h-12 border rounded-xl px-3.5 font-black focus:outline-none focus:ring-4 transition-all duration-300 uppercase text-sm',
                                        searchingDni
                                            ? 'border-sky-400 bg-sky-50/70 text-sky-900 ring-4 ring-sky-500/10 placeholder:text-transparent'
                                            : dniStatus?.type === 'ok' && formData.nombre
                                              ? 'border-emerald-400 bg-emerald-50/40 text-emerald-950 focus:border-emerald-500 focus:ring-emerald-500/10'
                                              : 'bg-white border-gray-200 text-emerald-950 placeholder:text-gray-400 focus:border-emerald-500 focus:ring-emerald-500/10'
                                    )}
                                    placeholder={dniStatus?.type === 'warn' ? 'No encontrado, escribe el nombre' : 'Nombre del cliente'}
                                    value={formData.nombre}
                                    onChange={(e) => {
                                        nombreAutocompletadoRef.current = null;
                                        setFormData({ ...formData, nombre: e.target.value });
                                    }}
                                    required
                                />

                                {/* Indicador visible dentro del campo Nombre mientras consulta */}
                                {searchingDni && !formData.nombre && (
                                    <div className="pointer-events-none absolute inset-0 flex items-center gap-2.5 px-3.5 text-sky-800 animate-fade-in">
                                        <Loader2 size={16} className="text-sky-600 animate-spin shrink-0" />
                                        <span className="text-xs font-extrabold tracking-tight truncate">
                                            Obteniendo nombre del DNI...
                                        </span>
                                    </div>
                                )}

                                {/* Barra inferior sutil de progreso durante la consulta */}
                                {searchingDni && (
                                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-sky-200 overflow-hidden">
                                        <div className="h-full w-1/2 bg-sky-500 animate-pulse rounded-full" />
                                    </div>
                                )}
                            </div>
                        </div>

                        {contador('cantidad_adultos', 'Adultos', adultos, 'adulto')}
                        {contador('cantidad_ninos', 'Niños', ninos, 'nino')}

                        <div className="col-span-2 lg:col-span-1 flex gap-2">
                            {can('visitas.autorizar_cortesia') && (
                                <button
                                    type="button"
                                    aria-pressed={formData.is_invitado}
                                    onClick={() => setFormData({ ...formData, is_invitado: !formData.is_invitado })}
                                    className={`h-12 px-3 rounded-xl border-2 transition-all flex items-center gap-2 active:scale-95 ${
                                        formData.is_invitado
                                            ? 'bg-violet-600 border-violet-700 text-white shadow-md shadow-violet-600/25'
                                            : 'bg-white border-violet-200 text-violet-700 hover:bg-violet-50 hover:border-violet-300'
                                    }`}
                                >
                                    <Gift size={16} />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Cortesía</span>
                                </button>
                            )}
                            <button
                                type="button"
                                aria-pressed={formData.is_solo_ducha}
                                onClick={alternarSoloDucha}
                                className={`h-12 px-3 rounded-xl border-2 transition-all flex items-center gap-2 active:scale-95 ${
                                    formData.is_solo_ducha
                                        ? 'bg-sky-600 border-sky-700 text-white shadow-md shadow-sky-600/25'
                                        : 'bg-white border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-300'
                                }`}
                            >
                                <Droplets size={16} />
                                <span className="text-[10px] font-black uppercase tracking-widest">Sólo ducha</span>
                            </button>
                        </div>
                        {formData.is_invitado && can('visitas.autorizar_cortesia') && (
                            <div className="col-span-2 lg:col-span-5">
                                <input
                                    type="text"
                                    required
                                    minLength={5}
                                    maxLength={500}
                                    placeholder="Motivo de la cortesía (ej. invitado de gerencia, compensación autorizada...)"
                                    value={formData.motivo_cortesia}
                                    onChange={(e) => setFormData({ ...formData, motivo_cortesia: e.target.value })}
                                    className="w-full h-11 bg-violet-50/70 border border-violet-200 rounded-xl px-4 text-xs font-bold text-emerald-950 placeholder:text-violet-500/70 focus:outline-none focus:border-violet-500"
                                />
                            </div>
                        )}
                    </div>
                </header>

                {message && (
                    <div className={`mx-5 mt-3 px-4 py-2.5 rounded-xl flex items-center gap-2.5 shrink-0 ${
                        message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        message.type === 'warning' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                            'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}>
                        {message.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                        <p className="text-[10px] font-black uppercase tracking-widest">{message.text}</p>
                    </div>
                )}

                <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden custom-scrollbar">
                    <div className="flex-1 min-h-0 p-5">
                        <IngresoLlaves
                            llaves={llaves}
                            seleccionadas={formData.llaves_ids}
                            cargando={fetchingLlaves}
                            error={llavesError}
                            onAlternar={alternarLlave}
                            onReintentar={fetchLlaves}
                        />
                    </div>

                    <aside className="w-full lg:w-[340px] shrink-0 lg:border-l border-gray-200 bg-gray-50/70 lg:overflow-y-auto custom-scrollbar p-4 space-y-4 min-h-0">
                        <IngresoConsumos
                            items={allItems}
                            consumos={formData.consumos}
                            busqueda={searchTerm}
                            onBuscar={setSearchTerm}
                            onAgregar={agregarConsumo}
                            onCambiarCantidad={cambiarCantidadConsumo}
                            onQuitar={quitarConsumo}
                        />

                        <IngresoResumen
                            adultos={adultos}
                            ninos={ninos}
                            consumos={formData.consumos}
                            esInvitado={formData.is_invitado}
                            esSoloDucha={formData.is_solo_ducha}
                            total={total}
                        />

                        <IngresoPago
                            montoPago={formData.monto_pago}
                            medioPago={formData.medio_pago}
                            total={total}
                            onMonto={(v) => setFormData({ ...formData, monto_pago: v })}
                            onMedio={(m) => setFormData({ ...formData, medio_pago: m })}
                        />
                    </aside>
                </div>

                <footer className="shrink-0 px-5 py-3.5 border-t border-gray-200 bg-white flex items-center gap-4">
                    <div className="shrink-0">
                        <p className="text-[8px] font-black text-gray-500 uppercase tracking-[0.2em]">Total</p>
                        <p className="text-2xl font-black text-emerald-950 tracking-tight tabular-nums leading-none">S/ {total.toFixed(2)}</p>
                    </div>
                    <button
                        type="submit"
                        disabled={loading || searchingDni}
                        className="flex-1 h-14 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-30 text-white rounded-xl transition-colors shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-3 active:scale-[0.99]"
                    >
                        {loading ? (
                            <Loader2 className="animate-spin" />
                        ) : (
                            <>
                                <CheckCircle2 size={19} />
                                <span className="font-black uppercase tracking-[0.2em] text-[11px]">Autorizar ingreso</span>
                                <kbd className="hidden sm:inline text-[8px] font-black bg-white/20 px-2 py-1 rounded tracking-widest">Enter</kbd>
                            </>
                        )}
                    </button>
                </footer>
            </form>
        </div>,
        document.body
    );
};

export default NuevoIngresoModal;
