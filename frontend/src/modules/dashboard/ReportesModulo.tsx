import React, { useEffect, useMemo, useState } from 'react';
import {
    Activity,
    AlertTriangle,
    BarChart3,
    Calendar,
    CheckSquare,
    DollarSign,
    Eye,
    FileText,
    Loader2,
    PieChart as PieChartIcon,
    Printer,
    RotateCcw,
    ShoppingBag,
    Square,
    TrendingDown,
    TrendingUp,
    Users,
} from 'lucide-react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip as RechartsTooltip,
    XAxis,
    YAxis,
} from 'recharts';
import api from '../../api/axios';
import { usePermissions } from '../../hooks/usePermissions';
import { Boton, COLORES_GRAFICO, Insignia, Modal, cx } from '../../ui';
import InventoryDetailedReport from './InventoryDetailedReport';
import GananciasPanel from './reportes/GananciasPanel';
import {
    exportarAlmacenPDF,
    exportarReporteA4PDF,
    imprimirReporte80mm,
    type ReportData,
    type ReportPrintSections,
} from './reportes/exportarReportes';

type Periodo = 'SESIÓN' | 'HOY' | 'AYER' | 'ESTA SEMANA' | 'MES' | 'PERSONALIZADO';

const ETIQUETA_PERIODO: Record<Periodo, string> = {
    'SESIÓN': 'Turno actual',
    'HOY': 'Hoy',
    'AYER': 'Ayer',
    'ESTA SEMANA': 'Esta semana',
    'MES': 'Por mes',
    'PERSONALIZADO': 'Rango',
};

const MESES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const REPORT_SECTION_LABELS: { key: keyof ReportPrintSections; label: string; sub?: string }[] = [
    { key: 'resumen', label: 'Resumen financiero', sub: 'Ingresos, egresos, flujo neto y visitas' },
    { key: 'cuadro', label: 'Cuadro diario completo', sub: 'Día a día con efectivo, Yape, gastos y neto' },
    { key: 'cuadroSoloTotales', label: 'Cuadro - solo totales', sub: 'Una fila con los totales del periodo' },
    { key: 'productos', label: 'Top productos y servicios', sub: 'Artículos más consumidos' },
    { key: 'cobros', label: 'Cobros del periodo', sub: 'Pagos y boletas registradas' },
    { key: 'egresos', label: 'Egresos y gastos', sub: 'Detalle de salidas de caja' },
];

const getDatesInRange = (startDateStr: string, endDateStr: string): string[] => {
    const dates: string[] = [];
    const startParts = startDateStr.split('-');
    const endParts = endDateStr.split('-');
    if (startParts.length !== 3 || endParts.length !== 3) return [];

    const start = new Date(Number(startParts[0]), Number(startParts[1]) - 1, Number(startParts[2]));
    const end = new Date(Number(endParts[0]), Number(endParts[1]) - 1, Number(endParts[2]));
    const current = new Date(start);

    while (current <= end) {
        const year = current.getFullYear();
        const month = String(current.getMonth() + 1).padStart(2, '0');
        const day = String(current.getDate()).padStart(2, '0');
        dates.push(`${year}-${month}-${day}`);
        current.setDate(current.getDate() + 1);
    }
    return dates;
};

const soles = (v: number | string | null | undefined) =>
    `S/ ${(parseFloat(String(v ?? 0)) || 0).toLocaleString('es-PE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const colorMetodo = (nombre: string, idx: number) => {
    const k = (nombre || '').toLowerCase();
    if (k.includes('efectivo')) return '#10b981'; // emerald-500
    if (k.includes('yape') || k.includes('plin')) return '#8b5cf6'; // violet-500
    if (k.includes('mixto')) return '#0ea5e9'; // sky-500
    return COLORES_GRAFICO[idx % COLORES_GRAFICO.length];
};

const formatDateLocal = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const ReportesModulo = () => {
    const [data, setData] = useState<ReportData | null>(null);
    const [inventoryData, setInventoryData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');
    const [periodo, setPeriodo] = useState<Periodo>('SESIÓN');
    const [showDetailedReport, setShowDetailedReport] = useState(false);

    // Ganancias: solo el administrador, y el backend responde 403 al resto.
    const { can } = usePermissions();
    const esAdmin = can('reportes.ver_ganancias');
    const puedeHistoricos = can('reportes.ver_historicos');
    const puedeExportar = periodo === 'SESIÓN' ? can('caja.exportar_reporte') : can('reportes.exportar');
    const [verGanancias, setVerGanancias] = useState(false);
    const [rangoActivo, setRangoActivo] = useState<{ desde: string; hasta: string } | null>(null);

    // Modales de auditoría y gastos por día
    const [showAuditModal, setShowAuditModal] = useState(false);
    const [showExpensesModal, setShowExpensesModal] = useState(false);
    const [selectedDayExpenses, setSelectedDayExpenses] = useState<any[]>([]);
    const [selectedDayLabel, setSelectedDayLabel] = useState('');

    // Rango personalizado y mes
    const [startDatePicker, setStartDatePicker] = useState<string>(() => formatDateLocal(new Date()));
    const [endDatePicker, setEndDatePicker] = useState<string>(() => formatDateLocal(new Date()));
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());

    // Opciones de impresión / PDF
    const [showPrintOptions, setShowPrintOptions] = useState(false);
    const [printAction, setPrintAction] = useState<'print80' | 'pdfA4'>('print80');
    const [printSections, setPrintSections] = useState<ReportPrintSections>({
        resumen: true,
        cuadro: true,
        cuadroSoloTotales: false,
        productos: true,
        cobros: false,
        egresos: false,
    });

    const fetchReport = async () => {
        setLoading(true);
        setErrorCarga('');
        try {
            let startDate = '';
            let endDate = '';

            if (periodo === 'PERSONALIZADO') {
                startDate = startDatePicker;
                endDate = endDatePicker;
            } else {
                let start = new Date();
                let end = new Date();

                if (periodo === 'AYER') {
                    start.setDate(start.getDate() - 1);
                    end.setDate(end.getDate() - 1);
                } else if (periodo === 'ESTA SEMANA') {
                    const day = start.getDay();
                    const diffToMonday = day === 0 ? -6 : 1 - day;
                    start.setDate(start.getDate() + diffToMonday);
                } else if (periodo === 'MES') {
                    start = new Date(selectedYear, selectedMonth, 1);
                    const lastDayOfMonth = new Date(selectedYear, selectedMonth + 1, 0);
                    const today = new Date();
                    const isCurrentMonth = selectedYear === today.getFullYear() && selectedMonth === today.getMonth();
                    end = isCurrentMonth ? today : lastDayOfMonth;
                }

                startDate = formatDateLocal(start);
                endDate = formatDateLocal(end);
            }

            // El rango se guarda para que GananciasPanel consulte exactamente el mismo periodo.
            setRangoActivo({ desde: startDate, hasta: endDate });

            const boxUrl = periodo === 'SESIÓN' ? '/reportes/sesion' : `/reporte/rango?desde=${startDate}&hasta=${endDate}`;
            const [boxRes, invRes] = await Promise.all([
                api.get(boxUrl),
                api.get(`/reporte/inventario?desde=${startDate}&hasta=${endDate}`),
            ]);
            setData(boxRes.data);
            setInventoryData(invRes.data);
        } catch (error) {
            console.error('Error al cargar reportes:', error);
            setErrorCarga('No se pudieron cargar los reportes. Comprueba tu conexión e inténtalo de nuevo.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (periodo !== 'PERSONALIZADO') {
            fetchReport();
        }
    }, [periodo, selectedMonth, selectedYear]);

    const completeDatos = useMemo(() => {
        if (!data || !data.desglose_auditoria || data.desglose_auditoria.tipo !== 'dias' || !data.rango) {
            return data?.desglose_auditoria?.datos || [];
        }
        const desde = data.rango.desde.split(' ')[0];
        let hasta = data.rango.hasta.split(' ')[0];

        if (periodo === 'MES') {
            const today = new Date();
            const isCurrentMonth = selectedYear === today.getFullYear() && selectedMonth === today.getMonth();
            if (isCurrentMonth) hasta = formatDateLocal(today);
        }

        const existingMap = new Map<string, any>();
        data.desglose_auditoria.datos.forEach((d: any) => existingMap.set(d.fecha, d));

        return getDatesInRange(desde, hasta).map((fecha) =>
            existingMap.get(fecha) ?? { fecha, efectivo: 0, yape: 0, gastos: 0, neto: 0 },
        );
    }, [data, periodo, selectedMonth, selectedYear]);

    const getPeriodoLabel = () => {
        if (periodo === 'MES') return `${MESES[selectedMonth]} ${selectedYear}`;
        if (periodo === 'PERSONALIZADO') return `${startDatePicker.split('-').reverse().join('/')} al ${endDatePicker.split('-').reverse().join('/')}`;
        return ETIQUETA_PERIODO[periodo];
    };

    const togglePrintSection = (key: keyof ReportPrintSections) => {
        setPrintSections((prev) => {
            if (key === 'cuadro') return { ...prev, cuadro: !prev.cuadro, cuadroSoloTotales: false };
            if (key === 'cuadroSoloTotales') return { ...prev, cuadroSoloTotales: !prev.cuadroSoloTotales, cuadro: false };
            return { ...prev, [key]: !prev[key] };
        });
    };

    const openPrintOptions = (action: 'print80' | 'pdfA4') => {
        setPrintAction(action);
        setShowPrintOptions(true);
    };

    const confirmPrint = () => {
        if (!data) return;
        setShowPrintOptions(false);
        const label = getPeriodoLabel();
        if (printAction === 'print80') imprimirReporte80mm(data, completeDatos, printSections, label);
        else exportarReporteA4PDF(data, completeDatos, printSections, label);
    };

    if (showDetailedReport && inventoryData) {
        return (
            <InventoryDetailedReport
                data={inventoryData}
                onBack={() => setShowDetailedReport(false)}
                exportToPDF={() => exportarAlmacenPDF(inventoryData, getPeriodoLabel())}
            />
        );
    }

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-emerald-100 bg-white py-24 shadow-sm">
                <Loader2 className="h-10 w-10 animate-spin text-emerald-600" />
                <p className="mt-4 text-sm font-semibold text-gray-500 animate-pulse">Cargando estadísticas del periodo…</p>
            </div>
        );
    }

    if (errorCarga && !data) {
        return (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-rose-200 bg-white py-20 text-center shadow-sm">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-500">
                    <AlertTriangle size={26} />
                </div>
                <p className="text-base font-black text-rose-700">No se pudo cargar el reporte</p>
                <p className="mt-1 max-w-sm text-sm font-medium text-gray-500">{errorCarga}</p>
                <Boton tono="crear" clase="mt-5" icono={<RotateCcw size={16} />} onClick={fetchReport}>
                    Reintentar
                </Boton>
            </div>
        );
    }

    if (!data) return null;

    const topConsumos = [...(data.consumos_resumen || [])]
        .sort((a, b) => Number(b.total_cantidad) - Number(a.total_cantidad))
        .slice(0, 6)
        .map((c) => ({
            name: c.item || 'Sin nombre',
            cantidad: Number(c.total_cantidad) || 0,
            monto: parseFloat(c.total_monto || '0') || 0,
        }));
    const maxCantidad = topConsumos.length > 0 ? Math.max(...topConsumos.map((c) => c.cantidad), 1) : 1;
    const totalUnidadesConsumos = (data.consumos_resumen || []).reduce((s, c) => s + (Number(c.total_cantidad) || 0), 0);
    const totalMontoConsumos = (data.consumos_resumen || []).reduce((s, c) => s + (parseFloat(c.total_monto || '0') || 0), 0);

    const pagosMetodo = (data.pagos_metodo || []).map((m) => ({
        name: (m.medio_pago || 'Otro').toUpperCase(),
        value: Number(m.total) || 0,
    }));
    const totalPagosMetodo = pagosMetodo.reduce((s, p) => s + p.value, 0);

    const chartFlujoNeto =
        data.desglose_auditoria?.tipo === 'dias'
            ? completeDatos.map((d: any) => ({
                  name: new Date(d.fecha + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }),
                  flujo: d.neto ?? 0,
              }))
            : data.desglose_auditoria?.datos.map((t: any) => ({
                  name: `Turno #${t.id} (${(t.cajero || 'Cajero').split(' ')[0]})`,
                  flujo: (t.ventas_efectivo ?? 0) + (t.ventas_digital ?? 0) - (t.egresos ?? 0),
              })) || [];

    const totEf = completeDatos.reduce((a: number, d: any) => a + (d.efectivo || 0), 0);
    const totYa = completeDatos.reduce((a: number, d: any) => a + (d.yape || 0), 0);
    const totGas = completeDatos.reduce((a: number, d: any) => a + (d.gastos || 0), 0);
    const totNet = completeDatos.reduce((a: number, d: any) => a + (d.neto || 0), 0);

    const periodosDisponibles: Periodo[] = puedeHistoricos
        ? ['SESIÓN', 'HOY', 'AYER', 'ESTA SEMANA', 'MES', 'PERSONALIZADO']
        : ['SESIÓN'];

    const kpis = [
        {
            etiqueta: 'Ingresos totales',
            valor: data.ventas_total === null ? 'Restringido' : soles(data.ventas_total),
            nota: data.ventas_total === null ? 'Sin acceso al monto' : `${data.pagos_dia?.length ?? 0} cobros registrados`,
            icono: <TrendingUp size={20} />,
            fondo: 'from-emerald-50',
            borde: 'hover:border-emerald-300',
            chip: 'bg-emerald-100 text-emerald-700',
            texto: 'text-emerald-800',
            sombra: 'hover:shadow-emerald-900/10',
        },
        {
            etiqueta: 'Egresos y gastos',
            valor: data.egresos_total === null ? 'Restringido' : soles(data.egresos_total),
            nota: data.egresos_total === null ? 'Sin acceso al monto' : `${data.egresos_detalle?.length ?? 0} salidas en el periodo`,
            icono: <TrendingDown size={20} />,
            fondo: 'from-rose-50',
            borde: 'hover:border-rose-300',
            chip: 'bg-rose-100 text-rose-700',
            texto: 'text-rose-800',
            sombra: 'hover:shadow-rose-900/10',
        },
        {
            etiqueta: 'Flujo neto',
            valor: data.balance_actual === null ? 'Restringido' : soles(data.balance_actual),
            nota: 'Ingresos menos egresos',
            icono: <DollarSign size={20} />,
            fondo: 'from-sky-50',
            borde: 'hover:border-sky-300',
            chip: 'bg-sky-100 text-sky-700',
            texto: (data.balance_actual ?? 0) < 0 ? 'text-rose-700' : 'text-sky-800',
            sombra: 'hover:shadow-sky-900/10',
        },
        {
            etiqueta: 'Visitas totales',
            valor: String(data.visitas_resumen?.total_visitas || 0),
            nota: `${data.visitas_resumen?.adultos ?? 0} adultos · ${data.visitas_resumen?.ninos ?? 0} niños`,
            icono: <Users size={20} />,
            fondo: 'from-violet-50',
            borde: 'hover:border-violet-300',
            chip: 'bg-violet-100 text-violet-700',
            texto: 'text-violet-800',
            sombra: 'hover:shadow-violet-900/10',
        },
    ];

    const totalGastosDiaModal = selectedDayExpenses.reduce((s, e) => s + (parseFloat(String(e.monto)) || 0), 0);

    return (
        <div className="space-y-6 animate-fade-in pb-12">
            {/* Cabecera y controles de periodo */}
            <div className="rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm space-y-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="text-3xl font-black tracking-tight text-emerald-950 flex items-center gap-3">
                                <BarChart3 className="text-emerald-600" size={30} />
                                Reportes
                            </h1>
                            <Insignia tono="crear" punto>{getPeriodoLabel()}</Insignia>
                        </div>
                        <p className="mt-1 text-sm font-medium text-gray-500">
                            Rendimiento financiero, flujo de caja y consumo de productos en el periodo elegido.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {esAdmin && (
                            <Boton
                                tono="crear"
                                variante={verGanancias ? 'solido' : 'suave'}
                                tamano="sm"
                                icono={<TrendingUp size={15} />}
                                onClick={() => setVerGanancias((v) => !v)}
                                title="Ver utilidad real y márgenes"
                            >
                                {verGanancias ? 'Ocultar ganancias' : 'Ver ganancias'}
                            </Boton>
                        )}
                        <Boton
                            tono="editar"
                            variante="suave"
                            tamano="sm"
                            icono={<ShoppingBag size={15} />}
                            onClick={() => setShowDetailedReport(true)}
                            title="Ver detalle de almacén y rotación"
                        >
                            Almacén
                        </Boton>
                        {puedeExportar && (
                            <>
                                <Boton
                                    tono="neutro"
                                    variante="suave"
                                    tamano="sm"
                                    icono={<Printer size={15} />}
                                    onClick={() => openPrintOptions('print80')}
                                >
                                    Ticket 80mm
                                </Boton>
                                <Boton
                                    tono="stock"
                                    tamano="sm"
                                    icono={<FileText size={15} />}
                                    onClick={() => openPrintOptions('pdfA4')}
                                >
                                    PDF A4
                                </Boton>
                            </>
                        )}
                    </div>
                </div>

                {/* Selector de periodo */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-100/80 pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                        {periodosDisponibles.map((p) => {
                            const activo = periodo === p;
                            return (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setPeriodo(p)}
                                    aria-pressed={activo}
                                    className={cx(
                                        'h-9 px-4 rounded-xl border text-sm font-bold transition-all active:scale-95',
                                        activo
                                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                            : 'bg-white border-gray-200 text-gray-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800',
                                    )}
                                >
                                    {ETIQUETA_PERIODO[p]}
                                </button>
                            );
                        })}
                    </div>

                    {rangoActivo && (
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 tabular-nums">
                            <Calendar size={14} className="text-emerald-600" />
                            {rangoActivo.desde === rangoActivo.hasta
                                ? rangoActivo.desde.split('-').reverse().join('/')
                                : `${rangoActivo.desde.split('-').reverse().join('/')} – ${rangoActivo.hasta.split('-').reverse().join('/')}`}
                        </span>
                    )}
                </div>

                {periodo === 'MES' && (
                    <div className="flex flex-wrap items-center gap-4 border-t border-emerald-100/80 pt-4 animate-fade-in">
                        <div className="flex items-center gap-2">
                            <label htmlFor="rep-mes" className="etiqueta">Mes</label>
                            <select
                                id="rep-mes"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                                className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-emerald-950 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100 cursor-pointer"
                            >
                                {MESES.map((m, i) => (
                                    <option key={i} value={i}>{m}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <label htmlFor="rep-anio" className="etiqueta">Año</label>
                            <select
                                id="rep-anio"
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(Number(e.target.value))}
                                className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-emerald-950 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100 cursor-pointer"
                            >
                                {[2025, 2026, 2027].map((y) => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {periodo === 'PERSONALIZADO' && (
                    <div className="flex flex-wrap items-end gap-4 border-t border-emerald-100/80 pt-4 animate-fade-in">
                        <div className="space-y-1">
                            <label htmlFor="rep-desde" className="etiqueta block">Desde</label>
                            <input
                                id="rep-desde"
                                type="date"
                                value={startDatePicker}
                                onChange={(e) => setStartDatePicker(e.target.value)}
                                className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-emerald-950 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="rep-hasta" className="etiqueta block">Hasta</label>
                            <input
                                id="rep-hasta"
                                type="date"
                                value={endDatePicker}
                                onChange={(e) => setEndDatePicker(e.target.value)}
                                className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-emerald-950 outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
                            />
                        </div>
                        <Boton tono="crear" tamano="sm" onClick={fetchReport}>
                            Aplicar rango
                        </Boton>
                    </div>
                )}
            </div>

            {/* Ganancias reales (solo administrador) */}
            {verGanancias && esAdmin && rangoActivo && (
                <GananciasPanel desde={rangoActivo.desde} hasta={rangoActivo.hasta} />
            )}

            {/* KPIs principales */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {kpis.map((k, i) => (
                    <div
                        key={k.etiqueta}
                        style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'backwards' }}
                        className={cx(
                            'group animate-slide-up rounded-2xl border border-gray-100 bg-gradient-to-br to-white p-5 shadow-sm cursor-default',
                            'transition-all duration-300 hover:-translate-y-1 hover:shadow-xl',
                            k.fondo,
                            k.borde,
                            k.sombra,
                        )}
                    >
                        <div className="mb-3 flex items-center gap-3">
                            <div className={cx('flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6', k.chip)}>
                                {k.icono}
                            </div>
                            <p className="text-sm font-bold text-gray-600">{k.etiqueta}</p>
                        </div>
                        <p className={cx('text-2xl font-black tracking-tight tabular-nums', k.texto)}>{k.valor}</p>
                        <p className="mt-1 text-xs font-medium text-gray-500">{k.nota}</p>
                    </div>
                ))}
            </div>

            {/* Gráficos */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm">
                    <div className="mb-5 flex items-center justify-between gap-3">
                        <div>
                            <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                                <TrendingUp size={18} className="text-emerald-600" />
                                Evolución del flujo neto
                            </h3>
                            <p className="text-xs font-medium text-gray-500 mt-0.5">
                                {data.desglose_auditoria?.tipo === 'dias' ? 'Ingresos menos egresos por día' : 'Ingresos menos egresos por turno'}
                            </p>
                        </div>
                    </div>
                    <div className="h-72 w-full">
                        {chartFlujoNeto.length === 0 ? (
                            <div className="flex h-full flex-col items-center justify-center text-center text-gray-400">
                                <Activity size={28} className="mb-2 opacity-40" />
                                <p className="text-sm font-semibold">Sin datos suficientes para graficar este periodo</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartFlujoNeto} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                                    <defs>
                                        <linearGradient id="colorFlujoNeto" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#ecfdf5" />
                                    <XAxis dataKey="name" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                                    <YAxis
                                        stroke="#6b7280"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        tickFormatter={(v) => `S/${v}`}
                                    />
                                    <RechartsTooltip
                                        formatter={(value: any) => [soles(value), 'Flujo neto']}
                                        contentStyle={{
                                            borderRadius: '1rem',
                                            border: '1px solid #d1fae5',
                                            boxShadow: '0 8px 20px rgb(6 78 59 / 0.08)',
                                            fontWeight: 700,
                                            fontSize: '13px',
                                        }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="flujo"
                                        name="Flujo neto"
                                        stroke="#10b981"
                                        fill="url(#colorFlujoNeto)"
                                        strokeWidth={3}
                                        dot={{ r: 5, fill: '#10b981', stroke: '#fff', strokeWidth: 2.5 }}
                                        activeDot={{ r: 7, stroke: '#059669', strokeWidth: 2 }}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Distribución de pagos */}
                <div className="rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm flex flex-col">
                    <div className="mb-2">
                        <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                            <PieChartIcon size={18} className="text-violet-600" />
                            Distribución de pagos
                        </h3>
                        <p className="text-xs font-medium text-gray-500 mt-0.5">Cómo pagaron los clientes</p>
                    </div>
                    <div className="h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={pagosMetodo.length > 0 ? pagosMetodo : [{ name: 'Sin pagos', value: 1 }]}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={56}
                                    outerRadius={78}
                                    paddingAngle={4}
                                    dataKey="value"
                                    stroke="none"
                                >
                                    {pagosMetodo.map((entry, index) => (
                                        <Cell key={entry.name} fill={colorMetodo(entry.name, index)} />
                                    ))}
                                    {pagosMetodo.length === 0 && <Cell fill="#f3f4f6" />}
                                </Pie>
                                <RechartsTooltip
                                    formatter={(value: any, name: any) =>
                                        pagosMetodo.length === 0 ? ['Sin datos', ''] : [soles(value), String(name)]
                                    }
                                    contentStyle={{
                                        borderRadius: '1rem',
                                        border: '1px solid #e5e7eb',
                                        boxShadow: '0 8px 20px rgb(0 0 0 / 0.08)',
                                        fontWeight: 700,
                                        fontSize: '12px',
                                    }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="mt-2 space-y-2 border-t border-gray-100 pt-3">
                        {pagosMetodo.length === 0 ? (
                            <p className="text-center text-xs font-semibold text-gray-400 py-2">Sin cobros registrados</p>
                        ) : (
                            pagosMetodo.map((m, idx) => {
                                const pct = totalPagosMetodo > 0 ? Math.round((m.value / totalPagosMetodo) * 100) : 0;
                                return (
                                    <div key={m.name} className="flex items-center justify-between text-xs">
                                        <span className="flex items-center gap-2 font-bold text-gray-700">
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: colorMetodo(m.name, idx) }}
                                            />
                                            {m.name}
                                            <span className="text-gray-400 font-semibold">({pct}%)</span>
                                        </span>
                                        <span className="font-black text-emerald-950 tabular-nums">{soles(m.value)}</span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Ranking de productos y servicios */}
            <div className="rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                            <ShoppingBag size={18} className="text-amber-600" />
                            Productos y servicios más vendidos
                        </h3>
                        <p className="text-xs font-medium text-gray-500 mt-0.5">
                            Ranking por unidades consumidas en el periodo
                        </p>
                    </div>
                    {data.consumos_resumen?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Insignia tono="editar" tamano="sm">{totalUnidadesConsumos} unidades</Insignia>
                            <Insignia tono="crear" tamano="sm">{soles(totalMontoConsumos)}</Insignia>
                        </div>
                    )}
                </div>

                {topConsumos.length === 0 ? (
                    <div className="py-10 text-center text-sm font-medium text-gray-400">
                        Sin consumos registrados en este periodo
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {topConsumos.map((c, idx) => {
                            const pct = Math.round((c.cantidad / maxCantidad) * 100);
                            return (
                                <div
                                    key={`${c.name}-${idx}`}
                                    className="rounded-2xl border border-gray-100 bg-emerald-50/20 p-4 transition-all hover:border-emerald-200 hover:bg-emerald-50/50"
                                >
                                    <div className="flex items-center justify-between gap-3 text-sm">
                                        <span className="flex min-w-0 items-center gap-2.5 font-bold text-emerald-950">
                                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-black text-emerald-700">
                                                {idx + 1}
                                            </span>
                                            <span className="truncate">{c.name}</span>
                                        </span>
                                        <span className="shrink-0 text-right tabular-nums">
                                            <span className="font-black text-emerald-700">{c.cantidad} ud.</span>
                                            <span className="ml-2 text-xs font-bold text-gray-500">· {soles(c.monto)}</span>
                                        </span>
                                    </div>
                                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100/70">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-700"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Cuadro Diario de Caja / Auditoría de Turnos */}
            <div className="rounded-3xl border border-emerald-100 bg-white shadow-sm overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/40 px-6 py-4">
                    <div className="flex items-center gap-2.5">
                        <Activity size={18} className="text-sky-600" />
                        <h3 className="text-base font-black text-emerald-950">
                            {data.desglose_auditoria?.tipo === 'turnos' ? 'Auditoría de turnos de caja' : 'Cuadro diario de caja'}
                        </h3>
                    </div>
                    <Insignia tono="stock" tamano="sm">
                        {data.desglose_auditoria?.tipo === 'turnos'
                            ? `${data.desglose_auditoria?.datos.length ?? 0} turnos`
                            : `${completeDatos.length} días`}
                    </Insignia>
                </div>

                <div className="overflow-x-auto custom-scrollbar">
                    {data.desglose_auditoria?.datos && data.desglose_auditoria.datos.length > 0 ? (
                        <table className="w-full text-left border-collapse">
                            {data.desglose_auditoria.tipo === 'turnos' ? (
                                <>
                                    <thead>
                                        <tr className="border-b border-gray-100 bg-gray-50/60 text-xs font-bold uppercase tracking-wider text-gray-500">
                                            <th className="px-5 py-3.5">Turno</th>
                                            <th className="px-5 py-3.5">Cajero</th>
                                            <th className="px-5 py-3.5">Horario</th>
                                            <th className="px-5 py-3.5 text-right">Inicial</th>
                                            <th className="px-5 py-3.5 text-right">Efectivo</th>
                                            <th className="px-5 py-3.5 text-right">Yape / Dig.</th>
                                            <th className="px-5 py-3.5 text-right">Gastos</th>
                                            <th className="px-5 py-3.5 text-right">Diferencia</th>
                                            <th className="px-5 py-3.5 text-center">Estado</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-sm">
                                        {data.desglose_auditoria.datos.map((t: any) => (
                                            <tr key={t.id} className="hover:bg-emerald-50/40 transition-colors">
                                                <td className="px-5 py-3.5 font-black text-sky-700 tabular-nums">#{t.id}</td>
                                                <td className="px-5 py-3.5 font-bold text-emerald-950">{t.cajero}</td>
                                                <td className="px-5 py-3.5 text-xs font-semibold text-gray-500 tabular-nums">
                                                    <div>Apertura: {new Date(t.apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                                                    {t.cierre ? (
                                                        <div>Cierre: {new Date(t.cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                                                    ) : (
                                                        <span className="text-emerald-600 font-bold">En curso</span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-3.5 text-right font-semibold text-gray-700 tabular-nums">{soles(t.monto_inicial)}</td>
                                                <td className="px-5 py-3.5 text-right font-black text-emerald-700 tabular-nums">+{soles(t.ventas_efectivo)}</td>
                                                <td className="px-5 py-3.5 text-right font-black text-violet-700 tabular-nums">+{soles(t.ventas_digital)}</td>
                                                <td className="px-5 py-3.5 text-right font-black text-rose-600 tabular-nums">−{soles(t.egresos)}</td>
                                                <td className={cx(
                                                    'px-5 py-3.5 text-right font-black tabular-nums',
                                                    t.diferencia === null ? 'text-gray-400' : t.diferencia === 0 ? 'text-emerald-600' : t.diferencia > 0 ? 'text-amber-600' : 'text-rose-600',
                                                )}>
                                                    {t.diferencia !== null ? soles(t.diferencia) : '—'}
                                                </td>
                                                <td className="px-5 py-3.5 text-center">
                                                    <Insignia tono={t.estado === 'abierta' ? 'crear' : 'neutro'} punto={t.estado === 'abierta'} tamano="sm">
                                                        {t.estado}
                                                    </Insignia>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </>
                            ) : (
                                <>
                                    <thead>
                                        <tr className="border-b border-gray-100 bg-gray-50/60 text-xs font-bold uppercase tracking-wider text-gray-500">
                                            <th className="px-5 py-3.5">Fecha</th>
                                            <th className="px-5 py-3.5 text-right">Efectivo</th>
                                            <th className="px-5 py-3.5 text-right">Yape / Digital</th>
                                            <th className="px-5 py-3.5 text-right">Gastos</th>
                                            <th className="px-5 py-3.5 text-right">Neto diario</th>
                                            <th className="px-5 py-3.5 text-center">Detalle</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-sm">
                                        {completeDatos.map((d: any) => {
                                            const gastosDia = (data.egresos_detalle || []).filter((e) => {
                                                const eg = new Date(e.created_at);
                                                return formatDateLocal(eg) === d.fecha;
                                            });
                                            return (
                                                <tr key={d.fecha} className="hover:bg-emerald-50/40 transition-colors">
                                                    <td className="px-5 py-3.5 font-bold text-emerald-950 capitalize">
                                                        {new Date(d.fecha + 'T00:00:00').toLocaleDateString('es-PE', {
                                                            weekday: 'short',
                                                            day: '2-digit',
                                                            month: 'short',
                                                        })}
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right font-bold text-emerald-700 tabular-nums">+{soles(d.efectivo)}</td>
                                                    <td className="px-5 py-3.5 text-right font-bold text-violet-700 tabular-nums">+{soles(d.yape)}</td>
                                                    <td className="px-5 py-3.5 text-right font-bold text-rose-600 tabular-nums">−{soles(d.gastos)}</td>
                                                    <td className="px-5 py-3.5 text-right font-black text-emerald-950 tabular-nums">{soles(d.neto)}</td>
                                                    <td className="px-5 py-3.5 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedDayExpenses(gastosDia);
                                                                setSelectedDayLabel(d.fecha);
                                                                setShowExpensesModal(true);
                                                            }}
                                                            className={cx(
                                                                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all active:scale-95',
                                                                gastosDia.length > 0
                                                                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                                                    : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50',
                                                            )}
                                                        >
                                                            <Eye size={13} />
                                                            {gastosDia.length > 0 ? `Ver gastos (${gastosDia.length})` : 'Sin gastos'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        <tr className="bg-emerald-50/70 border-t-2 border-emerald-200 text-sm">
                                            <td className="px-5 py-4 font-black text-emerald-950">TOTAL DEL PERIODO</td>
                                            <td className="px-5 py-4 text-right font-black text-emerald-700 tabular-nums">{soles(totEf)}</td>
                                            <td className="px-5 py-4 text-right font-black text-violet-700 tabular-nums">{soles(totYa)}</td>
                                            <td className="px-5 py-4 text-right font-black text-rose-600 tabular-nums">−{soles(totGas)}</td>
                                            <td className="px-5 py-4 text-right font-black text-emerald-950 tabular-nums">{soles(totNet)}</td>
                                            <td />
                                        </tr>
                                    </tbody>
                                </>
                            )}
                        </table>
                    ) : (
                        <div className="py-12 text-center text-sm font-medium text-gray-400">
                            Sin registros de auditoría en este periodo
                        </div>
                    )}
                </div>
            </div>

            {/* Tablas inferiores: cobros recientes y egresos recientes */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-3xl border border-emerald-100 bg-white shadow-sm overflow-hidden flex flex-col">
                    <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/40 px-6 py-4">
                        <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                            <TrendingUp size={18} className="text-emerald-600" />
                            Últimos ingresos registrados
                        </h3>
                        <Insignia tono="crear" tamano="sm">{data.pagos_dia?.length ?? 0}</Insignia>
                    </div>
                    <div className="overflow-y-auto custom-scrollbar max-h-80">
                        <table className="w-full text-left">
                            <thead className="sticky top-0 z-10 border-b border-gray-100 bg-white text-xs font-bold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th className="px-5 py-3">Hora</th>
                                    <th className="px-5 py-3">Concepto</th>
                                    <th className="px-5 py-3">Método</th>
                                    <th className="px-5 py-3 text-right">Monto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-sm">
                                {data.pagos_dia && data.pagos_dia.length > 0 ? (
                                    data.pagos_dia.map((p, i) => {
                                        const m = (p.metodo || '').toLowerCase();
                                        const tonoMetodo = m === 'efectivo' ? 'crear' : m === 'yape' ? 'historial' : 'stock';
                                        return (
                                            <tr key={i} className="hover:bg-emerald-50/30 transition-colors">
                                                <td className="px-5 py-3 text-xs font-semibold text-gray-500 tabular-nums">{p.hora}</td>
                                                <td className="px-5 py-3 font-bold text-emerald-950">{p.cliente || 'Ticket libre'}</td>
                                                <td className="px-5 py-3">
                                                    <Insignia tono={tonoMetodo} tamano="sm">{p.metodo}</Insignia>
                                                </td>
                                                <td className="px-5 py-3 text-right font-black text-emerald-700 tabular-nums">+{soles(p.monto)}</td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={4} className="p-10 text-center text-sm font-medium text-gray-400">
                                            Sin cobros registrados en este periodo
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="rounded-3xl border border-emerald-100 bg-white shadow-sm overflow-hidden flex flex-col">
                    <div className="flex items-center justify-between border-b border-emerald-100 bg-rose-50/40 px-6 py-4">
                        <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                            <TrendingDown size={18} className="text-rose-600" />
                            Últimos flujos de salida
                        </h3>
                        <Insignia tono="eliminar" tamano="sm">{data.egresos_detalle?.length ?? 0}</Insignia>
                    </div>
                    <div className="overflow-y-auto custom-scrollbar max-h-80">
                        <table className="w-full text-left">
                            <thead className="sticky top-0 z-10 border-b border-gray-100 bg-white text-xs font-bold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th className="px-5 py-3">Fecha</th>
                                    <th className="px-5 py-3">Descripción</th>
                                    <th className="px-5 py-3 text-right">Monto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-sm">
                                {data.egresos_detalle && data.egresos_detalle.length > 0 ? (
                                    data.egresos_detalle.slice(0, 10).map((e, i) => (
                                        <tr key={i} className="hover:bg-rose-50/30 transition-colors">
                                            <td className="px-5 py-3 text-xs font-semibold text-gray-500 tabular-nums">
                                                {new Date(e.created_at).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' })}
                                            </td>
                                            <td className="px-5 py-3 font-bold text-emerald-950">{e.descripcion}</td>
                                            <td className="px-5 py-3 text-right font-black text-rose-600 tabular-nums">−{soles(e.monto)}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={3} className="p-10 text-center text-sm font-medium text-gray-400">
                                            Sin egresos registrados en este periodo
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Modal de opciones de impresión / PDF */}
            <Modal
                abierto={showPrintOptions}
                onCerrar={() => setShowPrintOptions(false)}
                ancho="sm"
                tono="stock"
                icono={printAction === 'print80' ? <Printer size={20} /> : <FileText size={20} />}
                titulo={printAction === 'print80' ? 'Imprimir ticket 80 mm' : 'Exportar PDF A4'}
                subtitulo="Elige qué secciones incluir"
                pie={
                    <>
                        <Boton tono="neutro" variante="suave" onClick={() => setShowPrintOptions(false)}>
                            Cancelar
                        </Boton>
                        <Boton
                            tono="stock"
                            icono={printAction === 'print80' ? <Printer size={15} /> : <FileText size={15} />}
                            onClick={confirmPrint}
                        >
                            {printAction === 'print80' ? 'Imprimir' : 'Descargar PDF'}
                        </Boton>
                    </>
                }
            >
                <div className="space-y-2">
                    {REPORT_SECTION_LABELS.map(({ key, label, sub }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => togglePrintSection(key)}
                            aria-pressed={printSections[key]}
                            className={cx(
                                'flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-all active:scale-[0.98]',
                                printSections[key]
                                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                                    : 'border-gray-200 bg-white text-gray-600 hover:border-sky-200 hover:bg-sky-50/30',
                            )}
                        >
                            {printSections[key]
                                ? <CheckSquare size={18} className="mt-0.5 shrink-0 text-sky-600" />
                                : <Square size={18} className="mt-0.5 shrink-0 text-gray-300" />}
                            <span>
                                <span className="block text-sm font-bold">{label}</span>
                                {sub && <span className="block text-xs font-medium text-gray-500 mt-0.5">{sub}</span>}
                            </span>
                        </button>
                    ))}
                </div>
            </Modal>

            {/* Modal de auditoría */}
            <Modal
                abierto={showAuditModal}
                onCerrar={() => setShowAuditModal(false)}
                ancho="xl"
                tono="stock"
                icono={<Activity size={20} />}
                titulo={data.desglose_auditoria?.tipo === 'turnos' ? 'Auditoría de turnos de caja' : 'Cuadro diario de caja'}
                subtitulo={`Periodo: ${getPeriodoLabel()}`}
                pie={
                    <Boton tono="neutro" variante="suave" onClick={() => setShowAuditModal(false)}>
                        Cerrar
                    </Boton>
                }
            >
                {((data.desglose_auditoria?.tipo === 'turnos' ? data.desglose_auditoria?.datos : completeDatos) || []).length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            {data.desglose_auditoria?.tipo === 'turnos' ? (
                                <>
                                    <thead>
                                        <tr className="border-b border-gray-100 text-xs font-bold uppercase tracking-wider text-gray-500">
                                            <th className="pb-3">Turno</th>
                                            <th className="pb-3">Cajero</th>
                                            <th className="pb-3">Horario</th>
                                            <th className="pb-3 text-right">Inicial</th>
                                            <th className="pb-3 text-right">Efectivo</th>
                                            <th className="pb-3 text-right">Yape</th>
                                            <th className="pb-3 text-right">Gastos</th>
                                            <th className="pb-3 text-right">Diferencia</th>
                                            <th className="pb-3 text-center">Estado</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {data.desglose_auditoria.datos.map((t: any) => (
                                            <tr key={t.id} className="hover:bg-emerald-50/30">
                                                <td className="py-3 font-black text-sky-700 tabular-nums">#{t.id}</td>
                                                <td className="py-3 font-bold text-emerald-950">{t.cajero}</td>
                                                <td className="py-3 text-xs text-gray-500 tabular-nums">
                                                    {new Date(t.apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    {' → '}
                                                    {t.cierre ? new Date(t.cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Activo'}
                                                </td>
                                                <td className="py-3 text-right tabular-nums">{soles(t.monto_inicial)}</td>
                                                <td className="py-3 text-right font-bold text-emerald-700 tabular-nums">+{soles(t.ventas_efectivo)}</td>
                                                <td className="py-3 text-right font-bold text-violet-700 tabular-nums">+{soles(t.ventas_digital)}</td>
                                                <td className="py-3 text-right font-bold text-rose-600 tabular-nums">−{soles(t.egresos)}</td>
                                                <td className="py-3 text-right font-bold tabular-nums">
                                                    {t.diferencia !== null ? soles(t.diferencia) : '—'}
                                                </td>
                                                <td className="py-3 text-center">
                                                    <Insignia tono={t.estado === 'abierta' ? 'crear' : 'neutro'} tamano="sm">{t.estado}</Insignia>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </>
                            ) : (
                                <>
                                    <thead>
                                        <tr className="border-b border-gray-100 text-xs font-bold uppercase tracking-wider text-gray-500">
                                            <th className="pb-3">Fecha</th>
                                            <th className="pb-3 text-right">Efectivo</th>
                                            <th className="pb-3 text-right">Yape</th>
                                            <th className="pb-3 text-right">Gastos</th>
                                            <th className="pb-3 text-right">Neto</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {completeDatos.map((d: any) => (
                                            <tr key={d.fecha} className="hover:bg-emerald-50/30">
                                                <td className="py-3 font-bold text-emerald-950 capitalize">
                                                    {new Date(d.fecha + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: 'short' })}
                                                </td>
                                                <td className="py-3 text-right font-bold text-emerald-700 tabular-nums">+{soles(d.efectivo)}</td>
                                                <td className="py-3 text-right font-bold text-violet-700 tabular-nums">+{soles(d.yape)}</td>
                                                <td className="py-3 text-right font-bold text-rose-600 tabular-nums">−{soles(d.gastos)}</td>
                                                <td className="py-3 text-right font-black text-emerald-950 tabular-nums">{soles(d.neto)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </>
                            )}
                        </table>
                    </div>
                ) : (
                    <div className="py-12 text-center text-sm font-medium text-gray-400">
                        Sin movimientos para auditar en este periodo
                    </div>
                )}
            </Modal>

            {/* Modal de gastos del día */}
            <Modal
                abierto={showExpensesModal}
                onCerrar={() => setShowExpensesModal(false)}
                ancho="md"
                tono="eliminar"
                icono={<TrendingDown size={20} />}
                titulo="Gastos del día"
                subtitulo={
                    selectedDayLabel
                        ? new Date(selectedDayLabel + 'T00:00:00').toLocaleDateString('es-PE', {
                              weekday: 'long',
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                          })
                        : ''
                }
                pie={
                    <div className="flex w-full items-center justify-between gap-3">
                        <span className="text-sm font-bold text-rose-700 tabular-nums">
                            Total del día: −{soles(totalGastosDiaModal)}
                        </span>
                        <Boton tono="neutro" variante="suave" onClick={() => setShowExpensesModal(false)}>
                            Cerrar
                        </Boton>
                    </div>
                }
            >
                {selectedDayExpenses.length > 0 ? (
                    <div className="space-y-3">
                        {selectedDayExpenses.map((e, idx) => (
                            <div
                                key={idx}
                                className="flex items-center justify-between gap-4 rounded-2xl border border-rose-100 bg-rose-50/40 px-4 py-3"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-emerald-950">{e.descripcion}</p>
                                    <p className="text-xs font-semibold text-gray-500 mt-0.5 tabular-nums">
                                        {new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                </div>
                                <p className="shrink-0 text-base font-black text-rose-600 tabular-nums">
                                    −{soles(e.monto)}
                                </p>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="py-10 text-center text-sm font-medium text-gray-400">
                        No se registraron gastos en esta fecha
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default ReportesModulo;
