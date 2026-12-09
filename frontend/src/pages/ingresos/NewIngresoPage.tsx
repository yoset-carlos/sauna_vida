import { useControlLlaves } from '../../hooks/useControlLlaves';
import { SelectorLlaves } from '../../components/ingresos/SelectorLlaves';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Ticket,
    Users,
    Key,
    ShoppingBag,
    Search,
    X,
    Minus,
    Plus,
    CheckCircle2,
    AlertTriangle,
    Calendar,
    Wallet,
    ArrowRight,
    User,
    Receipt,
    Sparkles,
    Smile,
    Award,
    HeartHandshake,
    Check,
    Coins,
    QrCode,
    Zap,
    Tag,
} from 'lucide-react';
import { Button, Input, Spinner, Badge } from '../../components/ui';
import api from '../../api/axios.config';
import { useAuthStore } from '../../store/useAuthStore';
import toast from 'react-hot-toast';

/** Convierte la categoría de una tarifa en el nombre de columna `cantidad_*`. */
const tarifaToKey = (categoria: string): string => {
    const cat = categoria.toUpperCase().trim();
    if (cat.includes('ADULTO') && !cat.includes('MAYOR')) return 'cantidad_adultos';
    if (cat.includes('NI') && !cat.includes('NIVEL')) return 'cantidad_ninos';
    if (cat.includes('ADOLESC')) return 'cantidad_adolescentes';
    if (cat.includes('MAYOR')) return 'cantidad_adultos_mayores';
    if (cat.includes('ACADEMIA')) return 'cantidad_academia';
    return 'cantidad_' + categoria.toLowerCase().trim().replace(/[^a-z0-9_]+/g, '_');
};

/** Mapeo de caracteres producidos al pulsar Shift + Número en teclado superior (Español LatAm / España / US) */
const SHIFT_SYMBOLS_MAP: Record<string, number> = {
    '!': 1,
    '"': 2,
    '@': 2,
    '·': 3,
    '#': 3,
    '$': 4,
    '%': 5,
    '&': 6,
    '/': 7,
    '(': 8,
    ')': 9,
};

/** Mapeo de teclas de navegación emitidas por Windows al presionar Shift + Numpad */
const NUMPAD_NAV_MAP: Record<string, number> = {
    'End': 1,
    'ArrowDown': 2,
    'PageDown': 3,
    'ArrowLeft': 4,
    'Clear': 5,
    'ArrowRight': 6,
    'Home': 7,
    'ArrowUp': 8,
    'PageUp': 9,
};

/** Resuelve si un evento de teclado corresponde a un atajo de tarifa (+1 sumar o -1 restar) */
function resolverAtajoTarifa(e: KeyboardEvent): { index: number; delta: number } | null {
    // 1. Símbolos generados al pulsar Shift + Número en fila superior (Español / LatAm / US)
    if (SHIFT_SYMBOLS_MAP[e.key] !== undefined) {
        return { index: SHIFT_SYMBOLS_MAP[e.key] - 1, delta: -1 };
    }

    // 2. Teclas de navegación que emite Windows cuando se presiona Shift + Numpad
    if (NUMPAD_NAV_MAP[e.key] !== undefined && (e.shiftKey || e.code?.startsWith('Numpad'))) {
        return { index: NUMPAD_NAV_MAP[e.key] - 1, delta: -1 };
    }

    // 3. Digit o Numpad vía e.code (Digit1..9, Numpad1..9)
    const matchCode = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
    if (matchCode) {
        const digit = parseInt(matchCode[1], 10);
        const restar = e.shiftKey || e.altKey;
        return { index: digit - 1, delta: restar ? -1 : 1 };
    }

    // 4. Dígito directo en e.key ('1'..'9')
    if (/^[1-9]$/.test(e.key)) {
        const digit = parseInt(e.key, 10);
        const restar = e.shiftKey || e.altKey;
        return { index: digit - 1, delta: restar ? -1 : 1 };
    }

    return null;
}

type ItemCarrito = { producto_id: number; cantidad: number; nombre: string; precio: number };

/*
 * Solo efectivo y Yape.
 *
 * Plin, transferencia y tarjeta se retiraron por decision del responsable
 * (ficha 01: «No mostrar Plin, transferencia ni tarjeta»).
 */
type MetodoPago = 'monto_efectivo' | 'monto_yape';

const METODOS: { campo: MetodoPago; label: string; icon: any; colorDesc: string }[] = [
    { campo: 'monto_efectivo', label: 'Efectivo', icon: Coins, colorDesc: 'Efectivo en billetes o monedas' },
    { campo: 'monto_yape', label: 'Yape', icon: QrCode, colorDesc: 'Pago digital con Yape' },
];

const precioDe = (p: any): number =>
    parseFloat(p.tipo === 'ALQUILER' ? p.precio_alquiler : p.precio_venta) || 0;

/*
 * Favoritos del mostrador. Se acumula frecuencia en localStorage.
 */
const FAVORITOS_KEY = 'ingreso.favoritos.v1';

const leerFrecuencias = (): Record<string, number> => {
    try {
        return JSON.parse(localStorage.getItem(FAVORITOS_KEY) || '{}');
    } catch {
        return {};
    }
};

const registrarUso = (ids: number[]) => {
    try {
        const freq = leerFrecuencias();
        ids.forEach(id => { freq[id] = (freq[id] || 0) + 1; });
        localStorage.setItem(FAVORITOS_KEY, JSON.stringify(freq));
    } catch {
        /* modo privado o storage lleno */
    }
};

/** Superficie de sección con bordes suaves, sombra sutil y animación. */
function Panel({
    className = '',
    style,
    children,
}: {
    className?: string;
    style?: React.CSSProperties;
    children: React.ReactNode;
}) {
    return (
        <section
            style={style}
            className={`rounded-card bg-sauna-surface border border-sauna-border shadow-[var(--sauna-sombra-menu)] transition-all duration-200 ease-out hover:border-sauna-border-strong ${className}`}
        >
            {children}
        </section>
    );
}

/** Cabecera de sección: número, título, badge de atajo y pista. */
function Encabezado({
    paso,
    titulo,
    icono,
    pista,
    badgeAtajo,
    acento = false,
}: {
    paso: number;
    titulo: string;
    icono?: React.ReactNode;
    pista?: React.ReactNode;
    badgeAtajo?: string;
    acento?: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-sauna-ink">
                <span
                    className={`flex size-6 items-center justify-center rounded-lg text-xs font-black shadow-xs transition-transform duration-200 ${
                        acento
                            ? 'bg-gradient-to-br from-sauna-green to-emerald-600 text-sauna-on-accent'
                            : 'bg-sauna-accent-soft text-sauna-accent border border-sauna-accent/20'
                    }`}
                >
                    {paso}
                </span>
                {icono && <span className="text-sauna-ink-secondary">{icono}</span>}
                <span className="tracking-tight">{titulo}</span>
                {badgeAtajo && (
                    <span className="ml-1 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-sauna-control text-sauna-ink-secondary border border-sauna-border">
                        {badgeAtajo}
                    </span>
                )}
            </h2>
            {pista && <span className="text-xs text-sauna-ink-secondary max-sm:hidden">{pista}</span>}
        </div>
    );
}

/** Estilo temático enriquecido por categoría de tarifa */
interface TarifaEstilo {
    icono: any;
    colorKey: string;
    borderActive: string;
    bgActive: string;
    bgLight: string;
    textTitle: string;
    textActive: string;
    badgeClase: string;
    btnPlus: string;
}

function getTarifaVisual(categoria: string): TarifaEstilo {
    const c = categoria.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (c.includes('NIN')) {
        return {
            icono: Smile,
            colorKey: 'azul',
            borderActive: 'border-sky-500 dark:border-sky-400 ring-2 ring-sky-500/20',
            bgActive: 'bg-gradient-to-b from-sky-50 to-sky-100/60 dark:from-sky-950/60 dark:to-sky-900/30',
            bgLight: 'bg-sky-50/50 dark:bg-sky-950/20',
            textTitle: 'text-sky-900 dark:text-sky-200',
            textActive: 'text-sky-600 dark:text-sky-400',
            badgeClase: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-400/30',
            btnPlus: 'bg-sky-600 hover:bg-sky-700 text-white shadow-sky-600/30',
        };
    }
    if (c.includes('ADOLE')) {
        return {
            icono: Sparkles,
            colorKey: 'violeta',
            borderActive: 'border-purple-500 dark:border-purple-400 ring-2 ring-purple-500/20',
            bgActive: 'bg-gradient-to-b from-purple-50 to-purple-100/60 dark:from-purple-950/60 dark:to-purple-900/30',
            bgLight: 'bg-purple-50/50 dark:bg-purple-950/20',
            textTitle: 'text-purple-900 dark:text-purple-200',
            textActive: 'text-purple-600 dark:text-purple-400',
            badgeClase: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-400/30',
            btnPlus: 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/30',
        };
    }
    if (c.includes('ACADEMIA')) {
        return {
            icono: Award,
            colorKey: 'petroleo',
            borderActive: 'border-teal-500 dark:border-teal-400 ring-2 ring-teal-500/20',
            bgActive: 'bg-gradient-to-b from-teal-50 to-teal-100/60 dark:from-teal-950/60 dark:to-teal-900/30',
            bgLight: 'bg-teal-50/50 dark:bg-teal-950/20',
            textTitle: 'text-teal-900 dark:text-teal-200',
            textActive: 'text-teal-600 dark:text-teal-400',
            badgeClase: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/30',
            btnPlus: 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-600/30',
        };
    }
    if (c.includes('SENOR') || c.includes('MAYOR')) {
        return {
            icono: HeartHandshake,
            colorKey: 'indigo',
            borderActive: 'border-amber-500 dark:border-amber-400 ring-2 ring-amber-500/20',
            bgActive: 'bg-gradient-to-b from-amber-50 to-amber-100/60 dark:from-amber-950/60 dark:to-amber-900/30',
            bgLight: 'bg-amber-50/50 dark:bg-amber-950/20',
            textTitle: 'text-amber-900 dark:text-amber-200',
            textActive: 'text-amber-600 dark:text-amber-400',
            badgeClase: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/30',
            btnPlus: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/30',
        };
    }
    // Adulto estándar
    return {
        icono: User,
        colorKey: 'verde',
        borderActive: 'border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/20',
        bgActive: 'bg-gradient-to-b from-emerald-50 to-emerald-100/60 dark:from-emerald-950/60 dark:to-emerald-900/30',
        bgLight: 'bg-emerald-50/50 dark:bg-emerald-950/20',
        textTitle: 'text-emerald-950 dark:text-emerald-200',
        textActive: 'text-emerald-600 dark:text-emerald-400',
        badgeClase: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/30',
        btnPlus: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30',
    };
}

/**
 * Contador -/+ de una categoría de tarifa con animación fluida, feedback háptico visual y colores vivos.
 */
function ContadorTarifa({
    indice,
    categoria,
    precio,
    valor,
    onCambiar,
}: {
    indice: number;
    categoria: string;
    precio: number;
    valor: number;
    onCambiar: (delta: number) => void;
}) {
    const activo = valor > 0;
    const estilo = getTarifaVisual(categoria);
    const Icono = estilo.icono;
    const subtotal = valor * precio;

    return (
        <motion.div
            layout
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.985 }}
            onClick={() => onCambiar(1)}
            style={{ animationDelay: `${indice * 50}ms` }}
            data-activo={activo}
            className={`group relative cursor-pointer select-none rounded-card border transition-all duration-200 ease-out overflow-hidden shadow-xs hover:shadow-md flex flex-col justify-between h-full ${
                activo
                    ? `${estilo.borderActive} ${estilo.bgActive}`
                    : 'border-sauna-border bg-sauna-surface hover:border-sauna-border-strong hover:bg-sauna-control/40'
            }`}
        >
            <div className="p-3 text-center flex-1 flex flex-col justify-between">
                {/* Cabecera de la tarjeta: Tecla + Icono + Nombre */}
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span
                        className={`inline-flex items-center justify-center size-5 rounded-md text-[11px] font-black tracking-tight border transition-transform duration-200 group-hover:scale-110 ${
                            activo
                                ? estilo.badgeClase
                                : 'bg-sauna-control text-sauna-ink-secondary border-sauna-border'
                        }`}
                        title={`Presiona la tecla ${indice + 1}`}
                    >
                        {indice + 1}
                    </span>

                    <span className="flex items-center gap-1 min-w-0">
                        <Icono
                            className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                                activo ? estilo.textActive : 'text-sauna-ink-muted'
                            }`}
                        />
                        <span
                            className={`text-xs font-black uppercase tracking-wide truncate ${
                                activo ? estilo.textTitle : 'text-sauna-ink'
                            }`}
                        >
                            {categoria}
                        </span>
                    </span>

                    <div className="size-5 shrink-0" />
                </div>

                {/* Precio Unitario */}
                <p className="text-xs font-semibold text-sauna-ink-secondary tabular-nums">
                    S/ {precio.toFixed(2)}
                </p>

                {/* Espacio fijo reservado para el subtotal: evita saltos de altura y desalineación */}
                <div className="h-5 flex items-center justify-center mt-1">
                    {activo && (
                        <motion.span
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className={`inline-block text-[11px] font-black px-2 py-0.5 rounded-full border ${estilo.badgeClase}`}
                        >
                            = S/ {subtotal.toFixed(2)}
                        </motion.span>
                    )}
                </div>
            </div>

            {/* Controles de incremento y decremento anclados al fondo */}
            <div className="mt-auto flex items-center justify-between px-2.5 pb-2.5 pt-1.5 border-t border-sauna-border/50 bg-sauna-surface/40 backdrop-blur-xs">
                <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    aria-label={`Quitar ${categoria}`}
                    onClick={e => {
                        e.stopPropagation();
                        onCambiar(-1);
                    }}
                    disabled={valor === 0}
                    className={`relative flex size-8 items-center justify-center rounded-lg transition-all ${
                        valor === 0
                            ? 'opacity-30 cursor-not-allowed bg-sauna-control text-sauna-ink-muted'
                            : 'bg-sauna-control text-sauna-ink hover:bg-sauna-border hover:text-sauna-danger shadow-xs'
                    }`}
                >
                    <Minus className="w-3.5 h-3.5" />
                </motion.button>

                <div className="flex flex-col items-center justify-center px-1">
                    <AnimatePresence mode="popLayout">
                        <motion.span
                            key={valor}
                            initial={{ y: 5, opacity: 0, scale: 0.8 }}
                            animate={{ y: 0, opacity: 1, scale: 1 }}
                            exit={{ y: -5, opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.15 }}
                            className={`text-2xl font-black tabular-nums ${
                                activo ? `${estilo.textActive} scale-110 drop-shadow-xs` : 'text-sauna-ink-muted'
                            }`}
                        >
                            {valor}
                        </motion.span>
                    </AnimatePresence>
                </div>

                <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    aria-label={`Agregar ${categoria}`}
                    onClick={e => {
                        e.stopPropagation();
                        onCambiar(1);
                    }}
                    className={`relative flex size-8 items-center justify-center rounded-lg transition-all shadow-xs ${
                        activo
                            ? estilo.btnPlus
                            : 'bg-sauna-accent-soft text-sauna-accent hover:bg-sauna-accent hover:text-sauna-on-accent'
                    }`}
                >
                    <Plus className="w-4 h-4" />
                </motion.button>
            </div>
        </motion.div>
    );
}

export default function NewIngresoPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [searchParams] = useSearchParams();
    const reservaId = searchParams.get('reserva_id');
    const user = useAuthStore(state => state.user);

    // --- Cliente -------------------------------------------------------------
    const [dni, setDni] = useState('');
    const [nombre, setNombre] = useState('');
    const [clienteId, setClienteId] = useState<number | null>(null);
    const [dniEstado, setDniEstado] = useState<'vacio' | 'buscando' | 'ok' | 'sin_datos'>('vacio');
    const [cuentaPrevia, setCuentaPrevia] = useState<any | null>(null);

    // --- Aforo, llaves y carrito ---------------------------------------------
    const [cantidades, setCantidades] = useState<Record<string, number>>({});
    const [llaves, setLlaves] = useState(1);
    const {data:controlLlaves}=useControlLlaves();
    const [llaveIds,setLlaveIds]=useState<number[]>([]);
    const [consumos, setConsumos] = useState<ItemCarrito[]>([]);

    // --- Adelanto opcional ---------------------------------------------------
    const [adelantoAbierto, setAdelantoAbierto] = useState(false);
    const [metodo, setMetodo] = useState<MetodoPago>('monto_efectivo');
    const [montoAdelanto, setMontoAdelanto] = useState('');

    // --- Buscador de productos ----------------------------------------------
    const [busqueda, setBusqueda] = useState('');
    const [resaltado, setResaltado] = useState(0);

    const [enviando, setEnviando] = useState(false);
    const [reserva, setReserva] = useState<any | null>(null);

    const dniRef = useRef<HTMLInputElement>(null);
    const nombreRef = useRef<HTMLInputElement>(null);
    const personasRef = useRef<HTMLDivElement>(null);
    const busquedaRef = useRef<HTMLInputElement>(null);
    const llavesRef = useRef<HTMLInputElement>(null);
    /* Descarta respuestas de un DNI que el cajero ya reescribió. */
    const dniToken = useRef(0);

    const { data: tarifas } = useQuery({
        queryKey: ['tarifas'],
        queryFn: async () => {
            const res = await api.get('/tarifas');
            return (res.data.data || []).filter((t: any) => t.activo);
        },
    });

    const { data: productos } = useQuery({
        queryKey: ['productos', 'ingreso'],
        queryFn: async () => {
            const res = await api.get('/productos/ingreso');
            return res.data.data || [];
        },
    });

    /* Inicializar cantidades */
    useEffect(() => {
        if (!tarifas?.length) return;
        setCantidades(prev => {
            if (Object.keys(prev).length) return prev;
            const init: Record<string, number> = {};
            tarifas.forEach((t: any) => { init[(t.clave || tarifaToKey(t.categoria))] = 0; });
            return init;
        });
    }, [tarifas]);

    // Reserva vinculada
    useEffect(() => {
        if (!reservaId) return;
        api.get(`/reservas/detalle?id=${reservaId}`)
            .then(res => {
                const r = res.data.data;
                setReserva(r);
                if (r.cliente_id) setClienteId(r.cliente_id);
                if (r.cliente_nombre) setNombre(r.cliente_nombre);
                if (r.cliente_dni) setDni(r.cliente_dni);
                setDniEstado('ok');
            })
            .catch(() => toast.error('No pude cargar la reserva vinculada'));
    }, [reservaId]);

    const enfocarPersonas = useCallback(() => {
        dniRef.current?.blur();
        personasRef.current?.focus();
    }, []);

    const enfocarNombre = useCallback(() => {
        nombreRef.current?.focus();
        nombreRef.current?.select();
    }, []);

    const resolverDni = useCallback(async (valor: string) => {
        const token = ++dniToken.current;
        setDniEstado('buscando');
        setClienteId(null);
        setNombre('');
        setCuentaPrevia(null);

        try {
            const local = await api.get(`/ingresos/identificar?dni=${valor}`);
            if (token !== dniToken.current) return;

            const exacto = local.data.data?.cliente;
            if (exacto) {
                setClienteId(exacto.id);
                setNombre(exacto.nombre_completo || '');
                setDniEstado('ok');

                if (exacto.es_academia) {
                    setCantidades(prev => {
                        const next = { ...prev };
                        (tarifas || []).forEach((t: any) => {
                            if (t.clave_legacy === 'cantidad_adultos') next[t.clave] = 0;
                            if (t.clave_legacy === 'cantidad_academia') next[t.clave] = 1;
                        });
                        return next;
                    });
                    toast.success('Cliente de academia: tarifa ajustada');
                }
                setCuentaPrevia(local.data.data?.ingreso || null);
                return;
            }

            const reniec = await api.get(`/clientes/consultar-dni?dni=${valor}`);
            if (token !== dniToken.current) return;

            const encontrado = reniec.data.data?.nombre_completo || '';
            setClienteId(null);
            setNombre(encontrado);
            setDniEstado(encontrado ? 'ok' : 'sin_datos');
            if (!encontrado) enfocarNombre();
        } catch {
            if (token !== dniToken.current) return;
            setClienteId(null);
            setDniEstado('sin_datos');
            enfocarNombre();
        }
    }, [enfocarNombre, tarifas]);

    const onDniChange = (valor: string) => {
        const limpio = valor.replace(/\D/g, '').slice(0, 8);
        setDni(limpio);

        if (limpio.length < 8) {
            dniToken.current++;
            setClienteId(null);
            setNombre('');
            setCuentaPrevia(null);
            setDniEstado('vacio');
            return;
        }

        enfocarPersonas();
        resolverDni(limpio);
    };

    const cambiarCantidad = useCallback((key: string, delta: number) => {
        setCantidades(prev => ({ ...prev, [key]: Math.max(0, (prev[key] || 0) + delta) }));
    }, []);

    // --- Carrito -------------------------------------------------------------
    const agregarProducto = useCallback((p: any) => {
        setConsumos(prev => {
            const yaEsta = prev.find(c => c.producto_id === p.id);
            if (yaEsta) {
                return prev.map(c => c.producto_id === p.id ? { ...c, cantidad: c.cantidad + 1 } : c);
            }
            return [...prev, { producto_id: p.id, cantidad: 1, nombre: p.nombre, precio: precioDe(p) }];
        });
        setBusqueda('');
        setResaltado(0);
    }, []);

    const cambiarCantidadItem = (id: number, delta: number) => {
        setConsumos(prev => prev
            .map(c => c.producto_id === id ? { ...c, cantidad: c.cantidad + delta } : c)
            .filter(c => c.cantidad > 0));
    };

    const quitarProducto = (id: number) =>
        setConsumos(prev => prev.filter(c => c.producto_id !== id));

    const coincidencias = useMemo(() => {
        if (busqueda.trim().length < 2 || !productos) return [];
        const q = busqueda.toLowerCase();
        return productos.filter((p: any) => p.nombre?.toLowerCase().includes(q)).slice(0, 6);
    }, [busqueda, productos]);

    const favoritos = useMemo(() => {
        if (!productos?.length) return [];
        const freq = leerFrecuencias();
        const conUso = productos
            .filter((p: any) => freq[p.id])
            .sort((a: any, b: any) => freq[b.id] - freq[a.id]);
        const relleno = productos.filter((p: any) => p.tipo === 'VENTA' && !freq[p.id]);
        return [...conUso, ...relleno].slice(0, 8);
    }, [productos]);

    // --- Totales -------------------------------------------------------------
    const totalPersonas = useMemo(() => (tarifas || []).reduce((sum: number, t: any) => {
        const qty = cantidades[(t.clave || tarifaToKey(t.categoria))] || 0;
        return sum + qty * (parseFloat(t.precio) || 0);
    }, 0), [tarifas, cantidades]);

    const totalConsumos = useMemo(
        () => consumos.reduce((sum, c) => sum + c.precio * c.cantidad, 0),
        [consumos]
    );

    const totalCuenta = totalPersonas + totalConsumos;

    const totalPax = useMemo(
        () => Object.values(cantidades).reduce((a, b) => a + b, 0),
        [cantidades]
    );

    const adelanto = Math.min(parseFloat(montoAdelanto) || 0, totalCuenta);
    const saldo = Math.max(0, totalCuenta - adelanto);
    const pagaAhora = adelantoAbierto && adelanto > 0;

    // --- Registro ------------------------------------------------------------
    const registrar = useCallback(async () => {
        if (enviando) return;
        if (dniEstado === 'buscando') { toast.error('Espera a que termine la búsqueda del DNI'); return; }

        if (totalPax === 0 && consumos.length === 0) {
            toast.error('Agrega al menos una persona o un consumo');
            personasRef.current?.focus();
            return;
        }

        setEnviando(true);
        try {
            const payload: Record<string, any> = {
                ...cantidades,
                cliente_id: clienteId,
                cliente_nombre: clienteId ? nombre : nombre.trim(),
                cliente_dni: clienteId ? null : (dni.length === 8 ? dni : null),
                reserva_id: reservaId ? parseInt(reservaId, 10) : null,
                llaves_entregadas: controlLlaves?.modalidad==='NUMERACION'?0:llaves,
                llave_ids: controlLlaves?.modalidad==='NUMERACION'?llaveIds:[],
                control_llaves_version: controlLlaves?.version,
                consumos: consumos.map(c => ({ producto_id: c.producto_id, cantidad: c.cantidad })),
                pago_anticipado: pagaAhora,
                usuario_id: user?.id,
            };

            METODOS.forEach(m => { payload[m.campo] = 0; });
            if (pagaAhora) payload[metodo] = adelanto;

            const { data } = await api.post('/ingresos', payload);

            queryClient.invalidateQueries({ queryKey: ['activos'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            queryClient.invalidateQueries({ queryKey: ['inicio-ventas'] });
            queryClient.invalidateQueries({ queryKey: ['inicio-graficos'] });
            if (pagaAhora) {
                queryClient.invalidateQueries({ queryKey: ['caja-sesion'] });
                queryClient.invalidateQueries({ queryKey: ['caja-movimientos'] });
            }

            registrarUso(consumos.map(c => c.producto_id));

            const codigo = data.data?.codigo || '';
            toast.success(
                pagaAhora
                    ? `Cuenta ${codigo} abierta · adelanto S/ ${adelanto.toFixed(2)}`
                    : `Cuenta ${codigo} abierta · se cobra al salir`
            );
            navigate('/ingresos');
        } catch (e: any) {
            toast.error(
                e.response?.data?.error?.message
                || e.response?.data?.message
                || 'No se pudo abrir la cuenta'
            );
            setEnviando(false);
        }
    }, [
        enviando, totalPax, consumos, cantidades, clienteId, nombre, dni, reservaId,
        llaves, llaveIds, controlLlaves, pagaAhora, metodo, adelanto, user, navigate, queryClient, dniEstado, dniEstado,
    ]);

    // --- Teclado -------------------------------------------------------------
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = document.activeElement as HTMLElement | null;
            const enInput = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');

            if (e.key === 'F2') { e.preventDefault(); busquedaRef.current?.focus(); return; }
            if (e.key === 'F3') { e.preventDefault(); dniRef.current?.focus(); dniRef.current?.select(); return; }
            if (e.key === 'F4') { e.preventDefault(); if(controlLlaves?.modalidad==='NUMERACION') document.getElementById('nueva-llave')?.focus(); else {llavesRef.current?.focus(); llavesRef.current?.select();} return; }
            if (e.key === 'F8') {
                e.preventDefault();
                setAdelantoAbierto(v => {
                    if (!v && !montoAdelanto) setMontoAdelanto(totalCuenta.toFixed(2));
                    return !v;
                });
                return;
            }
            if (e.key === 'Escape' && adelantoAbierto) { setAdelantoAbierto(false); return; }

            // Procesar atajos de tarifas (1-6 sumar, Shift/Alt/Numpad restar)
            const atajo = resolverAtajoTarifa(e);
            if (atajo && tarifas?.length) {
                const { index, delta } = atajo;
                if (index < tarifas.length) {
                    const enTextoLibre = el === nombreRef.current || el === busquedaRef.current;
                    const enInputNumerico = el === dniRef.current || el === llavesRef.current;

                    // Si está en texto libre y es para sumar número normal, no interceptar
                    if (enTextoLibre && delta > 0) return;
                    // Si está en input numérico y es para sumar número normal, dejar que se escriba en el input
                    if (enInputNumerico && delta > 0) return;

                    // Para restar (Shift/Alt/Numpad) o si no está enfocado en input, ejecutar cambio de tarifa
                    e.preventDefault();
                    cambiarCantidad((tarifas[index].clave || tarifaToKey(tarifas[index].categoria)), delta);
                    return;
                }
            }

            if (enInput) return;

            if (e.key === 'Enter') { e.preventDefault(); registrar(); return; }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [adelantoAbierto, montoAdelanto, totalCuenta, registrar, tarifas, cambiarCantidad]);

    const onBusquedaKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!coincidencias.length) {
            if (e.key === 'Enter') { e.preventDefault(); registrar(); }
            return;
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); setResaltado(i => (i + 1) % coincidencias.length); }
        if (e.key === 'ArrowUp') { e.preventDefault(); setResaltado(i => (i - 1 + coincidencias.length) % coincidencias.length); }
        if (e.key === 'Enter') { e.preventDefault(); agregarProducto(coincidencias[resaltado]); }
        if (e.key === 'Escape') { setBusqueda(''); }
    };

    return (
        <div className="mx-auto max-w-[1440px] space-y-5 pb-10">

            {/* Cabecera Principal */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-sauna-surface border border-sauna-border p-4 shadow-xs">
                <div className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20">
                        <Ticket className="size-6 shrink-0" />
                    </span>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-sauna-ink md:text-2xl">
                                Nuevo Ingreso
                            </h1>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Cuenta Abierta
                            </span>
                        </div>
                        <p className="text-xs text-sauna-ink-secondary mt-0.5">
                            Registra el acceso rápido de clientes y consumos · El cobro se realiza al salir
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sauna-control text-xs text-sauna-ink-secondary border border-sauna-border">
                        <span className="font-bold text-sauna-ink">Atajos:</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-sauna-surface border border-sauna-border font-mono text-[11px]">F3</kbd> Cliente
                        <kbd className="px-1.5 py-0.5 rounded bg-sauna-surface border border-sauna-border font-mono text-[11px]">1-5</kbd> Personas
                        <kbd className="px-1.5 py-0.5 rounded bg-sauna-surface border border-sauna-border font-mono text-[11px]">F2</kbd> Consumos
                        <kbd className="px-1.5 py-0.5 rounded bg-sauna-surface border border-sauna-border font-mono text-[11px]">F8</kbd> Adelanto
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => navigate('/ingresos')}>
                        Cancelar
                    </Button>
                </div>
            </div>

            {/* Aviso de Reserva vinculada si existe */}
            {reserva && (
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-card border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-3 shadow-xs"
                >
                    <Calendar className="w-5 h-5 text-amber-600 shrink-0" />
                    <div className="flex-1 min-w-0 text-sm text-amber-800 dark:text-amber-200">
                        <span className="font-bold">{reserva.recurso_nombre}</span>
                        <span> · {String(reserva.hora_inicio || '').substring(0, 5)}</span>
                        {parseFloat(reserva.adelanto) > 0 && (
                            <span className="font-semibold"> · Adelanto de reserva: S/ {parseFloat(reserva.adelanto).toFixed(2)}</span>
                        )}
                    </div>
                    <Badge variant="warning">Reserva vinculada</Badge>
                </motion.div>
            )}

            {/* 1 · Cliente */}
            <Panel className="p-4 sm:p-5 space-y-3.5">
                <Encabezado
                    paso={1}
                    titulo="Cliente"
                    badgeAtajo="F3"
                    pista="Opcional · Presiona Enter para saltar a tarifas"
                />

                <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-3">
                    {/* Input DNI */}
                    <div className="relative">
                        <input
                            ref={dniRef}
                            autoFocus
                            inputMode="numeric"
                            placeholder="DNI · 8 dígitos"
                            value={dni}
                            onChange={e => onDniChange(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (dni.length === 0) enfocarNombre();
                                    else enfocarPersonas();
                                }
                            }}
                            className="h-11 w-full rounded-control border border-sauna-border bg-sauna-control px-4 text-center text-lg font-bold tracking-[0.2em] text-sauna-ink tabular-nums outline-none placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-sauna-ink-secondary focus:border-sauna-green focus:ring-2 focus:ring-sauna-green/20 transition-all shadow-xs"
                        />
                        <span className="absolute right-3 top-3 text-[10px] font-bold text-sauna-ink-muted bg-sauna-surface px-1.5 py-0.5 rounded border border-sauna-border pointer-events-none">
                            F3
                        </span>
                    </div>

                    {/* Input Nombre con Indicador de Estado */}
                    <div
                        className={`flex h-11 items-center gap-2.5 rounded-control border px-3.5 transition-all shadow-xs focus-within:ring-2 ${
                            dniEstado === 'ok'
                                ? 'border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 focus-within:border-emerald-500 focus-within:ring-emerald-500/20'
                                : dniEstado === 'sin_datos'
                                ? 'border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 focus-within:border-amber-500 focus-within:ring-amber-500/20'
                                : dniEstado === 'buscando'
                                ? 'border-sky-500/40 bg-sky-50/60 dark:bg-sky-950/30 focus-within:border-sky-500 focus-within:ring-sky-500/20'
                                : 'border-sauna-border bg-sauna-surface focus-within:border-sauna-green focus-within:ring-sauna-green/20'
                        }`}
                    >
                        {dniEstado === 'buscando' ? (
                            <Spinner size="sm" />
                        ) : dniEstado === 'ok' ? (
                            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}>
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            </motion.div>
                        ) : dniEstado === 'sin_datos' ? (
                            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                        ) : (
                            <User className="w-4 h-4 text-sauna-ink-muted shrink-0" />
                        )}

                        <input
                            ref={nombreRef}
                            value={nombre}
                            onChange={e => setNombre(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    enfocarPersonas();
                                }
                            }}
                            placeholder={
                                dniEstado === 'buscando'
                                    ? 'Consultando en RENIEC...'
                                    : dniEstado === 'sin_datos'
                                    ? 'Sin datos en RENIEC: escribe el nombre del cliente'
                                    : 'Nombre o razón social (opcional)'
                            }
                            className="flex-1 min-w-0 bg-transparent outline-none text-sm font-semibold text-sauna-ink placeholder:font-normal placeholder:text-sauna-ink-secondary"
                        />

                        {dniEstado === 'ok' && (
                            <motion.div initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}>
                                {clienteId ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-500/30">
                                        <Check className="w-3.5 h-3.5" /> Registrado
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-800 dark:text-sky-200 border border-sky-500/30">
                                        RENIEC
                                    </span>
                                )}
                            </motion.div>
                        )}
                    </div>
                </div>

                {/* Cuenta previa activa del cliente */}
                {cuentaPrevia && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center gap-3 shadow-xs"
                    >
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="text-sm font-medium text-amber-900 dark:text-amber-200 flex-1 min-w-0">
                            <strong>{nombre || 'Este cliente'}</strong> ya tiene la cuenta{' '}
                            <span className="font-mono font-bold bg-amber-200/50 dark:bg-amber-800/40 px-1.5 py-0.5 rounded">
                                {cuentaPrevia.codigo}
                            </span>{' '}
                            abierta.
                        </span>
                        <Button size="sm" variant="secondary" onClick={() => navigate('/ingresos')}>
                            Ir a esa cuenta
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setCuentaPrevia(null)}>
                            Abrir otra cuenta
                        </Button>
                    </motion.div>
                )}
            </Panel>

            {/* 2 · Personas (Tarifas) */}
            <Panel className="p-4 sm:p-5 space-y-3.5">
                <Encabezado
                    paso={2}
                    titulo="Personas & Entradas"
                    badgeAtajo={tarifas?.length ? `1 - ${tarifas.length}` : '1 - 5'}
                    icono={<Users className="w-4 h-4" />}
                    pista={`Teclas 1 a ${tarifas?.length || 5} para sumar · Mantén Shift + Número para restar`}
                />

                <div
                    ref={personasRef}
                    tabIndex={-1}
                    className={`grid gap-3 rounded-control outline-none focus:ring-2 focus:ring-sauna-green/20 ${
                        (tarifas?.length || 0) <= 4
                            ? 'grid-cols-2 sm:grid-cols-4'
                            : (tarifas?.length || 0) === 6
                            ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
                            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                    }`}
                >
                    {(tarifas || []).map((t: any, i: number) => {
                        const key = (t.clave || tarifaToKey(t.categoria));
                        return (
                            <ContadorTarifa
                                key={t.id}
                                indice={i}
                                categoria={t.categoria}
                                precio={parseFloat(t.precio) || 0}
                                valor={cantidades[key] || 0}
                                onCambiar={delta => cambiarCantidad(key, delta)}
                            />
                        );
                    })}
                </div>
            </Panel>

            {/* 3 · Consumos + 4 · La Cuenta */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">

                {/* 3 · Consumos */}
                <Panel className="p-4 sm:p-5 space-y-4">
                    <Encabezado
                        paso={3}
                        titulo="Consumos & Bar"
                        badgeAtajo="F2"
                        icono={<ShoppingBag className="w-4 h-4" />}
                        pista="Opcional · Puedes añadir productos ahora o durante la estadía"
                    />

                    {/* Buscador de productos */}
                    <div className="relative">
                        <Input
                            ref={busquedaRef}
                            placeholder="Buscar bebida, snack o toalla... (F2)"
                            value={busqueda}
                            onChange={e => {
                                setBusqueda(e.target.value);
                                setResaltado(0);
                            }}
                            onKeyDown={onBusquedaKeyDown}
                            icon={<Search className="w-4 h-4 text-sauna-ink-muted" />}
                        />
                        {coincidencias.length > 0 && (
                            <div className="absolute z-40 mt-1.5 w-full overflow-hidden rounded-card bg-sauna-elevated shadow-xl ring-1 ring-sauna-border/80 divide-y divide-sauna-border">
                                {coincidencias.map((p: any, i: number) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onMouseEnter={() => setResaltado(i)}
                                        onClick={() => agregarProducto(p)}
                                        className={`w-full text-left px-4 py-3 flex justify-between items-center gap-3 transition-colors ${
                                            i === resaltado
                                                ? 'bg-emerald-500/10 text-emerald-950 dark:text-emerald-200'
                                                : 'hover:bg-sauna-control'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className="flex size-7 items-center justify-center rounded-lg bg-sauna-control text-sauna-accent text-xs">
                                                <ShoppingBag className="w-3.5 h-3.5" />
                                            </span>
                                            <div className="truncate">
                                                <p className="text-sm font-bold text-sauna-ink truncate">{p.nombre}</p>
                                                <span className="text-[11px] font-medium text-sauna-ink-secondary uppercase">
                                                    {p.tipo} · Stock: {p.stock ?? '∞'}
                                                </span>
                                            </div>
                                        </div>
                                        <span className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                            S/ {precioDe(p).toFixed(2)}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Carrito de productos agregados */}
                    {consumos.length > 0 ? (
                        <div className="space-y-2">
                            <p className="text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5" /> Productos añadidos a la cuenta
                            </p>
                            <div className="overflow-hidden rounded-xl border border-sauna-border bg-sauna-surface divide-y divide-sauna-border">
                                <AnimatePresence mode="popLayout">
                                    {consumos.map(c => (
                                        <motion.div
                                            key={c.producto_id}
                                            layout
                                            initial={{ opacity: 0, x: -10 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: 10 }}
                                            transition={{ duration: 0.18 }}
                                            className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-sauna-control/40 transition-colors"
                                        >
                                            <span className="flex-1 min-w-0 font-semibold text-sm text-sauna-ink truncate">
                                                {c.nombre}
                                            </span>
                                            <span className="text-xs font-bold text-sauna-ink-secondary tabular-nums">
                                                S/ {(c.precio * c.cantidad).toFixed(2)}
                                            </span>
                                            <div className="flex items-center gap-1 bg-sauna-control rounded-lg p-0.5 border border-sauna-border">
                                                <button
                                                    type="button"
                                                    aria-label={`Quitar uno de ${c.nombre}`}
                                                    onClick={() => cambiarCantidadItem(c.producto_id, -1)}
                                                    className="size-6 rounded bg-sauna-surface hover:bg-sauna-border text-sauna-ink flex items-center justify-center transition-colors shadow-2xs"
                                                >
                                                    <Minus className="w-3 h-3" />
                                                </button>
                                                <span className="w-6 text-center text-xs font-black tabular-nums">
                                                    {c.cantidad}
                                                </span>
                                                <button
                                                    type="button"
                                                    aria-label={`Agregar uno de ${c.nombre}`}
                                                    onClick={() => cambiarCantidadItem(c.producto_id, 1)}
                                                    className="size-6 rounded bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-colors shadow-2xs"
                                                >
                                                    <Plus className="w-3 h-3" />
                                                </button>
                                            </div>
                                            <button
                                                type="button"
                                                aria-label={`Sacar ${c.nombre}`}
                                                onClick={() => quitarProducto(c.producto_id)}
                                                className="text-sauna-ink-muted hover:text-sauna-danger p-1 rounded-md hover:bg-sauna-danger-soft transition-colors"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl border border-dashed border-sauna-border p-4 text-center">
                            <ShoppingBag className="w-6 h-6 text-sauna-ink-muted mx-auto mb-1 opacity-50" />
                            <p className="text-xs text-sauna-ink-secondary">
                                No has agregado consumos todavía. Puedes usar el buscador o elegir de los favoritos:
                            </p>
                        </div>
                    )}

                    {/* Chips de productos favoritos */}
                    {favoritos.length > 0 && (
                        <div className="space-y-2 pt-1">
                            <span className="text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary flex items-center gap-1">
                                <Zap className="w-3.5 h-3.5 text-amber-500" /> Favoritos de mostrador
                            </span>
                            <div className="flex flex-wrap gap-2">
                                {favoritos.map((p: any) => (
                                    <motion.button
                                        key={p.id}
                                        type="button"
                                        whileHover={{ y: -2, scale: 1.02 }}
                                        whileTap={{ scale: 0.95 }}
                                        onClick={() => agregarProducto(p)}
                                        className="group flex items-center gap-2 px-3 py-2 rounded-xl border border-sauna-border bg-sauna-surface hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-left transition-all shadow-2xs"
                                    >
                                        <div className="min-w-0">
                                            <span className="block text-xs font-bold text-sauna-ink truncate max-w-[150px] group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                                                {p.nombre}
                                            </span>
                                            <span className="block text-[11px] font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                S/ {precioDe(p).toFixed(2)}
                                            </span>
                                        </div>
                                        <Plus className="w-3.5 h-3.5 text-sauna-ink-muted group-hover:text-emerald-600 transition-colors" />
                                    </motion.button>
                                ))}
                            </div>
                        </div>
                    )}
                </Panel>

                {/* 4 · La Cuenta (Sidebar Resumen) */}
                <Panel className="p-4 sm:p-5 space-y-4 lg:sticky lg:top-4 border-sauna-border shadow-md">
                    <Encabezado
                        paso={4}
                        titulo="Resumen de Cuenta"
                        icono={<Receipt className="w-4 h-4 text-emerald-600" />}
                    />

                    {/* Hero Card Total de la Cuenta */}
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-4 text-white shadow-lg shadow-emerald-700/25">
                        <Receipt className="absolute -bottom-4 -right-4 size-28 text-white/10 pointer-events-none" />
                        <span className="text-[11px] font-black uppercase tracking-[0.18em] text-emerald-100">
                            Total de la Cuenta
                        </span>
                        <div className="mt-1 flex items-baseline gap-1">
                            <span className="text-3xl font-black tabular-nums tracking-tight">
                                S/ {totalCuenta.toFixed(2)}
                            </span>
                        </div>
                        <p className="mt-2 text-xs text-emerald-100/80">
                            {pagaAhora ? 'Adelanto parcial activado' : 'Pendiente de cobro al salir'}
                        </p>
                    </div>

                    {/* Desglose de importes */}
                    <div className="space-y-2.5 text-sm pt-1">
                        <div className="flex justify-between items-center py-1 border-b border-sauna-border/60">
                            <span className="text-sauna-ink-secondary flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-sauna-ink-muted" /> Personas
                                {totalPax > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full text-xs font-bold bg-sauna-control text-sauna-ink">
                                        {totalPax}
                                    </span>
                                )}
                            </span>
                            <span className="font-bold text-sauna-ink tabular-nums">
                                S/ {totalPersonas.toFixed(2)}
                            </span>
                        </div>

                        <div className="flex justify-between items-center py-1 border-b border-sauna-border/60">
                            <span className="text-sauna-ink-secondary flex items-center gap-1.5">
                                <ShoppingBag className="w-3.5 h-3.5 text-sauna-ink-muted" /> Consumos
                                {consumos.length > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full text-xs font-bold bg-sauna-control text-sauna-ink">
                                        {consumos.reduce((a, b) => a + b.cantidad, 0)}
                                    </span>
                                )}
                            </span>
                            <span className="font-bold text-sauna-ink tabular-nums">
                                S/ {totalConsumos.toFixed(2)}
                            </span>
                        </div>

                        {reserva && (
                            <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 rounded-lg p-2.5 border border-amber-500/20">
                                El servicio reservado se cargará a la cuenta al confirmar el ingreso.
                            </p>
                        )}
                    </div>

                    {controlLlaves?.modalidad==='NUMERACION' ? <SelectorLlaves value={llaveIds} onChange={setLlaveIds} focusId="nueva-llave"/> : <>
                    {/* Control de Llaves */}
                    <div className="rounded-xl border border-sauna-border bg-sauna-control/50 p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sauna-ink">
                                <Key className="w-3.5 h-3.5 text-amber-600" /> Llaves Entregadas
                            </span>
                            <span className="text-[11px] text-sauna-ink-secondary">Casilleros / lockers</span>
                        </div>

                        <div className="flex items-center gap-1">
                            <motion.button
                                type="button"
                                whileTap={{ scale: 0.85 }}
                                aria-label="Menos llaves"
                                onClick={() => setLlaves(v => Math.max(0, v - 1))}
                                className="size-8 rounded-lg bg-sauna-surface border border-sauna-border hover:bg-sauna-control text-sauna-ink flex items-center justify-center shadow-2xs"
                            >
                                <Minus className="w-3.5 h-3.5" />
                            </motion.button>
                            <input
                                aria-label="Cantidad de candados"
                                ref={llavesRef}
                                inputMode="numeric"
                                value={llaves}
                                onChange={e => setLlaves(Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
                                onFocus={e => e.target.select()}
                                className="w-12 h-8 text-center text-sm font-black tabular-nums bg-sauna-surface border border-sauna-border rounded-lg outline-none focus:border-sauna-green"
                            />
                            <motion.button
                                type="button"
                                whileTap={{ scale: 0.85 }}
                                aria-label="Más llaves"
                                onClick={() => setLlaves(v => v + 1)}
                                className="size-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-2xs"
                            >
                                <Plus className="w-3.5 h-3.5" />
                            </motion.button>
                        </div>
                    </div>
                    </>}
                </Panel>
            </div>

            {/* 5 · Adelanto opcional */}
            <AnimatePresence>
                {adelantoAbierto && (
                    <motion.div
                        initial={{ opacity: 0, height: 0, y: -10 }}
                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                        exit={{ opacity: 0, height: 0, y: -10 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                    >
                        <Panel className="p-4 sm:p-5 space-y-4 border-amber-500/30 bg-gradient-to-b from-amber-50/30 to-sauna-surface dark:from-amber-950/20 shadow-md">
                            <Encabezado
                                paso={5}
                                acento
                                titulo="Adelanto de Pago en Puerta"
                                badgeAtajo="F8"
                                icono={<Wallet className="w-4 h-4 text-amber-600" />}
                                pista={
                                    <button
                                        type="button"
                                        onClick={() => setAdelantoAbierto(false)}
                                        className="text-xs font-semibold text-sauna-ink-secondary hover:text-sauna-danger flex items-center gap-1"
                                    >
                                        <X className="w-3.5 h-3.5" /> Cerrar (Esc)
                                    </button>
                                }
                            />

                            {/* Selección de Método de Pago */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {METODOS.map(m => {
                                    const MetodoIcon = m.icon;
                                    const seleccionado = metodo === m.campo;
                                    const esYape = m.campo === 'monto_yape';

                                    return (
                                        <motion.button
                                            key={m.campo}
                                            type="button"
                                            whileTap={{ scale: 0.98 }}
                                            onClick={() => setMetodo(m.campo)}
                                            className={`relative flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all shadow-xs ${
                                                seleccionado
                                                    ? esYape
                                                        ? 'bg-purple-600 text-white border-purple-700 shadow-purple-600/25 ring-2 ring-purple-400/40'
                                                        : 'bg-emerald-700 text-white border-emerald-800 shadow-emerald-700/25 ring-2 ring-emerald-400/40'
                                                    : 'bg-sauna-surface text-sauna-ink border-sauna-border hover:border-sauna-border-strong hover:bg-sauna-control'
                                            }`}
                                        >
                                            <span
                                                className={`flex size-10 items-center justify-center rounded-lg ${
                                                    seleccionado
                                                        ? 'bg-white/20 text-white'
                                                        : esYape
                                                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                                                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                                }`}
                                            >
                                                <MetodoIcon className="w-5 h-5" />
                                            </span>
                                            <div>
                                                <p className="text-sm font-black">{m.label}</p>
                                                <p className={`text-xs ${seleccionado ? 'text-white/80' : 'text-sauna-ink-secondary'}`}>
                                                    {m.colorDesc}
                                                </p>
                                            </div>
                                            {seleccionado && (
                                                <CheckCircle2 className="w-5 h-5 text-white ml-auto" />
                                            )}
                                        </motion.button>
                                    );
                                })}
                            </div>

                            {/* Monto de Adelanto */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => setMontoAdelanto(totalCuenta.toFixed(2))}
                                    className="h-10 px-4 rounded-control border border-sauna-border bg-sauna-surface hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-xs font-bold text-sauna-ink tabular-nums shadow-2xs"
                                >
                                    Total: S/ {totalCuenta.toFixed(2)}
                                </motion.button>
                                <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => setMontoAdelanto(totalPersonas.toFixed(2))}
                                    className="h-10 px-4 rounded-control border border-sauna-border bg-sauna-surface hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-xs font-bold text-sauna-ink tabular-nums shadow-2xs"
                                >
                                    Solo Entradas: S/ {totalPersonas.toFixed(2)}
                                </motion.button>
                                <div className="relative">
                                    <input
                                        inputMode="decimal"
                                        placeholder="Otro monto"
                                        value={montoAdelanto}
                                        onChange={e => setMontoAdelanto(e.target.value.replace(/[^0-9.]/g, ''))}
                                        onFocus={e => e.target.select()}
                                        className="w-36 h-10 px-3 pl-8 text-center text-sm font-bold tabular-nums bg-sauna-surface border border-sauna-border rounded-control outline-none focus:border-sauna-green focus:ring-2 focus:ring-sauna-green/20"
                                    />
                                    <span className="absolute left-3 top-2.5 text-xs font-bold text-sauna-ink-muted">
                                        S/
                                    </span>
                                </div>
                            </div>

                            {/* Resumen de cobro en adelanto */}
                            <div className="flex flex-wrap gap-6 p-3 rounded-xl bg-sauna-surface border border-sauna-border">
                                <div>
                                    <p className="text-[11px] font-black uppercase tracking-wider text-sauna-ink-secondary">
                                        Adelanta en Puerta
                                    </p>
                                    <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        S/ {adelanto.toFixed(2)}
                                    </p>
                                </div>
                                <div className="h-8 w-px bg-sauna-border my-auto" />
                                <div>
                                    <p className="text-[11px] font-black uppercase tracking-wider text-sauna-ink-secondary">
                                        Resta por Cobrar al Salir
                                    </p>
                                    <p className="text-lg font-black text-sauna-ink tabular-nums">
                                        S/ {saldo.toFixed(2)}
                                    </p>
                                </div>
                            </div>

                            <p className="text-xs text-sauna-ink-secondary">
                                {reservaId ? 'El pago se registrará en la caja activa, junto con el adelanto de la reserva.' : 'El pago se registrará en la caja activa. El ticket se generará al cerrar la cuenta.'}
                            </p>
                        </Panel>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Barra Flotante de Acción (Glassmorphism & Botón Principal) */}
            <div className="sticky bottom-20 lg:bottom-4 z-30 pt-2">
                <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-sauna-surface/95 backdrop-blur-md p-3.5 px-5 shadow-2xl border border-sauna-border ring-1 ring-black/5">
                    <div className="mr-auto">
                        <p className="text-[11px] font-black uppercase tracking-wider text-sauna-ink-secondary">
                            {pagaAhora ? 'Adelanta ahora' : 'Total a registrar'}
                        </p>
                        <p className="text-xl font-black text-sauna-ink tabular-nums leading-tight flex items-baseline gap-2">
                            <span>S/ {(pagaAhora ? adelanto : totalCuenta).toFixed(2)}</span>
                            {pagaAhora && (
                                <span className="text-xs font-semibold text-sauna-ink-secondary">
                                    (deberá S/ {saldo.toFixed(2)})
                                </span>
                            )}
                        </p>
                    </div>

                    <Button
                        variant={adelantoAbierto ? 'danger' : 'secondary'}
                        size="sm"
                        onClick={() => setAdelantoAbierto(v => {
                            if (!v && !montoAdelanto) setMontoAdelanto(totalCuenta.toFixed(2));
                            return !v;
                        })}
                        icon={<Wallet className="w-4 h-4" />}
                    >
                        {adelantoAbierto ? 'Cancelar adelanto' : 'F8 · Adelanto'}
                    </Button>

                    <motion.button
                        type="button"
                        whileHover={{ scale: enviando ? 1 : 1.02 }}
                        whileTap={{ scale: enviando ? 1 : 0.97 }}
                        onClick={registrar}
                        disabled={enviando || (totalPax === 0 && consumos.length === 0)}
                        className={`relative inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white transition-all shadow-md ${
                            enviando || (totalPax === 0 && consumos.length === 0)
                                ? 'bg-sauna-control text-sauna-ink-muted cursor-not-allowed border border-sauna-border'
                                : 'bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 hover:from-emerald-500 hover:to-teal-600 shadow-emerald-700/30'
                        }`}
                    >
                        {enviando ? (
                            <>
                                <Spinner size="sm" /> Abriendo cuenta...
                            </>
                        ) : (
                            <>
                                <ArrowRight className="w-4 h-4" />
                                {pagaAhora
                                    ? `Enter · Abrir cuenta + Cobrar S/ ${adelanto.toFixed(2)}`
                                    : 'Enter · Abrir cuenta'}
                            </>
                        )}
                    </motion.button>
                </div>
            </div>
        </div>
    );
}
