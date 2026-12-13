import {
    Activity,
    ArrowDownLeft,
    ArrowUpRight,
    Clock,
    Flame,
    LogOut,
    TrendingUp,
    UserPlus,
} from 'lucide-react';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ResponsiveContainer,
    Tooltip as RechartsTooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { Insignia, cx } from '../../../ui';
import type {
    ActividadItem,
    CategoriaResumen,
    HoraPicoInfo,
    PuntoAfluenciaHora,
    PuntoIngresos,
} from './tipos';

interface Props {
    ingresosHoy: number;
    efectivoHoy: number;
    yapeHoy: number;
    egresosHoy: number;
    promedioDiario7d: number;
    ingresosAyer: number;
    graficoIngresos: PuntoIngresos[];
    graficoCategorias: CategoriaResumen[];
    afluenciaHoraria: PuntoAfluenciaHora[];
    horaPico: HoraPicoInfo | null;
    actividadReciente: ActividadItem[];
    puedeVerFinanzas: boolean;
    puedeVerHistoricos: boolean;
    puedeVerVentas: boolean;
}

const soles = (v: number | string | null | undefined) =>
    `S/ ${(parseFloat(String(v ?? 0)) || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const PanelAnaliticaAdmin = ({
    ingresosHoy,
    efectivoHoy,
    yapeHoy,
    egresosHoy,
    promedioDiario7d,
    ingresosAyer,
    graficoIngresos,
    graficoCategorias,
    afluenciaHoraria,
    horaPico,
    actividadReciente,
    puedeVerFinanzas,
    puedeVerHistoricos,
    puedeVerVentas,
}: Props) => {
    const n = (v: unknown) => Number(v) || 0;
    const ingHoy = n(ingresosHoy);
    const efHoy = n(efectivoHoy);
    const ypHoy = n(yapeHoy);
    const egHoy = n(egresosHoy);
    const prom7d = n(promedioDiario7d);
    const ingAyer = n(ingresosAyer);

    // Referencia de avance: promedio diario de los últimos 7 días, o ayer si no hay promedio.
    const referenciaAvance = prom7d > 0 ? prom7d : ingAyer;
    const etiquetaRef = prom7d > 0 ? 'promedio diario (7d)' : 'ayer';
    const pctAvance = referenciaAvance > 0 ? Math.round((ingHoy / referenciaAvance) * 100) : 0;
    const barraAvance = Math.min(100, Math.max(0, pctAvance));

    const totalMedios = efHoy + ypHoy;
    const pctEfectivo = totalMedios > 0 ? Math.round((efHoy / totalMedios) * 100) : 0;
    const pctYape = totalMedios > 0 ? 100 - pctEfectivo : 0;

    const totalCat = graficoCategorias.reduce((s, c) => s + (Number(c.value) || 0), 0);
    const valServicios = Number(graficoCategorias.find((c) => c.name === 'Servicios')?.value || 0);
    const valProductos = Number(graficoCategorias.find((c) => c.name === 'Productos')?.value || 0);
    const pctServicios = totalCat > 0 ? Math.round((valServicios / totalCat) * 100) : 0;

    const ingresos7d = graficoIngresos.reduce((s, d) => s + (Number(d.ingresos) || 0), 0);
    const gastos7d = graficoIngresos.reduce((s, d) => s + (Number(d.gastos) || 0), 0);

    const hayDatosHorarios = afluenciaHoraria.some((h) => h.hoy > 0 || h.historico > 0);
    const mostrarHistoricoHora = puedeVerHistoricos && afluenciaHoraria.some((h) => h.historico > 0);

    return (
        <div className="space-y-5 shrink-0">
            {/* Fila 1: Avance del día + Hora pico / afluencia */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Avance del día y distribución */}
                <div className="lg:col-span-5 rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-5">
                    <div>
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                                    <TrendingUp size={18} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-emerald-950">Avance del turno</h3>
                                    <p className="text-xs font-medium text-gray-500">
                                        {referenciaAvance > 0 ? `Frente a ${etiquetaRef}` : 'Resumen de ingresos hoy'}
                                    </p>
                                </div>
                            </div>
                            {puedeVerFinanzas && referenciaAvance > 0 && (
                                <Insignia tono={pctAvance >= 100 ? 'crear' : pctAvance >= 60 ? 'stock' : 'editar'} tamano="sm">
                                    {pctAvance}%
                                </Insignia>
                            )}
                        </div>

                        {puedeVerFinanzas ? (
                            <div className="mt-4 space-y-2">
                                <div className="flex items-baseline justify-between gap-2 text-sm tabular-nums">
                                    <span className="font-black text-emerald-700 text-lg">{soles(ingHoy)}</span>
                                    {referenciaAvance > 0 && (
                                        <span className="text-xs font-semibold text-gray-500">
                                            Meta ref.: {soles(referenciaAvance)}
                                        </span>
                                    )}
                                </div>
                                <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100/80">
                                    <div
                                        className={cx(
                                            'h-full rounded-full transition-all duration-700',
                                            pctAvance >= 100
                                                ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
                                                : 'bg-gradient-to-r from-sky-500 to-emerald-500',
                                        )}
                                        style={{ width: `${referenciaAvance > 0 ? barraAvance : ingHoy > 0 ? 100 : 0}%` }}
                                    />
                                </div>
                                {egHoy > 0 && (
                                    <p className="text-xs font-semibold text-rose-600 tabular-nums">
                                        Salidas del turno: −{soles(egHoy)} · Neto {soles(ingHoy - egHoy)}
                                    </p>
                                )}
                            </div>
                        ) : (
                            <p className="mt-4 text-xs font-medium text-gray-400">Sin permiso para ver montos del turno.</p>
                        )}
                    </div>

                    {/* Medios de pago + Categorías */}
                    <div className="space-y-4 border-t border-emerald-100 pt-4">
                        {puedeVerFinanzas && (
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-emerald-700">Efectivo {soles(efHoy)} ({pctEfectivo}%)</span>
                                    <span className="text-violet-700">Yape {soles(ypHoy)} ({pctYape}%)</span>
                                </div>
                                <div className="flex h-2 w-full overflow-hidden rounded-full bg-gray-100">
                                    <div className="bg-emerald-500 transition-all duration-500" style={{ width: `${pctEfectivo}%` }} />
                                    <div className="bg-violet-500 transition-all duration-500" style={{ width: `${pctYape}%` }} />
                                </div>
                            </div>
                        )}

                        {puedeVerVentas && (
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-violet-700">Servicios {soles(valServicios)} ({pctServicios}%)</span>
                                    <span className="text-amber-700">Productos {soles(valProductos)} ({totalCat > 0 ? 100 - pctServicios : 0}%)</span>
                                </div>
                                <div className="flex h-2 w-full overflow-hidden rounded-full bg-gray-100">
                                    <div className="bg-violet-500 transition-all duration-500" style={{ width: `${pctServicios}%` }} />
                                    <div
                                        className="bg-amber-500 transition-all duration-500"
                                        style={{ width: `${totalCat > 0 ? 100 - pctServicios : 0}%` }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Hora pico y afluencia por hora */}
                <div className="lg:col-span-7 rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm flex flex-col">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                                <Flame size={18} />
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-emerald-950">Hora pico y afluencia por hora</h3>
                                <p className="text-xs font-medium text-gray-500">
                                    {mostrarHistoricoHora
                                        ? 'Ingresos de hoy frente al patrón de los últimos 30 días'
                                        : 'Ingresos de clientes por hora en el turno actual'}
                                </p>
                            </div>
                        </div>

                        {horaPico ? (
                            <Insignia tono="editar" icono={<Clock size={12} />}>
                                Pico: {horaPico.rango}
                            </Insignia>
                        ) : (
                            <Insignia tono="neutro" tamano="sm">Sin pico aún</Insignia>
                        )}
                    </div>

                    <div className="h-48 w-full flex-1">
                        {!hayDatosHorarios ? (
                            <div className="flex h-full flex-col items-center justify-center text-center text-gray-400">
                                <Clock size={26} className="mb-2 opacity-40" />
                                <p className="text-sm font-semibold">Todavía no hay registros de ingreso por hora</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={afluenciaHoraria} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#ecfdf5" vertical={false} />
                                    <XAxis dataKey="etiqueta" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                                    <YAxis stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                                    <RechartsTooltip
                                        formatter={(value: any, name: any) => [
                                            `${value} pers.`,
                                            name === 'hoy' ? 'Hoy' : 'Últimos 30 días',
                                        ]}
                                        labelFormatter={(l) => `Franja ${l}`}
                                        contentStyle={{
                                            borderRadius: '1rem',
                                            border: '1px solid #d1fae5',
                                            boxShadow: '0 8px 20px rgb(6 78 59 / 0.08)',
                                            fontWeight: 700,
                                            fontSize: '12px',
                                        }}
                                    />
                                    {mostrarHistoricoHora && (
                                        <Bar dataKey="historico" name="historico" radius={[6, 6, 0, 0]} maxBarSize={22}>
                                            {afluenciaHoraria.map((h) => (
                                                <Cell
                                                    key={h.hora}
                                                    fill={horaPico?.hora === h.hora ? '#f59e0b' : '#cbd5e1'}
                                                />
                                            ))}
                                        </Bar>
                                    )}
                                    <Bar dataKey="hoy" name="hoy" radius={[6, 6, 0, 0]} maxBarSize={22}>
                                        {afluenciaHoraria.map((h) => (
                                            <Cell
                                                key={h.hora}
                                                fill={horaPico?.hora === h.hora && !mostrarHistoricoHora ? '#f59e0b' : '#10b981'}
                                            />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>
            </div>

            {/* Fila 2: Tendencia de 7 días + Actividad reciente */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {puedeVerFinanzas && graficoIngresos.length > 0 && (
                    <div className="lg:col-span-7 rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm flex flex-col">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                                    <Activity size={18} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-emerald-950">Últimos 7 días: ingresos vs gastos</h3>
                                    <p className="text-xs font-medium text-gray-500">Ritmo semanal de caja</p>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Insignia tono="crear" tamano="sm">Ing. {soles(ingresos7d)}</Insignia>
                                <Insignia tono="eliminar" tamano="sm">Gas. {soles(gastos7d)}</Insignia>
                            </div>
                        </div>

                        <div className="h-52 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={graficoIngresos} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="dashIngresos7d" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                                        </linearGradient>
                                        <linearGradient id="dashGastos7d" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.22} />
                                            <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#ecfdf5" vertical={false} />
                                    <XAxis dataKey="name" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                                    <YAxis
                                        stroke="#6b7280"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        tickFormatter={(v) => `S/${v}`}
                                    />
                                    <RechartsTooltip
                                        formatter={(value: any, name: any) => [
                                            soles(value),
                                            name === 'ingresos' ? 'Ingresos' : 'Gastos',
                                        ]}
                                        contentStyle={{
                                            borderRadius: '1rem',
                                            border: '1px solid #d1fae5',
                                            boxShadow: '0 8px 20px rgb(6 78 59 / 0.08)',
                                            fontWeight: 700,
                                            fontSize: '12px',
                                        }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="ingresos"
                                        stroke="#10b981"
                                        fill="url(#dashIngresos7d)"
                                        strokeWidth={2.5}
                                        dot={{ r: 4, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="gastos"
                                        stroke="#f43f5e"
                                        fill="url(#dashGastos7d)"
                                        strokeWidth={2}
                                        dot={{ r: 3.5, fill: '#f43f5e', stroke: '#fff', strokeWidth: 2 }}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}

                {/* Actividad reciente */}
                <div
                    className={cx(
                        'rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm flex flex-col',
                        puedeVerFinanzas && graficoIngresos.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12',
                    )}
                >
                    <div className="mb-4 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                                <Clock size={18} />
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-emerald-950">Actividad reciente</h3>
                                <p className="text-xs font-medium text-gray-500">Últimos movimientos del local</p>
                            </div>
                        </div>
                        <Insignia tono="neutro" tamano="sm">{actividadReciente.length}</Insignia>
                    </div>

                    {actividadReciente.length === 0 ? (
                        <div className="flex flex-1 items-center justify-center py-10 text-sm font-medium text-gray-400">
                            Sin actividad reciente en este turno
                        </div>
                    ) : (
                        <ul className="divide-y divide-gray-100 overflow-y-auto custom-scrollbar max-h-56 pr-1">
                            {actividadReciente.map((item) => {
                                const esPago = item.tipo === 'pago';
                                const esGasto = item.tipo === 'gasto';
                                const esIngreso = item.tipo === 'ingreso';
                                const montoNum = item.monto !== null ? Number(item.monto) : null;
                                return (
                                    <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div
                                                className={cx(
                                                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                                                    esPago
                                                        ? 'bg-emerald-50 text-emerald-600'
                                                        : esGasto
                                                            ? 'bg-rose-50 text-rose-600'
                                                            : esIngreso
                                                                ? 'bg-sky-50 text-sky-600'
                                                                : 'bg-gray-100 text-gray-500',
                                                )}
                                            >
                                                {esPago ? (
                                                    <ArrowUpRight size={15} />
                                                ) : esGasto ? (
                                                    <ArrowDownLeft size={15} />
                                                ) : esIngreso ? (
                                                    <UserPlus size={15} />
                                                ) : (
                                                    <LogOut size={15} />
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="truncate text-xs font-bold text-emerald-950">{item.cliente}</p>
                                                <p className="truncate text-[11px] font-medium text-gray-500">
                                                    {item.descripcion} ·{' '}
                                                    {item.fecha
                                                        ? new Date(item.fecha).toLocaleTimeString([], {
                                                              hour: '2-digit',
                                                              minute: '2-digit',
                                                          })
                                                        : '--:--'}
                                                </p>
                                            </div>
                                        </div>
                                        {montoNum !== null && (
                                            <span
                                                className={cx(
                                                    'shrink-0 text-xs font-black tabular-nums',
                                                    montoNum < 0 ? 'text-rose-600' : 'text-emerald-700',
                                                )}
                                            >
                                                {montoNum < 0 ? `−${soles(Math.abs(montoNum))}` : `+${soles(montoNum)}`}
                                            </span>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PanelAnaliticaAdmin;
