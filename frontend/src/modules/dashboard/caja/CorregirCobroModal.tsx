import { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    ArrowRight,
    Check,
    Loader2,
    Lock,
    Minus,
    Plus,
    Search,
    Undo2,
    X,
} from 'lucide-react';
import api from '../../../api/axios';
import { useAuth } from '../../../context/AuthContext';
import { Boton, Modal, TONOS, cx, tonoDeTipo } from '../../../ui';
import { TARIFA_ADULTO, TARIFA_NINO } from '../ingreso/tarifas';

/**
 * Corrección de un cobro ya registrado.
 *
 * Reemplaza el "Reajuste" de EditarMovimientoModal, que no corregía nada: creaba un
 * movimiento de caja suelto, dejaba el pago original intacto y llenaba el feed de
 * líneas sueltas sin autor real. Aquí la idea es la contraria: una corrección es una
 * VERSIÓN NUEVA del cobro, no un movimiento nuevo. La recepcionista sube y baja
 * cantidades sobre el ticket que el cliente realmente consumió, y el sistema deduce
 * solo cuánto hay que devolver o cobrar.
 *
 * PROTOTIPO: todavía no existen `correcciones_caja` ni `movimientos_caja.usuario_id`,
 * así que el botón final no envía nada — muestra el asiento exacto que se guardará.
 * Sirve para validar el flujo antes de tocar la base.
 */

/** Una línea del ticket: la que ya existía o la que se está agregando ahora. */
interface Linea {
    clave: string;
    /** 'consumo' y 'venta_detalle' ya existen en la BD; 'nuevo' se está agregando. */
    origen: 'consumo' | 'venta_detalle' | 'nuevo';
    /** Id de la fila existente (consumos_visitas / venta_detalles). */
    id: number | null;
    /** Id del producto o servicio del catálogo, solo para las líneas nuevas. */
    catalogoId?: number;
    catalogoTipo?: string;
    nombre: string;
    precio: number;
    cantidadOriginal: number;
    cantidad: number;
}

interface ItemCatalogo {
    id: number;
    nombre: string;
    precio: number;
    tipo: string;
}

export interface CobroACorregir {
    /** Id de la fila de movimientos_caja (solo informativo aquí). */
    id: number;
    origen_tipo?: 'pago' | 'venta' | 'manual';
    origen_id?: number;
    descripcion: string;
    monto: string;
    medio_pago: string;
    cliente_nombre?: string | null;
    created_at: string;
}

interface Props {
    cobro: CobroACorregir;
    /** El turno tiene que estar abierto: un arqueo firmado no se toca. */
    turnoAbierto: boolean;
    onCerrar: () => void;
    /** Recibe el resumen de lo guardado para anunciarlo en el módulo. */
    onExito: (resumen: string) => void;
}

const MOTIVOS_RAPIDOS = [
    'Mesa equivocada',
    'Faltó registrar',
    'Cliente devolvió',
    'No se entregó',
    'Error al digitar',
];

const soles = (n: number) => `S/ ${n.toFixed(2)}`;

/**
 * Las entradas se cobran con tarifa fija (adulto S/10, niño S/5) en
 * ClienteIngresoController, ignorando el precio del catálogo. Si la corrección tomara
 * el precio del catálogo agregaría una entrada a un precio distinto del que se cobró
 * en la puerta — que es justo lo que hace hoy el modal de reajuste.
 */
const precioDeCatalogo = (item: ItemCatalogo): number => {
    const nombre = item.nombre.toLowerCase();
    if (nombre.includes('entrada') && nombre.includes('adulto')) return TARIFA_ADULTO;
    if (nombre.includes('entrada') && (nombre.includes('niñ') || nombre.includes('nin'))) return TARIFA_NINO;
    return Number(item.precio) || 0;
};

const CorregirCobroModal = ({ cobro, turnoAbierto, onCerrar, onExito }: Props) => {
    const { user } = useAuth();

    const [lineas, setLineas] = useState<Linea[]>([]);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [motivo, setMotivo] = useState('');
    // Para lo que hay que cobrar de más el medio es libre —el cliente puede pagarlo como
    // quiera—, pero arranca en el del cobro original porque es lo más probable. Un mixto
    // no sirve de arranque: obligaría a repartir dos montos para agregar S/1.50.
    const [medioDelta, setMedioDelta] = useState(
        cobro.medio_pago === 'mixto' ? 'efectivo' : cobro.medio_pago,
    );

    // Buscador de ítems, oculto hasta que hace falta: el 90 % de las correcciones es
    // bajar una cantidad, no agregar algo. El modal viejo abría con el catálogo entero.
    const [buscadorAbierto, setBuscadorAbierto] = useState(false);
    const [catalogo, setCatalogo] = useState<ItemCatalogo[]>([]);
    const [busqueda, setBusqueda] = useState('');
    const [cargandoCatalogo, setCargandoCatalogo] = useState(false);

    const esManual = !cobro.origen_tipo || cobro.origen_tipo === 'manual';

    useEffect(() => {
        if (esManual || !cobro.origen_id) {
            setCargando(false);
            return;
        }
        api.get(`/movimientos/detalle-origen?tipo=${cobro.origen_tipo}&id=${cobro.origen_id}`)
            .then((res) => {
                setLineas(res.data.map((item: any) => ({
                    clave: `${item.tipo}-${item.id}`,
                    origen: item.tipo,
                    id: item.id,
                    catalogoId: item.catalogo_id ?? undefined,
                    catalogoTipo: item.catalogo_tipo ?? undefined,
                    nombre: item.nombre,
                    precio: Number(item.precio) || 0,
                    cantidadOriginal: Number(item.cantidad) || 0,
                    cantidad: Number(item.cantidad) || 0,
                })));
            })
            .catch(() => setError('No se pudo leer el detalle de este cobro.'))
            .finally(() => setCargando(false));
    }, [cobro.origen_id, cobro.origen_tipo, esManual]);

    const abrirBuscador = () => {
        setBuscadorAbierto(true);
        if (catalogo.length > 0) return;
        setCargandoCatalogo(true);
        api.get('/inventario')
            .then((res) => setCatalogo(res.data.map((i: any) => ({
                id: i.id,
                nombre: i.nombre,
                precio: precioDeCatalogo(i),
                tipo: i.tipo,
            }))))
            .catch(() => setError('No se pudo cargar el catálogo.'))
            .finally(() => setCargandoCatalogo(false));
    };

    const cambiarCantidad = (clave: string, paso: number) => {
        setLineas((prev) => prev
            .map((l) => {
                if (l.clave !== clave) return l;
                // Una línea sin ítem de catálogo (una multa escrita a mano) no puede
                // crecer: el servidor no sabría qué cobrar ni a qué costo. Sí puede bajar.
                const tope = l.origen !== 'nuevo' && !l.catalogoId ? l.cantidadOriginal : Infinity;
                return { ...l, cantidad: Math.min(tope, Math.max(0, l.cantidad + paso)) };
            })
            // Una línea agregada por error y devuelta a cero desaparece; una que ya
            // existía se queda en 0 y tachada, porque quitarla ES la corrección.
            .filter((l) => !(l.origen === 'nuevo' && l.cantidad === 0)));
    };

    const agregarDelCatalogo = (item: ItemCatalogo) => {
        const clave = `nuevo-${item.tipo}-${item.id}`;
        setLineas((prev) => {
            const existente = prev.find((l) => l.clave === clave);
            if (existente) {
                return prev.map((l) => (l.clave === clave ? { ...l, cantidad: l.cantidad + 1 } : l));
            }
            return [...prev, {
                clave,
                origen: 'nuevo',
                id: null,
                catalogoId: item.id,
                catalogoTipo: item.tipo,
                nombre: item.nombre,
                precio: item.precio,
                cantidadOriginal: 0,
                cantidad: 1,
            }];
        });
        // La búsqueda NO se limpia: al hacerlo, la lista volvía al catálogo completo y el
        // segundo clic —el de la segunda unidad— caía sobre un producto distinto. Se
        // detectó probando: dos toques en "Entrada Adulto" agregaron una entrada y un
        // shampoo de S/1.
    };

    const montoAntes = useMemo(
        () => lineas.reduce((t, l) => t + l.precio * l.cantidadOriginal, 0),
        [lineas],
    );
    const montoDespues = useMemo(
        () => lineas.reduce((t, l) => t + l.precio * l.cantidad, 0),
        [lineas],
    );
    const delta = Number((montoDespues - montoAntes).toFixed(2));
    const hayCambios = lineas.some((l) => l.cantidad !== l.cantidadOriginal);

    // Si la cuenta de la visita no coincide con lo que dice el movimiento de caja, la
    // recepcionista tiene que saberlo antes de firmar: pasa con pagos parciales, con
    // cortesías y con las visitas cobradas antes de que existiera el enlace pago↔caja.
    const montoCobrado = Number(cobro.monto) || 0;
    const descuadre = !esManual && Math.abs(montoCobrado - montoAntes) > 0.01;

    /**
     * Una devolución sale por donde entró el dinero. Si el cliente pagó con Yape y se le
     * devuelve en efectivo, sale plata real del cajón contra un ingreso que nunca fue
     * efectivo, y el arqueo del turno cierra corto. El modal viejo dejaba elegirlo libre.
     */
    const medioForzado = delta < 0 ? cobro.medio_pago : null;
    const medioAplicado = medioForzado ?? medioDelta;

    const puedeGuardar = turnoAbierto && hayCambios && motivo.trim().length > 0;

    /**
     * Las líneas tal como las espera el servidor. Aquí no viajan importes: el servidor
     * recalcula todo con los precios de la base, porque un total que llega del navegador
     * es un total que se puede editar desde el navegador.
     *
     * Subir la cantidad de una línea existente NO es un ajuste, es una línea nueva: las
     * unidades que se agregan hoy se costean al costo de hoy y necesitan su propia salida
     * de kardex. El servidor lo rechaza si se envía como ajuste; aquí se traduce solo.
     */
    const lineasParaEnviar = lineas
        .filter((l) => l.cantidad !== l.cantidadOriginal)
        .map((l) => {
            if (l.origen === 'nuevo') {
                return {
                    accion: 'agregar',
                    tipo: l.catalogoTipo === 'servicio' ? 'servicio' : 'producto',
                    id: l.catalogoId,
                    cantidad: l.cantidad,
                };
            }
            if (l.cantidad > l.cantidadOriginal) {
                return {
                    accion: 'agregar',
                    tipo: l.catalogoTipo === 'servicio' ? 'servicio' : 'producto',
                    id: l.catalogoId,
                    cantidad: l.cantidad - l.cantidadOriginal,
                };
            }
            return {
                accion: l.cantidad === 0 ? 'anular' : 'ajustar',
                id: l.id,
                cantidad: l.cantidad,
            };
        });

    /**
     * Los mismos cambios del asiento, pero escritos para leerse. La pantalla de
     * confirmación es para la persona que firma, no para el programador: tiene que poder
     * comprobar de un vistazo que lo que va a quedar registrado es lo que hizo.
     */
    const cambiosLegibles = lineas
        .filter((l) => l.cantidad !== l.cantidadOriginal)
        .map((l) => {
            const diferencia = l.cantidad - l.cantidadOriginal;
            const importe = l.precio * diferencia;
            if (l.origen === 'nuevo') {
                return { clave: l.clave, signo: 'mas' as const, texto: `Se agrega ${l.cantidad} ${l.nombre}`, importe };
            }
            if (l.cantidad === 0) {
                return { clave: l.clave, signo: 'menos' as const, texto: `Se quita ${l.nombre}`, importe };
            }
            return {
                clave: l.clave,
                signo: diferencia > 0 ? ('mas' as const) : ('menos' as const),
                texto: `${l.nombre}: de ${l.cantidadOriginal} a ${l.cantidad}`,
                importe,
            };
        });

    /**
     * Un solo botón y una sola pantalla. La versión anterior abría una segunda ventana de
     * confirmación con un botón "Guardar corrección" idéntico al primero: nadie sabía cuál
     * de los dos guardaba de verdad. Todo lo que hay que revisar —los cambios, el motivo,
     * el dinero a mover y la firma— ya está a la vista encima del botón.
     */
    const guardar = async () => {
        if (!puedeGuardar || guardando) return;

        setGuardando(true);
        setError('');
        try {
            await api.post('/correcciones', {
                origen_tipo: cobro.origen_tipo,
                origen_id: cobro.origen_id,
                motivo: motivo.trim(),
                medio_pago_delta: delta === 0 ? null : medioAplicado,
                lineas: lineasParaEnviar,
            });

            onExito(
                `${cobro.cliente_nombre || cobro.descripcion}: ${soles(montoAntes)} → ${soles(montoDespues)}`
                + (delta === 0 ? ' · sin movimiento de dinero' : delta < 0
                    ? ` · devolver ${soles(Math.abs(delta))} en ${medioAplicado}`
                    : ` · cobrar ${soles(delta)} en ${medioAplicado}`),
            );
        } catch (e: any) {
            // El servidor responde 422 con el motivo escrito para leerse (turno cerrado,
            // devolución que no cabe en el medio, cobro sin movimiento asociado).
            setError(e.response?.data?.message || 'No se pudo guardar la corrección.');
        } finally {
            setGuardando(false);
        }
    };

    const cabecera = (
        <>
            {cobro.cliente_nombre || cobro.descripcion}
        </>
    );
    const subtitulo = [
        cobro.origen_tipo === 'venta' ? 'Venta de barra' : `Visita · ${cobro.descripcion}`,
        `cobrado ${new Date(cobro.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        cobro.medio_pago,
    ].join(' · ');

    return (
        <Modal
            onCerrar={onCerrar}
            titulo={cabecera}
            subtitulo={subtitulo}
            icono={<Undo2 size={20} />}
            tono="editar"
            ancho="md"
            pie={
                <div className="w-full flex items-center justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">
                            Firmará
                        </p>
                        <p className="text-xs font-black text-emerald-950 truncate">
                            {user?.name ?? 'Sin sesión'}
                        </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                        <Boton tono="neutro" variante="fantasma" onClick={onCerrar}>
                            Cancelar
                        </Boton>
                        <Boton
                            tono="editar"
                            icono={<Check size={16} />}
                            cargando={guardando}
                            disabled={!puedeGuardar}
                            onClick={guardar}
                        >
                            Guardar corrección
                        </Boton>
                    </div>
                </div>
            }
        >
            <div className="space-y-5">
                {!turnoAbierto && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex gap-3">
                        <Lock size={18} className="text-rose-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-[11px] font-black uppercase tracking-widest text-rose-700">
                                Turno cerrado
                            </p>
                            <p className="text-xs font-bold text-rose-700/80 leading-relaxed mt-1">
                                Un arqueo firmado no se modifica. Si el error viene de un turno anterior,
                                regístralo como movimiento del turno de hoy citando el cobro original.
                            </p>
                        </div>
                    </div>
                )}

                {esManual && (
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                        <p className="text-xs font-bold text-gray-600">
                            Este movimiento no tiene ítems (es un ingreso o gasto manual): se edita
                            directamente, no se corrige por ticket.
                        </p>
                    </div>
                )}

                {descuadre && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 flex gap-3">
                        <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                        <p className="text-xs font-bold text-amber-800 leading-relaxed">
                            La cuenta de la visita suma {soles(montoAntes)} pero este cobro fue de{' '}
                            {soles(montoCobrado)}. Puede ser un pago parcial o una cortesía: la corrección
                            se aplica sobre la cuenta, y el dinero a mover es solo la diferencia.
                        </p>
                    </div>
                )}

                {error && (
                    <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                        {error}
                    </p>
                )}

                {/* --- Ticket --- */}
                {cargando ? (
                    <div className="py-12 flex justify-center">
                        <Loader2 className="animate-spin text-amber-500" size={28} />
                    </div>
                ) : (
                    <section className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                                Qué se le cobró
                            </label>
                            <Boton
                                tono="crear"
                                variante="suave"
                                tamano="sm"
                                icono={<Plus size={14} />}
                                onClick={abrirBuscador}
                                disabled={!turnoAbierto}
                            >
                                Agregar ítem
                            </Boton>
                        </div>

                        <div className="rounded-2xl border border-emerald-100 divide-y divide-emerald-50 overflow-hidden">
                            {lineas.length === 0 && (
                                <p className="px-4 py-6 text-center text-xs font-bold text-gray-400">
                                    Sin ítems detallados en este cobro.
                                </p>
                            )}
                            {lineas.map((l) => {
                                const anulada = l.cantidad === 0;
                                const cambiada = l.cantidad !== l.cantidadOriginal;
                                return (
                                    <div
                                        key={l.clave}
                                        className={cx(
                                            'flex items-center gap-3 px-4 py-3 transition-colors',
                                            anulada && 'bg-rose-50/50',
                                            !anulada && cambiada && 'bg-amber-50/50',
                                        )}
                                    >
                                        <span className={cx(
                                            'w-1.5 h-8 rounded-full shrink-0',
                                            TONOS[tonoDeTipo(l.catalogoTipo)].punto,
                                        )} />
                                        <div className="min-w-0 flex-1">
                                            <p className={cx(
                                                'text-sm font-black text-emerald-950 truncate',
                                                anulada && 'line-through text-gray-400',
                                            )}>
                                                {l.nombre}
                                            </p>
                                            <p className="text-[10px] font-bold text-gray-400">
                                                {soles(l.precio)} c/u
                                                {l.origen === 'nuevo' && ' · nuevo'}
                                                {cambiada && l.origen !== 'nuevo' && ` · antes ${l.cantidadOriginal}`}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => cambiarCantidad(l.clave, -1)}
                                                disabled={!turnoAbierto || l.cantidad === 0}
                                                className={cx(
                                                    'w-8 h-8 rounded-lg flex items-center justify-center transition-all active:scale-95',
                                                    'disabled:opacity-30 disabled:pointer-events-none',
                                                    TONOS.eliminar.suave,
                                                )}
                                            >
                                                <Minus size={14} />
                                            </button>
                                            <span className="w-8 text-center text-sm font-black text-emerald-950">
                                                {l.cantidad}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => cambiarCantidad(l.clave, 1)}
                                                disabled={!turnoAbierto}
                                                className={cx(
                                                    'w-8 h-8 rounded-lg flex items-center justify-center transition-all active:scale-95',
                                                    'disabled:opacity-30 disabled:pointer-events-none',
                                                    TONOS.crear.suave,
                                                )}
                                            >
                                                <Plus size={14} />
                                            </button>
                                        </div>

                                        <span className={cx(
                                            'w-20 text-right text-sm font-black shrink-0',
                                            anulada ? 'text-gray-300 line-through' : 'text-emerald-950',
                                        )}>
                                            {soles(l.precio * (anulada ? l.cantidadOriginal : l.cantidad))}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* --- Buscador, solo cuando se pide --- */}
                {buscadorAbierto && (
                    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3 animate-slide-up">
                        <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" size={15} />
                                <input
                                    autoFocus
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    placeholder="Buscar producto o servicio…"
                                    className="w-full h-11 pl-9 pr-3 bg-white border border-emerald-200 rounded-xl text-sm font-bold
                                               text-emerald-950 outline-none focus:border-emerald-400 transition-all"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => { setBuscadorAbierto(false); setBusqueda(''); }}
                                className="w-11 h-11 rounded-xl bg-white border border-emerald-200 text-gray-400
                                           hover:text-rose-600 hover:border-rose-200 flex items-center justify-center transition-all"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="max-h-52 overflow-y-auto custom-scrollbar rounded-xl bg-white border border-emerald-100 divide-y divide-emerald-50">
                            {cargandoCatalogo ? (
                                <div className="py-8 flex justify-center">
                                    <Loader2 className="animate-spin text-emerald-500" size={20} />
                                </div>
                            ) : (
                                catalogo
                                    .filter((i) => i.nombre.toLowerCase().includes(busqueda.toLowerCase()))
                                    .slice(0, 40)
                                    .map((item) => (
                                        <button
                                            key={`${item.tipo}-${item.id}`}
                                            type="button"
                                            onClick={() => agregarDelCatalogo(item)}
                                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-emerald-50 transition-colors text-left"
                                        >
                                            <span className={cx('w-1.5 h-6 rounded-full shrink-0', TONOS[tonoDeTipo(item.tipo)].punto)} />
                                            <span className="flex-1 min-w-0 text-xs font-black text-emerald-950 truncate">
                                                {item.nombre}
                                            </span>
                                            <span className="text-xs font-black text-gray-500">{soles(item.precio)}</span>
                                            <Plus size={14} className="text-emerald-500 shrink-0" />
                                        </button>
                                    ))
                            )}
                        </div>
                    </section>
                )}

                {/* --- Motivo --- */}
                <section className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                        Motivo <span className="text-rose-500">·  obligatorio</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                        {MOTIVOS_RAPIDOS.map((m) => (
                            <button
                                key={m}
                                type="button"
                                disabled={!turnoAbierto}
                                onClick={() => setMotivo(m)}
                                className={cx(
                                    'px-3 h-9 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all',
                                    'disabled:opacity-40 disabled:pointer-events-none',
                                    motivo === m
                                        ? 'bg-amber-500 text-white border-amber-500'
                                        : 'bg-white text-gray-500 border-emerald-200 hover:border-amber-300',
                                )}
                            >
                                {m}
                            </button>
                        ))}
                    </div>
                    <input
                        value={motivo}
                        maxLength={255}
                        disabled={!turnoAbierto}
                        onChange={(e) => setMotivo(e.target.value)}
                        placeholder="…o escríbelo"
                        className="w-full h-11 px-4 bg-white border border-emerald-200 rounded-xl text-sm font-bold
                                   text-emerald-950 outline-none focus:border-amber-400 transition-all disabled:opacity-40"
                    />
                </section>

                {/* --- Resultado --- */}
                <section className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
                    {/* Lo que va a quedar registrado, en palabras. Sin esto la persona que
                        firma solo veía dos cifras y tenía que reconstruir de memoria qué
                        tocó. */}
                    {cambiosLegibles.length > 0 && (
                        <div className="rounded-xl bg-white border border-emerald-100 divide-y divide-emerald-50">
                            {cambiosLegibles.map((c) => (
                                <div key={c.clave} className="flex items-center gap-2.5 px-3 py-2">
                                    <span className={cx(
                                        'w-5 h-5 rounded-md shrink-0 flex items-center justify-center',
                                        c.signo === 'mas' ? TONOS.crear.insignia : TONOS.eliminar.insignia,
                                    )}>
                                        {c.signo === 'mas' ? <Plus size={11} /> : <Minus size={11} />}
                                    </span>
                                    <p className="flex-1 min-w-0 text-xs font-bold text-emerald-950 truncate">
                                        {c.texto}
                                    </p>
                                    <span className={cx(
                                        'text-xs font-black shrink-0',
                                        c.signo === 'mas' ? TONOS.crear.texto : TONOS.eliminar.texto,
                                    )}>
                                        {c.importe > 0 ? '+' : '−'} {soles(Math.abs(c.importe))}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="flex items-center justify-center gap-4">
                        <div className="text-center">
                            <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Antes</p>
                            <p className={cx(
                                'text-xl font-black tracking-tight',
                                hayCambios ? 'text-gray-400 line-through' : 'text-emerald-950',
                            )}>
                                {soles(montoAntes)}
                            </p>
                        </div>
                        <ArrowRight size={18} className="text-gray-300" />
                        <div className="text-center">
                            <p className="text-[9px] font-black uppercase tracking-widest text-emerald-600">Ahora</p>
                            <p className="text-3xl font-black text-emerald-950 tracking-tighter">
                                {soles(montoDespues)}
                            </p>
                        </div>
                    </div>

                    {!hayCambios ? (
                        <p className="text-center text-[10px] font-black uppercase tracking-widest text-gray-400">
                            Sube o baja una cantidad para corregir
                        </p>
                    ) : delta === 0 ? (
                        <p className="text-center text-[11px] font-black uppercase tracking-widest text-gray-500">
                            Sin movimiento de dinero · solo cambia el detalle
                        </p>
                    ) : (
                        <div className="space-y-3">
                            <p className={cx(
                                'text-center text-sm font-black uppercase tracking-widest',
                                delta < 0 ? TONOS.eliminar.texto : TONOS.crear.texto,
                            )}>
                                {delta < 0
                                    ? `Devolver ${soles(Math.abs(delta))} al cliente`
                                    : `Cobrar ${soles(delta)} más`}
                            </p>

                            {medioForzado ? (
                                <p className="text-center text-[10px] font-bold text-gray-500">
                                    En <strong className="uppercase">{medioForzado}</strong>, el mismo medio del cobro
                                    original — una devolución sale por donde entró el dinero.
                                </p>
                            ) : (
                                <div className="grid grid-cols-3 gap-2">
                                    {['efectivo', 'yape', 'mixto'].map((m) => (
                                        <button
                                            key={m}
                                            type="button"
                                            onClick={() => setMedioDelta(m)}
                                            className={cx(
                                                'h-10 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all',
                                                medioDelta === m
                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                    : 'bg-white text-gray-500 border-emerald-200 hover:border-emerald-400',
                                            )}
                                        >
                                            {m}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {hayCambios && (
                        <p className="text-center text-[10px] font-bold text-violet-700 border-t border-emerald-100 pt-3">
                            Quedará firmado como <strong>{user?.name ?? 'sin sesión'}</strong> · cualquiera podrá
                            ver quién lo corrigió y cuándo
                        </p>
                    )}
                </section>
            </div>
        </Modal>
    );
};

export default CorregirCobroModal;
