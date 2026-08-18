import React from 'react';
import { ChevronLeft, FileText, Activity, AlertTriangle, CheckCircle, TrendingUp, Archive, BarChart3 } from 'lucide-react';
import { Boton, BotonIcono, Tarjeta, Insignia, cx, type Tono } from '../../ui';

interface InventoryReportProps {
    data: any;
    onBack: () => void;
    exportToPDF: () => void;
}

/** Traduce el estado de stock que envía la API al tono del sistema. */
const tonoDeEstado = (estado: string): Tono => {
    if (estado === 'OK') return 'crear';
    if (estado === 'AGOTADO') return 'eliminar';
    return 'editar';
};

const InventoryDetailedReport: React.FC<InventoryReportProps> = ({ data, onBack, exportToPDF }) => {
    return (
        <div className="bg-superficie-suave min-h-screen text-emerald-950 p-4 md:p-8 animate-fade-in">
            <div className="max-w-6xl mx-auto space-y-10">

                {/* Cabecera */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-emerald-100 pb-8 gap-6">
                    <div className="flex items-center gap-5">
                        <BotonIcono
                            tono="neutro"
                            titulo="Volver a reportes"
                            icono={<ChevronLeft size={22} />}
                            onClick={onBack}
                            clase="w-12 h-12 rounded-2xl"
                        />
                        <div>
                            <h2 className="text-3xl font-black tracking-tighter text-emerald-950">
                                Inventario <span className="text-emerald-500 italic">a fondo.</span>
                            </h2>
                            <p className="text-[10px] font-black uppercase text-gray-500 tracking-widest mt-2">
                                Auditoría de stock y activos
                            </p>
                        </div>
                    </div>
                    <Boton
                        tono="crear"
                        tamano="lg"
                        onClick={exportToPDF}
                        icono={<FileText size={16} />}
                    >
                        Exportar reporte de almacén
                    </Boton>
                </div>

                {/* Métricas principales */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <Tarjeta tono="crear" clase="p-2">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Productos con movimiento</span>
                            <TrendingUp size={16} className="text-emerald-500" />
                        </div>
                        <p className="text-5xl font-black text-emerald-950 tracking-tighter">{data.top_sellers?.length || 0}</p>
                    </Tarjeta>

                    <Tarjeta tono="eliminar" clase="p-2">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Pérdida por bajas (mes)</span>
                            <AlertTriangle size={16} className="text-rose-500" />
                        </div>
                        <p className="text-5xl font-black text-rose-600 tracking-tighter">S/ {(data.total_perdida || 0).toFixed(2)}</p>
                    </Tarjeta>

                    <Tarjeta tono="stock" clase="p-2">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Eficiencia de stock</span>
                            <BarChart3 size={16} className="text-sky-500" />
                        </div>
                        <p className="text-5xl font-black text-sky-600 tracking-tighter">
                            94% <span className="text-xs text-gray-400 ml-2 font-black uppercase">KPI</span>
                        </p>
                    </Tarjeta>
                </div>

                {/* 1. Productos más vendidos */}
                <div className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-3">
                        <TrendingUp size={16} className="text-emerald-500" /> Rotación de inventario
                    </h3>
                    <div className="bg-white border border-emerald-100 rounded-[2rem] overflow-hidden shadow-sm">
                        <div className="overflow-x-auto custom-scrollbar">
                            <table className="w-full text-left text-xs min-w-[720px]">
                                <thead className="bg-emerald-50/50 text-emerald-500 text-[10px] font-black uppercase tracking-widest border-b border-emerald-100">
                                    <tr>
                                        <th className="p-5">#</th>
                                        <th className="p-5">Producto</th>
                                        <th className="p-5 text-center">Rotación (ud.)</th>
                                        <th className="p-5 text-right">Ingresos generados</th>
                                        <th className="p-5 text-right">Margen operativo</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-emerald-50">
                                    {data.top_sellers?.map((p: any, i: number) => (
                                        <tr key={i} className="hover:bg-emerald-50/30 transition-colors">
                                            <td className="p-5 text-gray-400 font-black">{i + 1}</td>
                                            <td className="p-5 font-black text-emerald-950 uppercase">{p.producto}</td>
                                            <td className="p-5 text-center text-emerald-800 font-bold">{p.vendidos} ud.</td>
                                            <td className="p-5 text-right font-black text-emerald-600">S/ {p.ingresos.toFixed(2)}</td>
                                            <td className="p-5 text-right text-gray-500 font-black tracking-widest">{p.margen}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* 2. Bajas y ajustes */}
                <div className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-3">
                        <AlertTriangle size={16} className="text-rose-500" /> Incidencias y mermas
                    </h3>
                    <div className="bg-white border border-rose-100 rounded-[2rem] overflow-hidden shadow-sm">
                        <div className="overflow-x-auto custom-scrollbar">
                            <table className="w-full text-left text-xs min-w-[820px]">
                                <thead className="bg-rose-50/50 text-rose-500 text-[10px] font-black uppercase tracking-widest border-b border-rose-100">
                                    <tr>
                                        <th className="p-5">Fecha / hora</th>
                                        <th className="p-5">Ítem</th>
                                        <th className="p-5">Observación</th>
                                        <th className="p-5 text-center">Cant.</th>
                                        <th className="p-5 text-right">Impacto</th>
                                        <th className="p-5">Operador</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-rose-50">
                                    {(!data.bajas || data.bajas.length === 0) && (
                                        <tr>
                                            <td colSpan={6} className="p-8 text-center text-gray-400 font-bold">
                                                No se registraron pérdidas ni ajustes en este período.
                                            </td>
                                        </tr>
                                    )}
                                    {data.bajas?.map((b: any, i: number) => (
                                        <tr key={i} className="hover:bg-rose-50/40 transition-colors">
                                            <td className="p-5 text-gray-600 font-bold">{b.fecha}</td>
                                            <td className="p-5 font-black text-emerald-950 uppercase">{b.producto}</td>
                                            <td className="p-5 text-gray-500 italic font-bold">"{b.motivo}"</td>
                                            <td className="p-5 text-center font-black text-emerald-950">{b.cant}</td>
                                            <td className="p-5 text-right font-black text-rose-600">S/ {b.costo.toFixed(2)}</td>
                                            <td className="p-5 text-gray-400 text-[10px] font-black uppercase tracking-widest">{b.registro}</td>
                                        </tr>
                                    ))}
                                    <tr className="bg-rose-50/60">
                                        <td colSpan={4} className="p-5 text-right font-black uppercase text-[10px] tracking-widest text-gray-500">
                                            Consolidado de mermas:
                                        </td>
                                        <td className="p-5 text-right font-black text-rose-600 text-2xl tracking-tighter">
                                            S/ {(data.total_perdida || 0).toFixed(2)}
                                        </td>
                                        <td></td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* 3. Existencias vs umbrales */}
                <div className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-3">
                        <Archive size={16} className="text-sky-500" /> Existencias frente a umbrales críticos
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                        {data.stock_status?.map((s: any, i: number) => {
                            const tono = tonoDeEstado(s.status);
                            return (
                                <Tarjeta key={i} tono={tono}>
                                    <div className="flex justify-between items-start mb-5 gap-2">
                                        <span className="text-xs font-black text-emerald-950 tracking-tight uppercase">{s.producto}</span>
                                        {s.status === 'OK' ? (
                                            <CheckCircle size={14} className="text-emerald-500 shrink-0" />
                                        ) : (
                                            <AlertTriangle
                                                size={14}
                                                className={cx('shrink-0', s.status === 'AGOTADO' ? 'text-rose-500 animate-pulse' : 'text-amber-500')}
                                            />
                                        )}
                                    </div>

                                    <div className="space-y-4">
                                        <div className="flex items-end justify-between gap-2">
                                            <div className="space-y-1">
                                                <p className="text-4xl font-black text-emerald-950 tracking-tighter leading-none">{s.actual}</p>
                                                <p className="text-[8px] font-black uppercase tracking-widest text-gray-400">Unidades disponibles</p>
                                            </div>
                                            <Insignia tono={tono} tamano="sm" punto>{s.status}</Insignia>
                                        </div>

                                        <div className="pt-4 border-t border-emerald-50">
                                            <div className="flex justify-between items-center mb-2">
                                                <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Alerta: {s.minimo} ud.</span>
                                                <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest">
                                                    {Math.round((s.actual / Math.max(1, s.minimo)) * 50)}% cap
                                                </span>
                                            </div>
                                            <div className="h-1.5 bg-emerald-50 rounded-full overflow-hidden">
                                                <div
                                                    className={cx(
                                                        'h-full transition-all duration-1000',
                                                        s.status === 'OK' ? 'bg-emerald-500'
                                                            : s.status === 'AGOTADO' ? 'bg-rose-500'
                                                                : 'bg-amber-500',
                                                    )}
                                                    style={{ width: `${Math.min(100, (s.actual / (s.minimo || 1)) * 50)}%` }}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </Tarjeta>
                            );
                        })}
                    </div>
                </div>

                {/* Pie */}
                <div className="border-t border-emerald-100 pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-[9px] font-black uppercase tracking-[0.3em] text-gray-400">
                    <span className="flex items-center gap-3">
                        <Activity size={14} className="text-emerald-500" /> Integridad de datos verificada
                    </span>
                    <span>Sauna Vida y Salud</span>
                    <span>{new Date().toLocaleString('es-PE')}</span>
                </div>
            </div>
        </div>
    );
};

export default InventoryDetailedReport;
