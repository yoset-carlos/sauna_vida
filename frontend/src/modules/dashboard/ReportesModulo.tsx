import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import {
    TrendingUp, TrendingDown, DollarSign, Users, Download, ShoppingBag, PieChart as PieChartIcon
} from 'lucide-react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, Area, AreaChart
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import InventoryDetailedReport from './InventoryDetailedReport';

interface ReportData {
    caja_info: { id: number; monto_inicial: number; };
    pagos_metodo: { medio_pago: string, total: string }[];
    flujo_caja: { tipo: string, total: string }[];
    visitas_resumen: { adultos: string | number; ninos: string | number; total_visitas: number; };
    egresos_detalle: { descripcion: string; monto: string | number; created_at: string; }[];
    consumos_resumen: { item: string, total_cantidad: string, total_monto: string }[];
    pagos_dia?: { hora: string; cliente: string; metodo: string; monto: number; }[];
    ventas_total: number;
    egresos_total: number;
    balance_actual: number;
}

const COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];

const ReportesModulo = () => {
    const [data, setData] = useState<ReportData | null>(null);
    const [inventoryData, setInventoryData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [periodo, setPeriodo] = useState<'SESIÓN' | 'HOY' | 'AYER' | 'ESTA SEMANA'>('SESIÓN');
    const [showDetailedReport, setShowDetailedReport] = useState(false);

    const fetchReport = async () => {
        setLoading(true);
        try {
            let start = new Date();
            let end = new Date();
            
            if (periodo === 'AYER') {
                start.setDate(start.getDate() - 1);
                end.setDate(end.getDate() - 1);
            } else if (periodo === 'ESTA SEMANA') {
                const day = start.getDay();
                start.setDate(start.getDate() - day + (day === 0 ? -6 : 1));
            }
            
            const startDate = start.toISOString().split('T')[0];
            const endDate = end.toISOString().split('T')[0];

            const boxUrl = periodo === 'SESIÓN' ? '/reportes/sesion' : `/reporte/rango?desde=${startDate}&hasta=${endDate}`;
            const boxRes = await api.get(boxUrl);
            setData(boxRes.data);

            const invRes = await api.get(`/reporte/inventario?desde=${startDate}&hasta=${endDate}`);
            setInventoryData(invRes.data);

        } catch (error) {
            console.error('Error al cargar reportes:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReport();
    }, [periodo]);

    const exportCajaPDF = () => {
        if (!data) return;
        const doc = new jsPDF();
        autoTable(doc, {
            startY: 20, head: [['Concepto', 'Total (S/)']],
            body: [
                ['Ingresos Generados', `S/ ${(data.ventas_total || 0).toFixed(2)}`],
                ['Gastos Operativos', `S/ ${(data.egresos_total || 0).toFixed(2)}`],
                ['Balance Neto', `S/ ${(data.balance_actual || 0).toFixed(2)}`]
            ],
            theme: 'striped', headStyles: { fillColor: [14, 165, 233] as any }
        });
        doc.text('Resumen Financiero', 14, 15);
        doc.save(`Reporte_Caja.pdf`);
    };

    if (showDetailedReport && inventoryData) {
        return <InventoryDetailedReport data={inventoryData} onBack={() => setShowDetailedReport(false)} exportToPDF={() => {}} />;
    }

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-20">
                <div className="w-12 h-12 border-4 border-gray-200 border-t-sky-500 rounded-full animate-spin"></div>
                <p className="mt-4 text-sm font-bold text-gray-500 uppercase tracking-widest">Cargando Estadísticas...</p>
            </div>
        );
    }

    if (!data) return null;

    // Preparar gráficos
    const topConsumos = [...(data.consumos_resumen || [])]
        .sort((a, b) => Number(b.total_cantidad) - Number(a.total_cantidad))
        .slice(0, 5)
        .map(c => ({
            name: c.item.length > 20 ? c.item.substring(0, 20) + '...' : c.item,
            Cantidad: Number(c.total_cantidad)
        }));

    const pagosMetodo = data.pagos_metodo?.map(m => ({
        name: m.medio_pago.toUpperCase(),
        value: Number(m.total)
    })) || [];

    return (
        <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            {/* Header y Filtros */}
            <div className="flex flex-col lg:flex-row items-center justify-between gap-4 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                <div>
                    <h1 className="text-2xl font-black text-slate-800 tracking-tight">Dashboard Estadístico</h1>
                    <p className="text-sm font-medium text-slate-500">Métricas y rendimiento financiero en tiempo real</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                    {['SESIÓN', 'HOY', 'AYER', 'ESTA SEMANA'].map(p => (
                        <button
                            key={p} onClick={() => setPeriodo(p as any)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border ${
                                periodo === p ? 'bg-sky-50 text-sky-600 border-sky-200 shadow-sm' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                            }`}
                        >
                            {p}
                        </button>
                    ))}
                    <div className="w-px h-8 bg-gray-200 mx-2"></div>
                    <button onClick={exportCajaPDF} className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors border border-emerald-100" title="Exportar PDF Caja">
                        <Download size={18} />
                    </button>
                    <button onClick={() => setShowDetailedReport(true)} className="p-2.5 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors border border-amber-100" title="Detalle Inventario">
                        <ShoppingBag size={18} />
                    </button>
                </div>
            </div>

            {/* KPIs Principales */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-sky-50 text-sky-500 rounded-2xl flex items-center justify-center border border-sky-100"><TrendingUp size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Ingresos Totales</p>
                            <p className="text-2xl font-black text-slate-800 tracking-tighter">S/ {(data.ventas_total || 0).toFixed(2)}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100"><TrendingDown size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Egresos / Gastos</p>
                            <p className="text-2xl font-black text-slate-800 tracking-tighter">S/ {(data.egresos_total || 0).toFixed(2)}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-emerald-50 text-emerald-500 rounded-2xl flex items-center justify-center border border-emerald-100"><DollarSign size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Balance Neto</p>
                            <p className="text-2xl font-black text-slate-800 tracking-tighter">S/ {(data.balance_actual || 0).toFixed(2)}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-indigo-50 text-indigo-500 rounded-2xl flex items-center justify-center border border-indigo-100"><Users size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Visitas Totales</p>
                            <p className="text-2xl font-black text-slate-800 tracking-tighter">{data.visitas_resumen?.total_visitas || 0}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Gráficos Recharts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Gráfico de Líneas: Tops */}
                <div className="lg:col-span-2 bg-white p-6 rounded-[2.5rem] border border-gray-100 shadow-sm">
                    <h3 className="text-sm font-black text-slate-700 mb-6 flex items-center gap-2 uppercase tracking-wide">
                        <ShoppingBag size={18} className="text-sky-500" />
                        Top 5 Productos y Servicios Demandados
                    </h3>
                    <div className="h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={topConsumos} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
                                <defs>
                                    <linearGradient id="colorCantidad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                                <RechartsTooltip
                                    contentStyle={{ borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)', fontWeight: 'bold', fontSize: '13px' }}
                                />
                                <Area type="monotone" dataKey="Cantidad" stroke="#0ea5e9" fill="url(#colorCantidad)" strokeWidth={3} dot={{ r: 6, fill: '#0ea5e9', stroke: '#fff', strokeWidth: 3 }} activeDot={{ r: 8, stroke: '#0ea5e9', strokeWidth: 2 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Gráfico Circular: Medios de Pago */}
                <div className="bg-white p-6 rounded-[2.5rem] border border-gray-100 shadow-sm flex flex-col">
                    <h3 className="text-sm font-black text-slate-700 mb-2 flex items-center gap-2 uppercase tracking-wide">
                        <PieChartIcon size={18} className="text-emerald-500" />
                        Distribución de Pagos
                    </h3>
                    <div className="flex-1 min-h-[250px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={pagosMetodo.length > 0 ? pagosMetodo : [{name: 'Sin Pagos', value: 1}]}
                                    cx="50%" cy="50%"
                                    innerRadius={70} outerRadius={90}
                                    paddingAngle={5}
                                    dataKey="value"
                                    stroke="none"
                                >
                                    {pagosMetodo.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                    {pagosMetodo.length === 0 && <Cell fill="#f1f5f9" />}
                                </Pie>
                                <RechartsTooltip contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.1)' }} />
                                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold', color: '#64748b' }} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Tablas Inferiores */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Ingresos Recientes */}
                <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                    <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                        <h3 className="text-sm font-black text-slate-700 flex items-center gap-2 uppercase tracking-wide">
                            <TrendingUp size={16} className="text-emerald-500" />
                            Últimos Ingresos Registrados
                        </h3>
                    </div>
                    <div className="p-0 overflow-y-auto custom-scrollbar max-h-72">
                        <table className="w-full text-left">
                            <thead className="bg-white sticky top-0 border-b border-gray-100 z-10 text-[10px] font-black uppercase tracking-widest text-gray-400">
                                <tr><th className="px-5 py-4">Hora</th><th className="px-5 py-4">Concepto</th><th className="px-5 py-4">Método</th><th className="px-5 py-4 text-right">Monto</th></tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {data.pagos_dia && data.pagos_dia.length > 0 ? (
                                    data.pagos_dia.map((p, i) => (
                                        <tr key={i} className="hover:bg-gray-50 transition-colors">
                                            <td className="px-5 py-3.5 text-xs font-bold text-gray-400 tabular-nums">{p.hora}</td>
                                            <td className="px-5 py-3.5 text-sm font-bold text-slate-700">{p.cliente || 'Ticket Libre'}</td>
                                            <td className="px-5 py-3.5"><span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg ${p.metodo === 'efectivo' ? 'bg-emerald-50 text-emerald-600' : p.metodo === 'yape' ? 'bg-violet-50 text-violet-600' : 'bg-amber-50 text-amber-600'}`}>{p.metodo}</span></td>
                                            <td className="px-5 py-3.5 font-black text-emerald-600 text-right tabular-nums">+S/ {p.monto.toFixed(2)}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr><td colSpan={4} className="p-10 text-center font-bold uppercase tracking-widest text-gray-300 text-xs">Sin registros recientes</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Egresos Recientes */}
                <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                    <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                        <h3 className="text-sm font-black text-slate-700 flex items-center gap-2 uppercase tracking-wide">
                            <TrendingDown size={16} className="text-rose-500" />
                            Últimos Flujos de Salida
                        </h3>
                    </div>
                    <div className="p-0 overflow-y-auto custom-scrollbar max-h-72">
                        <table className="w-full text-left">
                            <thead className="bg-white sticky top-0 border-b border-gray-100 z-10 text-[10px] font-black uppercase tracking-widest text-gray-400">
                                <tr><th className="px-6 py-4">Fecha</th><th className="px-6 py-4">Descripción de Gasto</th><th className="px-6 py-4 text-right">Monto</th></tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {data.egresos_detalle && data.egresos_detalle.length > 0 ? (
                                    data.egresos_detalle.slice(0, 10).map((e, i) => (
                                        <tr key={i} className="hover:bg-gray-50 transition-colors">
                                            <td className="px-6 py-4 text-xs font-bold text-gray-400">{new Date(e.created_at).toLocaleDateString([], {day:'2-digit', month:'2-digit'})}</td>
                                            <td className="px-6 py-4 text-sm font-bold text-slate-700">{e.descripcion}</td>
                                            <td className="px-6 py-4 font-black text-rose-500 text-right">S/ {parseFloat(e.monto.toString()).toFixed(2)}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr><td colSpan={3} className="p-10 text-center font-bold uppercase tracking-widest text-gray-300 text-xs">Sin egresos registrados</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default ReportesModulo;
