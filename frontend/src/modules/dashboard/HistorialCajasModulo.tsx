import React, { useState, useEffect, lazy, Suspense } from 'react';
import api from '../../api/axios';
import { CalendarRange, X, Search, Loader2, Calendar, User, AlertTriangle, Eye, ClipboardList, Receipt, TrendingDown, Wallet, Clock, ArrowRight, SearchX } from 'lucide-react';
import { Boton, Insignia, Tabs, cx } from '../../ui';
// El acta trae jspdf; se carga solo al abrirla, no al entrar a Caja.
const ActaCierreModal = lazy(() => import('./ActaCierreModal'));

interface CajaHistorial {
    id: number;
    monto_inicial: string;
    ventas: string;
    gastos: string;
    saldo_final: string;
    estado: string;
    apertura: string;
    cierre: string;
    fecha: string;
    usuario: string;
    ingreso_efectivo: string;
    ingreso_yape: string;
    num_tickets: number;
}

const HistorialCajasModulo = () => {
    const [cajas, setCajas] = useState<CajaHistorial[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCajaId, setSelectedCajaId] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    const fetchHistorial = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.get('/caja/historial');
            setCajas(res.data);
        } catch (err: any) {
            // Sin esto el fallo se veia como "No se encontraron registros", indistinguible de
            // que no hubiera cajas. En un listado de dinero eso es peor que un error visible.
            console.error('Error al cargar historial de cajas:', err);
            setError(err.response?.data?.message || 'Error al conectar con el servidor.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchHistorial();
    }, []);

    const [filtro, setFiltro] = useState<'todas' | 'abierta' | 'cerrada'>('todas');
    const [desde, setDesde] = useState('');
    const [hasta, setHasta] = useState('');
    const [dia, setDia] = useState('');
    const [mes, setMes] = useState('');
    const [rapido, setRapido] = useState('todo');
    const num = (v: unknown) => parseFloat(String(v ?? '0')) || 0;
    const dinero = (v: number) => `S/ ${v.toFixed(2)}`;

    // Fechas como texto AAAA-MM-DD en hora local para evitar desfases de zona horaria.
    const claveFecha = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const claveDe = (iso: string) => {
        if (!iso) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
        const d = new Date(iso);
        return Number.isNaN(d.getTime()) ? '' : claveFecha(d);
    };
    const formatearFecha = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');

    const aplicarRapido = (id: string) => {
        const hoy = new Date();
        const desplazar = (dias: number) => {
            const x = new Date(hoy);
            x.setDate(x.getDate() + dias);
            return x;
        };
        setMes('');
        setDia('');
        setRapido(id);
        if (id === 'todo') {
            setDesde('');
            setHasta('');
        } else if (id === 'hoy') {
            const k = claveFecha(hoy);
            setDesde(k);
            setHasta(k);
        } else if (id === 'ayer') {
            const k = claveFecha(desplazar(-1));
            setDesde(k);
            setHasta(k);
        } else if (id === '7d') {
            setDesde(claveFecha(desplazar(-6)));
            setHasta(claveFecha(hoy));
        } else if (id === 'mes') {
            setDesde(claveFecha(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
            setHasta(claveFecha(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)));
        } else if (id === 'mesPasado') {
            setDesde(claveFecha(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)));
            setHasta(claveFecha(new Date(hoy.getFullYear(), hoy.getMonth(), 0)));
        }
    };

    const elegirDia = (valor: string) => {
        setDia(valor);
        setMes('');
        setRapido('');
        setDesde(valor);
        setHasta(valor);
    };

    const elegirMes = (valor: string) => {
        setMes(valor);
        setDia('');
        setRapido('');
        if (!valor) {
            setDesde('');
            setHasta('');
            return;
        }
        const [a, m] = valor.split('-').map(Number);
        setDesde(claveFecha(new Date(a, m - 1, 1)));
        setHasta(claveFecha(new Date(a, m, 0)));
    };

    const cambiarRango = (que: 'desde' | 'hasta', valor: string) => {
        setMes('');
        setDia('');
        setRapido('');
        if (que === 'desde') {
            setDesde(valor);
            if (hasta && valor && valor > hasta) setHasta(valor);
        } else {
            setHasta(valor);
            if (desde && valor && valor < desde) setDesde(valor);
        }
    };

    const hayFiltroFecha = !!(desde || hasta);
    const limpiarFechas = () => {
        setDesde('');
        setHasta('');
        setDia('');
        setMes('');
        setRapido('todo');
    };
    const etiquetaRango = hayFiltroFecha
        ? desde && hasta
            ? desde === hasta
                ? `el ${formatearFecha(desde)}`
                : `del ${formatearFecha(desde)} al ${formatearFecha(hasta)}`
            : desde
                ? `desde el ${formatearFecha(desde)}`
                : `hasta el ${formatearFecha(hasta)}`
        : '';

    const filteredCajas = cajas.filter(c => {
        if (filtro !== 'todas' && c.estado !== filtro) return false;
        const k = claveDe(c.apertura || c.fecha);
        if (desde && (!k || k < desde)) return false;
        if (hasta && (!k || k > hasta)) return false;
        const term = searchTerm.toLowerCase();
        return (c.apertura || c.fecha || '').toLowerCase().includes(term) ||
            (c.cierre || '').toLowerCase().includes(term) ||
            (c.usuario || '').toLowerCase().includes(term) ||
            String(c.id).includes(term);
    });

    // Totales de lo que se está viendo: así el filtro también responde "¿cuánto fue?".
    const totalVentas = filteredCajas.reduce((s, c) => s + num(c.ventas), 0);
    const totalGastos = filteredCajas.reduce((s, c) => s + num(c.gastos), 0);
    const totalTickets = filteredCajas.reduce((s, c) => s + (c.num_tickets || 0), 0);

    const hora = (iso: string) => iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';
    const fechaCorta = (iso: string) => iso ? new Date(iso).toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }) : '--';
    const duracion = (a: string, b: string) => {
        if (!a || !b) return null;
        const min = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
        return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
    };

    const resumen = [
        { etiqueta: 'Sesiones', valor: String(filteredCajas.length), icono: <ClipboardList size={20} />, fondo: 'from-sky-50', borde: 'hover:border-sky-300', chip: 'bg-sky-100 text-sky-700', texto: 'text-sky-800', sombra: 'hover:shadow-sky-900/10' },
        { etiqueta: 'Total vendido', valor: dinero(totalVentas), icono: <Wallet size={20} />, fondo: 'from-emerald-50', borde: 'hover:border-emerald-300', chip: 'bg-emerald-100 text-emerald-700', texto: 'text-emerald-800', sombra: 'hover:shadow-emerald-900/10' },
        { etiqueta: 'Total gastos', valor: dinero(totalGastos), icono: <TrendingDown size={20} />, fondo: 'from-rose-50', borde: 'hover:border-rose-300', chip: 'bg-rose-100 text-rose-700', texto: 'text-rose-800', sombra: 'hover:shadow-rose-900/10' },
        { etiqueta: 'Tickets', valor: String(totalTickets), icono: <Receipt size={20} />, fondo: 'from-violet-50', borde: 'hover:border-violet-300', chip: 'bg-violet-100 text-violet-700', texto: 'text-violet-800', sombra: 'hover:shadow-violet-900/10' },
    ];

    return (
        <div className="space-y-6 animate-fade-in relative pb-12 w-full text-emerald-950">
            {/* Título y búsqueda */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <h3 className="text-3xl font-black text-emerald-950 tracking-tight">Historial de caja</h3>
                    <p className="text-sm font-medium text-gray-500 mt-1">Revisa cada turno, cuánto se vendió y descarga su reporte.</p>
                </div>
                <div className="relative group w-full lg:w-80">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors" size={18} />
                    <input
                        type="text"
                        placeholder="Buscar por fecha, cajero o N.º…"
                        className="w-full bg-white border border-gray-200 rounded-2xl pl-12 pr-4 h-12 text-sm text-emerald-950 placeholder:text-gray-400 focus:outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100 transition-all font-semibold"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-24 bg-white rounded-3xl border border-emerald-100">
                    <Loader2 className="w-10 h-10 animate-spin mb-4 text-emerald-500" />
                    <p className="text-sm font-semibold text-gray-500 animate-pulse">Cargando historial…</p>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-rose-200">
                    <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-500 mb-4">
                        <AlertTriangle size={26} />
                    </div>
                    <p className="font-black text-base text-rose-700 mb-1">No se pudo cargar el historial</p>
                    <p className="text-sm text-gray-500 font-medium mb-5 text-center max-w-sm">{error}</p>
                    <Boton tono="crear" onClick={fetchHistorial}>Reintentar</Boton>
                </div>
            ) : (
                <>
                    {/* Filtro de fechas: atajos, mes completo o rango exacto */}
                    <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm p-5 space-y-4">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <h4 className="text-sm font-black text-emerald-950 flex items-center gap-2">
                                <CalendarRange size={18} className="text-emerald-600" /> Filtrar por fecha
                            </h4>
                            {hayFiltroFecha && (
                                <button onClick={limpiarFechas} className="flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-800 transition-colors animate-fade-in">
                                    <X size={14} /> Quitar filtro
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {[
                                { id: 'todo', et: 'Todo' },
                                { id: 'hoy', et: 'Hoy' },
                                { id: 'ayer', et: 'Ayer' },
                                { id: '7d', et: 'Últimos 7 días' },
                                { id: 'mes', et: 'Este mes' },
                                { id: 'mesPasado', et: 'Mes pasado' },
                            ].map((r) => (
                                <button
                                    key={r.id}
                                    onClick={() => aplicarRapido(r.id)}
                                    aria-pressed={rapido === r.id}
                                    className={cx(
                                        'h-9 px-4 rounded-xl border text-sm font-bold transition-all active:scale-95',
                                        rapido === r.id
                                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                            : 'bg-white border-gray-200 text-gray-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700',
                                    )}
                                >
                                    {r.et}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {[
                                { id: 'f-dia', et: 'Por día', val: dia, on: elegirDia, tipo: 'date', max: claveFecha(new Date()) },
                                { id: 'f-mes', et: 'Por mes', val: mes, on: elegirMes, tipo: 'month', max: claveFecha(new Date()).slice(0, 7) },
                                { id: 'f-desde', et: 'Desde fecha', val: desde, on: (v: string) => cambiarRango('desde', v), tipo: 'date', max: claveFecha(new Date()) },
                                { id: 'f-hasta', et: 'Hasta fecha', val: hasta, on: (v: string) => cambiarRango('hasta', v), tipo: 'date', max: claveFecha(new Date()) },
                            ].map((c) => (
                                <div key={c.id} className="space-y-1.5">
                                    <label htmlFor={c.id} className="etiqueta block">{c.et}</label>
                                    <input
                                        id={c.id}
                                        type={c.tipo}
                                        value={c.val}
                                        max={c.max}
                                        onChange={(e) => c.on(e.target.value)}
                                        className="w-full h-11 px-4 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-emerald-950 outline-none transition-all focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
                                    />
                                </div>
                            ))}
                        </div>

                        {hayFiltroFecha && (
                            <p className="text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5 animate-fade-in">
                                Mostrando turnos {etiquetaRango}: <b>{filteredCajas.length}</b> {filteredCajas.length === 1 ? 'resultado' : 'resultados'}.
                            </p>
                        )}
                    </div>
                    {/* Resumen de lo que se ve */}
                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
                        {resumen.map((r, i) => (
                            <div
                                key={r.etiqueta}
                                style={{ animationDelay: `${i * 70}ms`, animationFillMode: 'backwards' }}
                                className={cx(
                                    'group animate-slide-up rounded-2xl p-5 border border-gray-100 bg-gradient-to-br to-white shadow-sm cursor-default',
                                    'transition-all duration-300 hover:-translate-y-1 hover:shadow-xl',
                                    r.fondo, r.borde, r.sombra,
                                )}
                            >
                                <div className="flex items-center gap-3 mb-3">
                                    <div className={cx('w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6', r.chip)}>
                                        {r.icono}
                                    </div>
                                    <p className="text-sm font-bold text-gray-600">{r.etiqueta}</p>
                                </div>
                                <p className={cx('text-2xl font-black tracking-tight tabular-nums', r.texto)}>{r.valor}</p>
                            </div>
                        ))}
                    </div>

                    {/* Filtro por estado */}
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                        <Tabs
                            pestanas={[
                                { id: 'todas', etiqueta: 'Todas', conteo: cajas.length },
                                { id: 'cerrada', etiqueta: 'Cerradas', tono: 'neutro' },
                                { id: 'abierta', etiqueta: 'Abierta', tono: 'crear' },
                            ]}
                            activa={filtro}
                            onCambiar={setFiltro}
                        />
                        <p className="text-sm font-medium text-gray-500">
                            Mostrando <b className="text-emerald-900">{filteredCajas.length}</b> de {cajas.length}
                        </p>
                    </div>

                    {/* Lista */}
                    <div className="bg-white rounded-3xl border border-emerald-100 overflow-hidden shadow-sm">
                        <div className="overflow-x-auto custom-scrollbar">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-emerald-100 text-gray-500 text-xs font-bold uppercase tracking-wider whitespace-nowrap bg-emerald-50/50">
                                        <th className="px-6 py-4">Turno</th>
                                        <th className="px-6 py-4">Horario</th>
                                        <th className="px-6 py-4">Estado</th>
                                        <th className="px-6 py-4 min-w-[220px]">Ventas</th>
                                        <th className="px-6 py-4 text-right">Gastos</th>
                                        <th className="px-6 py-4 text-right">Saldo final</th>
                                        <th className="px-6 py-4 text-center">Reporte</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {filteredCajas.map((caja, i) => {
                                        const ef = num(caja.ingreso_efectivo);
                                        const yp = num(caja.ingreso_yape);
                                        const base = ef + yp;
                                        const pctEf = base > 0 ? (ef / base) * 100 : 0;
                                        const abierta = caja.estado === 'abierta';
                                        const dur = duracion(caja.apertura, caja.cierre);
                                        return (
                                            <tr
                                                key={caja.id}
                                                style={{ animationDelay: `${Math.min(i, 10) * 40}ms`, animationFillMode: 'backwards' }}
                                                className="group animate-slide-up hover:bg-emerald-50/50 transition-colors"
                                            >
                                                {/* TURNO */}
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-3">
                                                        <div className={cx(
                                                            'w-11 h-11 rounded-xl flex items-center justify-center border transition-transform duration-300 group-hover:scale-110',
                                                            abierta ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-500 border-gray-200',
                                                        )}>
                                                            <Calendar size={18} />
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-black text-emerald-950 capitalize">{fechaCorta(caja.apertura || caja.fecha)}</p>
                                                            <p className="text-xs font-semibold text-gray-500 mt-0.5 flex items-center gap-1.5">
                                                                <span className="text-emerald-600 font-black">#{String(caja.id).padStart(5, '0')}</span>
                                                                <span aria-hidden>·</span>
                                                                <User size={12} /> {caja.usuario ? caja.usuario.split(' ')[0] : 'Admin'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* HORARIO */}
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <p className="text-sm font-bold text-emerald-950 flex items-center gap-2 tabular-nums">
                                                        {hora(caja.apertura)}
                                                        <ArrowRight size={14} className="text-gray-300 group-hover:translate-x-1 transition-transform" />
                                                        {abierta ? <span className="text-emerald-600">en curso</span> : hora(caja.cierre)}
                                                    </p>
                                                    {dur && (
                                                        <p className="text-xs font-semibold text-gray-500 mt-0.5 flex items-center gap-1">
                                                            <Clock size={12} /> {dur}
                                                        </p>
                                                    )}
                                                </td>

                                                {/* ESTADO */}
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    {abierta
                                                        ? <Insignia tono="crear" punto>Abierta</Insignia>
                                                        : <Insignia tono="neutro">Cerrada</Insignia>}
                                                    <p className="text-xs font-semibold text-gray-500 mt-1.5 flex items-center gap-1">
                                                        <Receipt size={12} /> {caja.num_tickets || 0} ticket{(caja.num_tickets || 0) !== 1 ? 's' : ''}
                                                    </p>
                                                </td>

                                                {/* VENTAS: total + reparto efectivo/Yape en una barra */}
                                                <td className="px-6 py-4">
                                                    <p className="text-base font-black text-emerald-700 tabular-nums">{dinero(num(caja.ventas))}</p>
                                                    <div className="mt-2 h-1.5 w-full rounded-full bg-violet-100 overflow-hidden" title="Efectivo vs Yape">
                                                        <div
                                                            className="h-full bg-emerald-500 rounded-full transition-all duration-700 group-hover:bg-emerald-600"
                                                            style={{ width: `${pctEf}%` }}
                                                        />
                                                    </div>
                                                    <p className="text-xs font-semibold mt-1.5 flex items-center justify-between gap-3 tabular-nums">
                                                        <span className="text-emerald-700">● Efectivo {dinero(ef)}</span>
                                                        <span className="text-violet-600">● Yape {dinero(yp)}</span>
                                                    </p>
                                                </td>

                                                {/* GASTOS */}
                                                <td className="px-6 py-4 text-right whitespace-nowrap">
                                                    <span className={cx('text-sm font-black tabular-nums', num(caja.gastos) > 0 ? 'text-rose-600' : 'text-gray-400')}>
                                                        {num(caja.gastos) > 0 ? `− ${dinero(num(caja.gastos))}` : '—'}
                                                    </span>
                                                </td>

                                                {/* SALDO FINAL */}
                                                <td className="px-6 py-4 text-right whitespace-nowrap">
                                                    <span className="text-base font-black text-emerald-950 tabular-nums">
                                                        {abierta ? <span className="text-gray-400 text-sm font-bold">Pendiente</span> : dinero(num(caja.saldo_final))}
                                                    </span>
                                                </td>

                                                {/* REPORTE */}
                                                <td className="px-6 py-4 text-center">
                                                    <Boton tono="crear" variante="suave" tamano="sm" icono={<Eye size={14} />} onClick={() => setSelectedCajaId(caja.id)}>
                                                        Ver
                                                    </Boton>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {filteredCajas.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-16 text-center animate-fade-in">
                                <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-100 text-emerald-300 flex items-center justify-center mb-4">
                                    <SearchX size={28} />
                                </div>
                                <p className="text-base font-black text-emerald-950">No hay turnos que coincidan</p>
                                <p className="text-sm font-medium text-gray-500 mt-1">Cambia la búsqueda o el filtro de estado.</p>
                            </div>
                        )}
                    </div>
                </>
            )}
            {selectedCajaId && (
                <Suspense fallback={
                    <div className="fixed inset-0 z-50 bg-emerald-950/40 flex items-center justify-center">
                        <Loader2 className="w-10 h-10 animate-spin text-white" />
                    </div>
                }>
                    <ActaCierreModal
                        cajaId={selectedCajaId}
                        onClose={() => setSelectedCajaId(null)}
                    />
                </Suspense>
            )}
        </div>
    );
};

export default HistorialCajasModulo;
