import { useEffect, useMemo, useState } from 'react';
import {
    ArrowLeftRight,
    BarChart3,
    Check,
    CheckCircle2,
    History,
    Key,
    Layers,
    Loader2,
    Lock,
    Package,
    RotateCcw,
    Search,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Truck,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import api from '../../api/axios';
import { Boton, Campo, Insignia, Modal, Tabs, TONOS, cx } from '../../ui';
import type { PermissionCode } from '../../types/permisos';

interface Usuario {
    id: number;
    name: string;
    rol: string;
}

interface Definicion {
    nombre: string;
    modulo: string;
    tipo: 'base' | 'adicional' | 'reservado';
}

interface Evento {
    id: number;
    actor_user_id: number | null;
    event_type: string;
    before: string | null;
    after: string;
    reason: string;
    created_at: string;
}

interface Props {
    usuario: Usuario;
    modo: 'permisos' | 'reactivar';
    onCerrar: () => void;
    onExito: () => void;
}

const ICONO_MODULO: Record<string, typeof Wallet> = {
    'Caja': Wallet,
    'Movimientos y cobros': ArrowLeftRight,
    'Clientes y visitas': Users,
    'Consumos y alquileres': ShoppingBag,
    'Productos e inventario': Package,
    'Servicios': Sparkles,
    'Llaves': Key,
    'Reportes': BarChart3,
    'Compras y proveedores': Truck,
    'Usuarios y seguridad': ShieldCheck,
};

const MOTIVOS_RAPIDOS = [
    'Apoyo en turno',
    'Encargado de caja',
    'Cobertura temporal',
    'Ajuste de funciones',
];

const parsearEstado = (raw: string | null): { rol?: string; permisos: string[] } | null => {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as { rol?: string; permisos?: unknown };
        if (parsed && Array.isArray(parsed.permisos)) {
            return {
                rol: typeof parsed.rol === 'string' ? parsed.rol : undefined,
                permisos: parsed.permisos.map(String),
            };
        }
    } catch {
        // Si no es JSON estructurado, devolvemos null.
    }
    return null;
};

/** El catálogo decide qué es delegable; nunca se aceptan capacidades creadas en la UI. */
export function PermisosUsuarioModal({ usuario, modo, onCerrar, onExito }: Props) {
    const [catalogo, setCatalogo] = useState<Record<string, Definicion>>({});
    const [seleccionados, setSeleccionados] = useState<PermissionCode[]>([]);
    const [iniciales, setIniciales] = useState<PermissionCode[]>([]);
    const [moduloActivo, setModuloActivo] = useState<string>('todos');
    const [alcance, setAlcance] = useState<'otorgables' | 'todos'>('otorgables');
    const [busqueda, setBusqueda] = useState('');
    const [clave, setClave] = useState('');
    const [motivo, setMotivo] = useState('');
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [historial, setHistorial] = useState<Evento[] | null>(null);
    const [cargandoHistorial, setCargandoHistorial] = useState(false);
    const administrador = ['Administrador', 'Admin'].includes(usuario.rol);

    useEffect(() => {
        const control = new AbortController();
        Promise.all([
            api.get<{ catalogo: Record<string, Definicion> }>('/permisos/catalogo', { signal: control.signal }),
            api.get<{ permisos: PermissionCode[] }>(`/users/${usuario.id}/permisos`, { signal: control.signal }),
        ])
            .then(([definiciones, actuales]) => {
                if (control.signal.aborted) return;
                setCatalogo(definiciones.data.catalogo);
                setIniciales(actuales.data.permisos);
                // Reactivar exige revisión nueva: no se restauran concesiones antiguas.
                setSeleccionados(modo === 'reactivar' ? [] : actuales.data.permisos);
            })
            .catch(() => {
                if (!control.signal.aborted) {
                    setError('No se pudo consultar el catálogo. Cierra y vuelve a intentar.');
                }
            })
            .finally(() => {
                if (!control.signal.aborted) setCargando(false);
            });
        return () => control.abort();
    }, [usuario.id, modo]);

    const entradas = useMemo(
        () => Object.entries(catalogo) as Array<[PermissionCode, Definicion]>,
        [catalogo],
    );

    const grupos = useMemo(
        () => [...new Set(entradas.map(([, p]) => p.modulo))],
        [entradas],
    );

    const totalOtorgables = useMemo(
        () => entradas.filter(([, p]) => p.tipo === 'adicional').length,
        [entradas],
    );

    const alternar = (codigo: PermissionCode) =>
        setSeleccionados((actuales) =>
            actuales.includes(codigo) ? actuales.filter((c) => c !== codigo) : [...actuales, codigo],
        );

    const alternarModulo = (modulo: string, activar: boolean) => {
        const codigosModulo = entradas
            .filter(([, p]) => p.modulo === modulo && p.tipo === 'adicional')
            .map(([codigo]) => codigo);
        if (!codigosModulo.length) return;
        setSeleccionados((actuales) => {
            const set = new Set(actuales);
            codigosModulo.forEach((c) => {
                if (activar) set.add(c);
                else set.delete(c);
            });
            return [...set];
        });
    };

    const guardar = async () => {
        setGuardando(true);
        setError('');
        try {
            const datos = {
                permisos: administrador ? [] : seleccionados,
                motivo: motivo.trim(),
                confirmacion_password: clave,
            };
            if (modo === 'reactivar') await api.post(`/users/${usuario.id}/restaurar`, datos);
            else await api.put(`/users/${usuario.id}/permisos`, datos);
            setClave('');
            onExito();
        } catch (fallo: unknown) {
            const respuesta = fallo as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
            setError(
                Object.values(respuesta.response?.data?.errors ?? {})[0]?.[0] ??
                    respuesta.response?.data?.message ??
                    'No se confirmó el cambio. Revisa el estado antes de intentar otra vez.',
            );
        } finally {
            setGuardando(false);
            setClave('');
        }
    };

    const consultarHistorial = async () => {
        setError('');
        setCargandoHistorial(true);
        try {
            const res = await api.get<{ eventos: Evento[] }>(`/users/${usuario.id}/permisos/historial`);
            setHistorial(res.data.eventos);
        } catch {
            setError('No se pudo consultar el historial.');
        } finally {
            setCargandoHistorial(false);
        }
    };

    const agregados = seleccionados.filter((c) => !iniciales.includes(c));
    const quitados = iniciales.filter((c) => !seleccionados.includes(c));
    const sinCambios = agregados.length === 0 && quitados.length === 0;

    const termino = busqueda.trim().toLowerCase();
    const modulosVisibles = moduloActivo === 'todos' ? grupos : grupos.filter((g) => g === moduloActivo);

    const seccionesFiltradas = modulosVisibles
        .map((modulo) => {
            const delModulo = entradas.filter(([, d]) => d.modulo === modulo);
            const porAlcance = alcance === 'otorgables' ? delModulo.filter(([, d]) => d.tipo === 'adicional') : delModulo;
            const filtrados = termino
                ? porAlcance.filter(
                      ([codigo, d]) =>
                          d.nombre.toLowerCase().includes(termino) ||
                          d.modulo.toLowerCase().includes(termino) ||
                          codigo.toLowerCase().includes(termino),
                  )
                : porAlcance;
            return { modulo, delModulo, filtrados };
        })
        .filter((s) => s.filtrados.length > 0 || (moduloActivo !== 'todos' && !termino));

    const puedeGuardar =
        !cargando &&
        entradas.length > 0 &&
        clave.length > 0 &&
        motivo.trim().length >= 5 &&
        (modo === 'reactivar' || !sinCambios);

    return (
        <>
            <Modal
                prioritario
                titulo={modo === 'reactivar' ? 'Reactivar y revisar permisos' : 'Permisos del trabajador'}
                subtitulo={`${usuario.name} · ${usuario.rol}`}
                icono={<ShieldCheck size={20} />}
                tono={modo === 'reactivar' ? 'crear' : 'historial'}
                ancho="xl"
                bloqueado={guardando || !!historial}
                onCerrar={onCerrar}
                pie={
                    <div className="flex w-full flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {!administrador && modo === 'permisos' && !sinCambios && (
                                <>
                                    {agregados.length > 0 && (
                                        <Insignia tono="crear" tamano="sm">
                                            +{agregados.length} {agregados.length === 1 ? 'otorgado' : 'otorgados'}
                                        </Insignia>
                                    )}
                                    {quitados.length > 0 && (
                                        <Insignia tono="eliminar" tamano="sm">
                                            −{quitados.length} {quitados.length === 1 ? 'quitado' : 'quitados'}
                                        </Insignia>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setSeleccionados(iniciales)}
                                        className="inline-flex items-center gap-1 text-xs font-bold text-gray-500 hover:text-emerald-800 transition-colors"
                                    >
                                        <RotateCcw size={12} /> Deshacer
                                    </button>
                                </>
                            )}
                        </div>
                        <div className="flex items-center gap-3 ml-auto">
                            <Boton tono="neutro" variante="suave" disabled={guardando} onClick={onCerrar}>
                                Cancelar
                            </Boton>
                            {(!administrador || modo === 'reactivar') && (
                                <Boton
                                    tono={modo === 'reactivar' ? 'crear' : 'historial'}
                                    cargando={guardando}
                                    disabled={!puedeGuardar}
                                    onClick={guardar}
                                >
                                    {modo === 'reactivar' ? 'Reactivar usuario' : 'Guardar permisos'}
                                </Boton>
                            )}
                        </div>
                    </div>
                }
            >
                {cargando ? (
                    <div role="status" className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-gray-500">
                        <Loader2 size={28} className="animate-spin text-violet-600" />
                        <p className="font-semibold">Cargando catálogo de permisos…</p>
                    </div>
                ) : administrador && modo === 'permisos' ? (
                    <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-white p-5">
                            <div className="flex items-start gap-4">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                                    <ShieldCheck size={22} />
                                </div>
                                <div>
                                    <h3 className="text-base font-black text-emerald-950">Acceso total de Administrador</h3>
                                    <p className="mt-1 text-sm text-gray-600">
                                        Tiene habilitadas todas las capacidades del sistema, incluidos costos, ganancias y control de usuarios. No requiere permisos individuales.
                                    </p>
                                </div>
                            </div>
                            <Boton
                                tono="neutro"
                                variante="suave"
                                tamano="sm"
                                icono={<History size={16} />}
                                cargando={cargandoHistorial}
                                onClick={consultarHistorial}
                            >
                                Historial
                            </Boton>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {grupos.map((modulo) => {
                                const Icono = ICONO_MODULO[modulo] ?? Layers;
                                const cantidad = entradas.filter(([, d]) => d.modulo === modulo).length;
                                return (
                                    <div
                                        key={modulo}
                                        className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm"
                                    >
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                                            <Icono size={18} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-bold text-emerald-950">{modulo}</p>
                                            <p className="text-xs font-medium text-emerald-600">{cantidad} permisos activos</p>
                                        </div>
                                        <CheckCircle2 size={18} className="shrink-0 text-emerald-500" />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-5">
                        {modo === 'reactivar' && (
                            <div className={cx('rounded-2xl border p-4 text-sm font-medium', TONOS.editar.insignia)}>
                                La cuenta se reactivará sin permisos adicionales. Elige debajo los que necesita antes de confirmar.
                            </div>
                        )}

                        {/* Barra superior: resumen + filtro de vista + historial */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-violet-50/40 px-4 py-3">
                            <div className="flex flex-wrap items-center gap-3">
                                <Insignia tono="historial">
                                    {seleccionados.length} de {totalOtorgables} otorgables activos
                                </Insignia>
                                <span className="text-xs font-medium text-gray-500">
                                    Los permisos básicos de recepción ya están incluidos.
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Tabs
                                    pestanas={[
                                        { id: 'otorgables', etiqueta: 'Otorgables', conteo: totalOtorgables, tono: 'historial' },
                                        { id: 'todos', etiqueta: 'Ver todos', conteo: entradas.length, tono: 'crear' },
                                    ]}
                                    activa={alcance}
                                    onCambiar={setAlcance}
                                />
                                <Boton
                                    tono="neutro"
                                    variante="suave"
                                    tamano="sm"
                                    icono={<History size={15} />}
                                    cargando={cargandoHistorial}
                                    onClick={consultarHistorial}
                                >
                                    Historial
                                </Boton>
                            </div>
                        </div>

                        {/* Navegación sin acordeones: lista de módulos a la izquierda + tarjetas a la derecha */}
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_1fr]">
                            <aside aria-label="Módulos de permisos" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
                                <button
                                    type="button"
                                    onClick={() => setModuloActivo('todos')}
                                    className={cx(
                                        'flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-all',
                                        moduloActivo === 'todos'
                                            ? 'border-violet-300 bg-violet-50 text-violet-900 shadow-sm'
                                            : 'border-gray-200 bg-white text-gray-600 hover:border-violet-200 hover:bg-violet-50/40',
                                    )}
                                >
                                    <span className="flex items-center gap-2.5">
                                        <Layers size={16} className={moduloActivo === 'todos' ? 'text-violet-600' : 'text-gray-400'} />
                                        Todos
                                    </span>
                                    <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-black text-violet-700 border border-violet-100 tabular-nums">
                                        {seleccionados.length}/{totalOtorgables}
                                    </span>
                                </button>

                                {grupos.map((modulo) => {
                                    const Icono = ICONO_MODULO[modulo] ?? Layers;
                                    const adicionales = entradas.filter(([, d]) => d.modulo === modulo && d.tipo === 'adicional');
                                    const activosMod = adicionales.filter(([c]) => seleccionados.includes(c)).length;
                                    const activo = moduloActivo === modulo;
                                    const soloAdmin = adicionales.length === 0;
                                    return (
                                        <button
                                            key={modulo}
                                            type="button"
                                            onClick={() => setModuloActivo(modulo)}
                                            className={cx(
                                                'flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-all',
                                                activo
                                                    ? 'border-violet-300 bg-violet-50 text-violet-900 shadow-sm'
                                                    : 'border-gray-200 bg-white text-gray-600 hover:border-violet-200 hover:bg-violet-50/40',
                                            )}
                                        >
                                            <span className="flex min-w-0 items-center gap-2.5">
                                                <Icono size={16} className={cx('shrink-0', activo ? 'text-violet-600' : 'text-gray-400')} />
                                                <span className="truncate">{modulo}</span>
                                            </span>
                                            {soloAdmin ? (
                                                <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-500">
                                                    Admin
                                                </span>
                                            ) : (
                                                <span
                                                    className={cx(
                                                        'shrink-0 rounded-lg px-2 py-0.5 text-xs font-black tabular-nums',
                                                        activosMod > 0
                                                            ? 'bg-violet-600 text-white'
                                                            : 'bg-gray-100 text-gray-500',
                                                    )}
                                                >
                                                    {activosMod}/{adicionales.length}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </aside>

                            {/* Panel derecho: buscador + tarjetas de permisos visibles */}
                            <div className="min-w-0 space-y-4">
                                <div className="relative">
                                    <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="search"
                                        value={busqueda}
                                        onChange={(e) => setBusqueda(e.target.value)}
                                        placeholder="Buscar permiso por nombre (ej. anular, kardex, reporte)…"
                                        className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-11 pr-10 text-sm font-semibold text-emerald-950 outline-none transition-all placeholder:text-gray-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                                    />
                                    {busqueda && (
                                        <button
                                            type="button"
                                            aria-label="Limpiar búsqueda"
                                            onClick={() => setBusqueda('')}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                                        >
                                            <X size={15} />
                                        </button>
                                    )}
                                </div>

                                {seccionesFiltradas.length === 0 ? (
                                    <div className="rounded-2xl border border-gray-100 bg-gray-50/60 px-6 py-12 text-center">
                                        <Search size={24} className="mx-auto mb-2 text-gray-400" />
                                        <p className="text-sm font-black text-emerald-950">No hay permisos que coincidan</p>
                                        <p className="mt-1 text-xs font-medium text-gray-500">
                                            Prueba con otra palabra o cambia a «Ver todos».
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {seccionesFiltradas.map(({ modulo, delModulo, filtrados }) => {
                                            const Icono = ICONO_MODULO[modulo] ?? Layers;
                                            const adicionales = delModulo.filter(([, d]) => d.tipo === 'adicional');
                                            const todosActivos =
                                                adicionales.length > 0 &&
                                                adicionales.every(([c]) => seleccionados.includes(c));
                                            const algunoActivo = adicionales.some(([c]) => seleccionados.includes(c));

                                            return (
                                                <section key={modulo} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                                                                <Icono size={16} />
                                                            </div>
                                                            <h4 className="text-sm font-black text-emerald-950">{modulo}</h4>
                                                        </div>

                                                        {adicionales.length > 0 && (
                                                            <div className="flex items-center gap-2">
                                                                {!todosActivos && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={guardando}
                                                                        onClick={() => alternarModulo(modulo, true)}
                                                                        className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700 hover:bg-violet-100 transition-colors"
                                                                    >
                                                                        Activar todos
                                                                    </button>
                                                                )}
                                                                {algunoActivo && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={guardando}
                                                                        onClick={() => alternarModulo(modulo, false)}
                                                                        className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-bold text-gray-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                                                                    >
                                                                        Quitar todos
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {filtrados.length === 0 ? (
                                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3 text-xs font-medium text-gray-500">
                                                            <span>Este módulo no tiene permisos delegables para recepción (solo administrador).</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setAlcance('todos')}
                                                                className="font-bold text-violet-700 hover:underline"
                                                            >
                                                                Ver permisos reservados
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                            {filtrados.map(([codigo, def]) => {
                                                                if (def.tipo === 'adicional') {
                                                                    const activo = seleccionados.includes(codigo);
                                                                    const eraInicial = iniciales.includes(codigo);
                                                                    const modificado = modo === 'permisos' && activo !== eraInicial;
                                                                    return (
                                                                        <button
                                                                            key={codigo}
                                                                            type="button"
                                                                            role="switch"
                                                                            aria-checked={activo}
                                                                            disabled={guardando}
                                                                            onClick={() => alternar(codigo)}
                                                                            className={cx(
                                                                                'group flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 active:scale-[0.98]',
                                                                                activo
                                                                                    ? 'border-violet-300 bg-violet-50/70 shadow-sm'
                                                                                    : 'border-gray-200 bg-white hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-sm',
                                                                            )}
                                                                        >
                                                                            <span className="min-w-0 flex-1">
                                                                                <span className="block text-sm font-bold text-emerald-950">
                                                                                    {def.nombre}
                                                                                </span>
                                                                                <span className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold">
                                                                                    {modificado ? (
                                                                                        <span className={activo ? 'text-emerald-700' : 'text-rose-600'}>
                                                                                            {activo ? '+ Se otorgará' : '− Se quitará'}
                                                                                        </span>
                                                                                    ) : (
                                                                                        <span className={activo ? 'text-violet-700' : 'text-gray-400'}>
                                                                                            {activo ? 'Activo' : 'Desactivado'}
                                                                                        </span>
                                                                                    )}
                                                                                </span>
                                                                            </span>

                                                                            {/* Interruptor visual */}
                                                                            <span
                                                                                aria-hidden="true"
                                                                                className={cx(
                                                                                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200',
                                                                                    activo ? 'bg-violet-600' : 'bg-gray-200 group-hover:bg-gray-300',
                                                                                )}
                                                                            >
                                                                                <span
                                                                                    className={cx(
                                                                                        'inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200',
                                                                                        activo ? 'translate-x-[22px]' : 'translate-x-0.5',
                                                                                    )}
                                                                                >
                                                                                    {activo && <Check size={12} className="text-violet-600" />}
                                                                                </span>
                                                                            </span>
                                                                        </button>
                                                                    );
                                                                }

                                                                if (def.tipo === 'base') {
                                                                    return (
                                                                        <div
                                                                            key={codigo}
                                                                            className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5"
                                                                        >
                                                                            <span className="min-w-0">
                                                                                <span className="block text-sm font-bold text-emerald-950">{def.nombre}</span>
                                                                                <span className="block text-xs font-semibold text-emerald-700">Incluido en recepción</span>
                                                                            </span>
                                                                            <CheckCircle2 size={18} className="shrink-0 text-emerald-500" />
                                                                        </div>
                                                                    );
                                                                }

                                                                return (
                                                                    <div
                                                                        key={codigo}
                                                                        className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5 opacity-80"
                                                                    >
                                                                        <span className="min-w-0">
                                                                            <span className="block text-sm font-bold text-gray-700">{def.nombre}</span>
                                                                            <span className="block text-xs font-semibold text-gray-500">Solo administrador</span>
                                                                        </span>
                                                                        <Lock size={16} className="shrink-0 text-gray-400" />
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </section>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Confirmación del cambio */}
                        <div className="space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-black uppercase tracking-wider text-gray-500">Atajos de motivo:</span>
                                {MOTIVOS_RAPIDOS.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        onClick={() => setMotivo(m)}
                                        className={cx(
                                            'rounded-lg border px-2.5 py-1 text-xs font-bold transition-all active:scale-95',
                                            motivo === m
                                                ? 'border-violet-300 bg-violet-100 text-violet-800'
                                                : 'border-gray-200 bg-white text-gray-600 hover:border-violet-200 hover:bg-violet-50',
                                        )}
                                    >
                                        {m}
                                    </button>
                                ))}
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Campo
                                    etiqueta="Motivo del cambio"
                                    value={motivo}
                                    onChange={(e) => setMotivo(e.target.value)}
                                    minLength={5}
                                    maxLength={500}
                                    placeholder="Ej. Apoyo en caja o ajuste de turno"
                                    ayuda="Mínimo 5 caracteres."
                                />
                                <Campo
                                    etiqueta="Tu contraseña actual"
                                    type="password"
                                    autoComplete="current-password"
                                    value={clave}
                                    onChange={(e) => setClave(e.target.value)}
                                    ayuda="Confirma como administrador. El trabajador tendrá que volver a ingresar."
                                />
                            </div>
                        </div>
                    </div>
                )}

                {error && (
                    <p role="alert" className={cx('mt-4 rounded-xl border p-3 text-sm font-medium', TONOS.eliminar.insignia)}>
                        {error}
                    </p>
                )}
            </Modal>

            {historial && (
                <Modal
                    prioritario
                    titulo="Historial de permisos y acceso"
                    subtitulo={usuario.name}
                    icono={<History size={20} />}
                    tono="historial"
                    nivel="modalAlto"
                    ancho="lg"
                    onCerrar={() => setHistorial(null)}
                    pie={
                        <Boton tono="neutro" variante="suave" onClick={() => setHistorial(null)}>
                            Cerrar
                        </Boton>
                    }
                >
                    {historial.length ? (
                        <ol className="space-y-3">
                            {historial.map((evento) => {
                                const antes = parsearEstado(evento.before);
                                const despues = parsearEstado(evento.after);
                                const anadidos =
                                    antes && despues
                                        ? despues.permisos.filter((p) => !antes.permisos.includes(p))
                                        : [];
                                const removidos =
                                    antes && despues
                                        ? antes.permisos.filter((p) => !despues.permisos.includes(p))
                                        : [];

                                return (
                                    <li
                                        key={evento.id}
                                        className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm space-y-2"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <Insignia tono="historial" tamano="sm">
                                                {evento.event_type.replaceAll('_', ' ')}
                                            </Insignia>
                                            <span className="text-xs font-semibold text-gray-500 tabular-nums">
                                                {new Date(evento.created_at).toLocaleString('es-PE')}
                                                {' · '}
                                                {evento.actor_user_id === null
                                                    ? 'Sistema'
                                                    : `Admin #${evento.actor_user_id}`}
                                            </span>
                                        </div>

                                        <p className="text-sm font-semibold text-emerald-950">«{evento.reason}»</p>

                                        {(anadidos.length > 0 || removidos.length > 0) && (
                                            <div className="flex flex-wrap gap-1.5 pt-1">
                                                {anadidos.map((c) => (
                                                    <Insignia key={`+${c}`} tono="crear" tamano="sm">
                                                        + {catalogo[c]?.nombre ?? c}
                                                    </Insignia>
                                                ))}
                                                {removidos.map((c) => (
                                                    <Insignia key={`-${c}`} tono="eliminar" tamano="sm">
                                                        − {catalogo[c]?.nombre ?? c}
                                                    </Insignia>
                                                ))}
                                            </div>
                                        )}

                                        {antes?.rol && despues?.rol && antes.rol !== despues.rol && (
                                            <p className="text-xs font-bold text-violet-700">
                                                Cambio de rol: {antes.rol} → {despues.rol}
                                            </p>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                    ) : (
                        <div className="py-10 text-center text-sm font-medium text-gray-500">
                            No hay cambios registrados para este trabajador.
                        </div>
                    )}
                </Modal>
            )}
        </>
    );
}
