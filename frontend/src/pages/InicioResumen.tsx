import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { format, subDays } from 'date-fns';
import { BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { BarChart3, Package, ReceiptText, Users, Wallet } from 'lucide-react';
import api from '../api/axios.config';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useTemaGrafico } from '../theme/useTemaGrafico';
import { formatCurrency } from '../utils/exportUtils';

export function InicioResumen({ metrics, nombre }: { metrics: Record<string, any>; nombre?: string }) {
    const g = useTemaGrafico();
    const navigate = useNavigate();
    const hoy = format(new Date(), 'yyyy-MM-dd');
    const inicio = format(subDays(new Date(), 13), 'yyyy-MM-dd');
    const mes = hoy.slice(0, 7) + '-01';
    const desde = inicio < mes ? inicio : mes;
    const { data: ventas, isLoading, isError } = useQuery({
        queryKey: ['inicio-ventas', desde, hoy],
        queryFn: async ({ signal }) => (await api.get('/dashboard/ventas', { params: { inicio: desde, fin: hoy }, signal })).data.data as any[],
        refetchInterval: 30000,
    });
    const { data: graficos, isLoading: graficosLoading, isError: graficosError } = useQuery({
        queryKey: ['inicio-graficos', hoy],
        queryFn: async ({ signal }) => (await api.get('/dashboard/graficos', { signal })).data.data as { productos: any[]; horas: Array<{ hora: number; total: number }> },
        refetchInterval: 60000,
    });
    const filas = ventas ?? [];
    const dias = Array.from({ length: 14 }, (_, i) => {
        const fecha = format(subDays(new Date(), 13 - i), 'yyyy-MM-dd');
        return { fecha, etiqueta: fecha.slice(8), total: Number(filas.find((f: any) => f.fecha === fecha)?.total_ventas ?? 0) };
    });
    const hoyFila = filas.find((f: any) => f.fecha === hoy);
    const totalHoy = Number(hoyFila?.total_ventas ?? 0);
    const ventasMes = filas.filter((f: any) => String(f.fecha).startsWith(hoy.slice(0, 7))).reduce((sum: number, f: any) => sum + Number(f.total_ventas || 0), 0);
    const pagos = [['Efectivo', 'total_efectivo'], ['Yape', 'total_yape'], ['Plin', 'total_plin'], ['Transferencia', 'total_transferencia'], ['Tarjeta', 'total_tarjeta']].map(([name, key]) => ({ name, value: Number(hoyFila?.[key] || 0) })).filter(p => p.value > 0);
    const horas = Array.from({ length: 24 }, (_, hora) => ({ hora: String(hora).padStart(2, '0') + ':00', total: Number(graficos?.horas.find(h => Number(h.hora) === hora)?.total ?? 0) }));
    const productos = (graficos?.productos ?? []).slice(0, 5);
    const stock = metrics.productos_stock_bajo ?? [];
    const hora = new Date().getHours();
    const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
    const fecha = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    const efectivo = metrics?.caja_abierta && metrics?.ingresos_hoy?.efectivo !== undefined
        ? Number(metrics.ingresos_hoy.efectivo)
        : Number(hoyFila?.total_efectivo || metrics?.ingresos_hoy?.efectivo || 0);
    const yape = metrics?.caja_abierta && metrics?.ingresos_hoy?.yape !== undefined
        ? Number(metrics.ingresos_hoy.yape)
        : Number(hoyFila?.total_yape || metrics?.ingresos_hoy?.yape || 0);
    const totalRendir = efectivo + yape;

    const indicadores = [
        { label: 'Comprobantes de hoy', valor: formatCurrency(totalHoy), nota: String(Number(hoyFila?.total_transacciones || 0)) + ' comprobantes de hoy', icono: ReceiptText, destacado: true, report: true, tendencia: true, ruta: '/ingresos/historial' },
        { label: 'Personas dentro', valor: String(metrics.personas_dentro || 0), nota: String(metrics.cuentas_activas || 0) + (Number(metrics.cuentas_activas) === 1 ? ' cuenta activa' : ' cuentas activas'), icono: Users, ruta: '/ingresos' },
        { label: 'Comprobantes del mes', valor: formatCurrency(ventasMes), nota: 'Desde el primer día del mes', icono: BarChart3, report: true, tendencia: true, ruta: '/reportes' },
        { label: 'En caja para rendir', valor: formatCurrency(totalRendir), nota: `Efectivo ${formatCurrency(efectivo)} · Yape ${formatCurrency(yape)}`, icono: Wallet, report: true, tendencia: false, ruta: '/caja' },
    ];
    const tooltip = { backgroundColor: g.tooltipFondo, borderColor: g.tooltipBorde, color: g.tooltipTexto, borderRadius: 'var(--radius-card)' };
    const vacio = (mensaje: string, cargando = isLoading, error = isError) => <div className="flex min-h-48 items-center justify-center text-center text-sm text-sauna-ink-muted">{cargando ? 'Cargando información…' : error ? 'No se pudieron cargar los reportes.' : mensaje}</div>;
    return <div className="space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-4">
            <div><h1 className="text-2xl font-bold tracking-tight text-sauna-ink">{saludo}{nombre ? ', ' + nombre.split(' ')[0] : ''}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-sauna-ink-secondary"><span className="first-letter:uppercase">{fecha}</span><span className={metrics.caja_abierta ? 'font-semibold text-sauna-green' : 'font-semibold text-sauna-warning'}>● {metrics.caja_abierta ? 'Caja abierta' : 'Caja cerrada'}</span></p></div>
            <div className="flex flex-wrap gap-2">{[[Users, 'Nueva entrada', '/ingresos/nuevo', 'bg-sauna-green-soft text-sauna-green border-sauna-green/40'], [Wallet, 'Caja', '/caja', 'bg-sauna-gold/20 text-sauna-gold-ink border-sauna-gold-ink/40'], [Package, 'Productos', '/productos', 'bg-sauna-accent-soft text-sauna-accent border-sauna-accent/40'], [BarChart3, 'Reportes', '/reportes', 'bg-sauna-info-soft text-sauna-info border-sauna-info/40']].map(([Icon, label, path, tono]: any) => <Button key={path} variant="secondary" className={tono} onClick={() => navigate(path)} icon={<Icon className="h-4 w-4" />}>{label}</Button>)}</div>
        </section>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores de operación">{indicadores.map(({ label, valor, nota, icono: Icon, destacado, report, tendencia, ruta }, idx) => <div key={label} data-destacado={destacado ? "true" : undefined} onClick={() => ruta && navigate(ruta)} style={{ animationDelay: `${idx * 60}ms` }} className={'animar-subir group relative overflow-hidden rounded-card border p-4 cursor-pointer transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-lg ' + (destacado ? 'border-sauna-green bg-sauna-green text-sauna-on-accent hover:border-sauna-green-hover hover:shadow-sauna-green/25' : 'border-sauna-border bg-sauna-surface text-sauna-ink hover:border-sauna-green/50 hover:shadow-black/5')}><Icon aria-hidden="true" className="absolute -bottom-3 -right-2 h-24 w-24 opacity-10 transition-all duration-300 ease-out group-hover:scale-110 group-hover:opacity-20 pointer-events-none" /><div className="relative flex items-center gap-2 text-sm font-semibold"><span className={'rounded-lg p-2 transition-transform duration-200 ease-out group-hover:scale-110 ' + (destacado ? 'bg-white/20' : 'bg-sauna-green-soft text-sauna-green')}><Icon className="h-4 w-4" /></span>{label}</div><p className="cifras relative mt-3 text-2xl font-bold">{report && isLoading ? '…' : report && isError ? '—' : valor}</p><p className={'relative mt-1 text-sm ' + (destacado ? 'text-sauna-on-accent/90' : 'text-sauna-ink-muted')}>{report && isError ? 'Reporte no disponible' : nota}</p>{tendencia && !isLoading && !isError && dias.some(d => d.total) && <div className={`relative mt-2 h-6 ${destacado ? '[&_svg.recharts-surface]:stroke-white [&_svg.recharts-surface_path]:!stroke-white [&_svg.recharts-surface_.recharts-area-area]:!fill-white [&_svg.recharts-surface_.recharts-area-area]:!opacity-25' : ''}`} aria-label="Tendencia de ventas de los últimos 14 días"><ResponsiveContainer width="100%" height="100%"><AreaChart data={dias}><Area dataKey="total" stroke={destacado ? '#ffffff' : g.serie} fill={destacado ? '#ffffff' : g.serie} fillOpacity={destacado ? 0.25 : 0.12} strokeWidth={2} /></AreaChart></ResponsiveContainer></div>}</div>)}</section>
        <div className="grid gap-4 lg:grid-cols-3"><Card className="lg:col-span-2"><h2 className="font-bold text-sauna-ink">Comprobantes de los últimos 14 días</h2><p className="mt-1 text-sm text-sauna-ink-muted">Comprobantes por fecha de emisión; la sesión de caja puede abarcar varios días.</p>{isLoading || isError || !dias.some(d => d.total) ? vacio('No hay comprobantes registrados en los últimos 14 días.') : <div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={dias}><CartesianGrid vertical={false} stroke={g.rejilla} strokeDasharray="3 3" /><XAxis dataKey="etiqueta" tick={{ fill: g.eje, fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: g.eje, fontSize: 11 }} axisLine={false} tickLine={false} width={55} /><Tooltip contentStyle={tooltip} formatter={(v: any) => [formatCurrency(Number(v)), 'Ventas']} /><Bar dataKey="total" fill={g.serie} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>}{!isLoading && !isError && <details className="mt-3 text-sm text-sauna-ink-secondary"><summary className="cursor-pointer font-semibold">Ver tabla</summary><div className="mt-2 overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Fecha</th><th className="text-right">Ventas</th></tr></thead><tbody>{dias.map(d => <tr key={d.fecha}><td>{d.fecha}</td><td className="text-right">{formatCurrency(d.total)}</td></tr>)}</tbody></table></div></details>}</Card>
            <Card><h2 className="font-bold text-sauna-ink">Cómo pagaron hoy</h2><p className="mt-1 text-sm text-sauna-ink-muted">Importes por medio de pago</p>{isLoading || isError || !pagos.length ? vacio('Aquí aparecerán los medios de pago del día.') : <><div className="h-44"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pagos} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72}>{pagos.map((p, i) => <Cell key={p.name} fill={g.categorica[i % g.categorica.length]} />)}</Pie><Tooltip contentStyle={tooltip} formatter={(v: any) => formatCurrency(Number(v))} /></PieChart></ResponsiveContainer></div><ul className="space-y-2 text-sm">{pagos.map((p, i) => <li key={p.name} className="flex justify-between gap-2"><span className="flex items-center gap-2 text-sauna-ink-secondary"><span className="h-2 w-2 rounded-full" style={{ background: g.categorica[i % g.categorica.length] }} />{p.name}</span><strong className="text-sauna-ink">{formatCurrency(p.value)}</strong></li>)}</ul></>}</Card></div>
        <div className="grid gap-4 lg:grid-cols-3"><Card className="lg:col-span-2"><h2 className="font-bold text-sauna-ink">Comprobantes de hoy por hora</h2><p className="mt-1 text-sm text-sauna-ink-muted">Identifica las horas de mayor movimiento</p>{graficosLoading || graficosError || !horas.some(h => h.total) ? vacio('Los comprobantes del día aparecerán aquí por hora.', graficosLoading, graficosError) : <div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><AreaChart data={horas}><CartesianGrid vertical={false} stroke={g.rejilla} strokeDasharray="3 3" /><XAxis dataKey="hora" interval={3} tick={{ fill: g.eje, fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: g.eje, fontSize: 11 }} axisLine={false} tickLine={false} width={55} /><Tooltip contentStyle={tooltip} formatter={(v: any) => [formatCurrency(Number(v)), 'Ventas']} /><Area dataKey="total" stroke={g.serie} fill={g.serie} fillOpacity={0.15} /></AreaChart></ResponsiveContainer></div>}{!graficosLoading && !graficosError && <details className="mt-3 text-sm text-sauna-ink-secondary"><summary className="cursor-pointer font-semibold">Ver tabla</summary><div className="mt-2 max-h-48 overflow-auto"><table className="w-full text-left"><thead><tr><th>Hora</th><th className="text-right">Ventas</th></tr></thead><tbody>{horas.map(h => <tr key={h.hora}><td>{h.hora}</td><td className="text-right">{formatCurrency(h.total)}</td></tr>)}</tbody></table></div></details>}</Card>
            <Card><h2 className="font-bold text-sauna-ink">Ahora mismo</h2><div className="mt-4 divide-y divide-sauna-border">{[[String(metrics.personas_dentro || 0) + (Number(metrics.personas_dentro) === 1 ? ' persona dentro' : ' personas dentro'), String(metrics.servicios_activos || 0) + ' servicios activos', '/ingresos'], [metrics.caja_abierta ? 'Caja abierta' : 'Caja cerrada', 'Ver estado de caja', '/caja'], [String(metrics.alertas_stock || 0) + ' productos con stock bajo', 'Revisar inventario', '/productos'], ['Ventas y comprobantes', 'Consultar movimientos', '/ingresos/historial']].map(([titulo, detalle, ruta]) => <button key={ruta} onClick={() => navigate(ruta)} className="flex w-full flex-col gap-1 py-3 text-left hover:text-sauna-green focus-visible:outline-2 focus-visible:outline-sauna-green"><span className="text-sm font-semibold">{titulo} →</span><span className="text-sm text-sauna-ink-muted">{detalle}</span></button>)}</div></Card></div>
        <div className="grid gap-4 lg:grid-cols-3"><Card className="lg:col-span-2"><h2 className="font-bold text-sauna-ink">Lo más vendido hoy</h2><p className="mt-1 text-sm text-sauna-ink-muted">Productos registrados en comprobantes de hoy</p>{graficosLoading || graficosError || !productos.length ? vacio('Aquí aparecerán los productos más vendidos.', graficosLoading, graficosError) : <ul className="mt-4 space-y-3">{productos.map((p: any) => <li key={p.nombre} className="flex justify-between gap-3 border-b border-sauna-border pb-3 text-sm last:border-0"><span className="font-semibold text-sauna-ink">{p.nombre}</span><span className="text-sauna-ink-secondary">{p.cantidad_vendida} unidades · {formatCurrency(Number(p.total_generado))}</span></li>)}</ul>}</Card>
            <Card><h2 className="font-bold text-sauna-ink">Por reponer</h2>{stock.length ? <ul className="mt-4 space-y-3">{stock.slice(0, 6).map((p: any) => <li key={p.id} className="flex justify-between gap-3 text-sm"><span className="text-sauna-ink">{p.nombre}</span><span className="whitespace-nowrap font-semibold text-sauna-warning">{p.stock} disp.</span></li>)}</ul> : <p className="mt-4 text-sm text-sauna-ink-muted">No hay productos por debajo de su stock mínimo.</p>}<Button variant="ghost" className="mt-4 self-start" onClick={() => navigate('/productos')}>Ver productos →</Button></Card></div>
    </div>;
}
