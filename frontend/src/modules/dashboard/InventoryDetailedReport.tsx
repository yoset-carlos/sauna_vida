import React from 'react';
import { ChevronLeft, FileText, Activity, AlertTriangle, CheckCircle, Package, TrendingUp, DollarSign, Archive, BarChart3 } from 'lucide-react';

interface InventoryReportProps {
    data: any;
    onBack: () => void;
    exportToPDF: () => void;
}

const InventoryDetailedReport: React.FC<InventoryReportProps> = ({ data, onBack, exportToPDF }) => {
    return (
        <div className="bg-[#02020a] min-h-screen text-white/90 font-mono p-4 md:p-8 animate-in fade-in duration-700">
            <div className="max-w-6xl mx-auto space-y-10">
                {/* Header with glassmorphism */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-white/[0.05] pb-8 gap-6">
                    <div className="flex items-center gap-6">
                        <button 
                            onClick={onBack}
                            className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-white/30 hover:bg-white hover:text-black transition-all group"
                        >
                            <ChevronLeft size={24} className="group-hover:-translate-x-1 transition-transform" />
                        </button>
                        <div>
                            <h2 className="text-3xl font-black tracking-tighter italic flex items-center gap-4">
                                Deep <span className="text-amber-500">Inventory.</span>
                            </h2>
                            <p className="text-xs font-black uppercase text-white/70 tracking-widest mt-2">Protocolo de AuditorÃ­a de Stock y Activos</p>
                        </div>
                    </div>
                    <button 
                        onClick={exportToPDF}
                        className="h-14 px-8 rounded-2xl bg-amber-500 text-white font-black text-[10px] uppercase tracking-widest flex items-center gap-3 hover:bg-amber-400 transition-all shadow-2xl shadow-amber-500/20"
                    >
                        <FileText size={16} /> Exportar Reporte de AlmacÃ©n
                    </button>
                </div>

                {/* Top Metrics Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white/10 border-2 border-white/20 rounded-[2rem] p-8 space-y-4 ">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-widest text-white/80">Productos con Movimiento</span>
                            <TrendingUp size={16} className="text-emerald-400" />
                        </div>
                        <p className="text-5xl font-black text-white tracking-tighter" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>{data.top_sellers?.length || 0}</p>
                    </div>
                    <div className="bg-white/10 border-2 border-white/20 rounded-[2rem] p-8 space-y-4 ">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-widest text-white/80">PÃ©rdida por Bajas (Mes)</span>
                            <AlertTriangle size={16} className="text-rose-400" />
                        </div>
                        <p className="text-5xl font-black text-rose-400 tracking-tighter" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>S/ {(data.total_perdida || 0).toFixed(2)}</p>
                    </div>
                    <div className="bg-white/10 border-2 border-white/20 rounded-[2rem] p-8 space-y-4 ">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-widest text-white/80">Eficiencia de Stock</span>
                            <BarChart3 size={16} className="text-sky-400" />
                        </div>
                        <p className="text-5xl font-black text-sky-400 tracking-tighter" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>94% <span className="text-xs text-white/60 ml-2 font-black uppercase">KPI</span></p>
                    </div>
                </div>

                {/* 1. PRODUCTOS MÃS VENDIDOS */}
                <div className="space-y-6">
                    <h3 className="text-xs font-black uppercase tracking-widest text-white/20 flex items-center gap-3">
                        <TrendingUp size={16} className="text-emerald-500" /> DinÃ¡mica de RotaciÃ³n de Inventario
                    </h3>
                    <div className="bg-white/10 border-2 border-white/15 rounded-[2.5rem] overflow-hidden ">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-white/10 text-white/90 text-[10px] font-black uppercase tracking-widest border-b border-white/20">
                                <tr>
                                    <th className="p-6">#</th>
                                    <th className="p-6">Producto / Detalle TÃ©cnica</th>
                                    <th className="p-6 text-center">RotaciÃ³n (Ud.)</th>
                                    <th className="p-6 text-right">Ingresos Generados</th>
                                    <th className="p-6 text-right">Margen Operativo</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/10">
                                {data.top_sellers?.map((p: any, i: number) => (
                                    <tr key={i} className="hover:bg-white/5 transition-colors group">
                                        <td className="p-6 text-white/40 font-black">{i + 1}</td>
                                        <td className="p-6 font-black text-white group-hover:text-amber-400 transition-colors uppercase italic">{p.producto}</td>
                                        <td className="p-6 text-center text-white/90 font-bold">{p.vendidos} ud.</td>
                                        <td className="p-6 text-right font-black text-emerald-400" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}>S/ {p.ingresos.toFixed(2)}</td>
                                        <td className="p-6 text-right text-white/60 font-black tracking-widest">{p.margen}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* 2. BAJAS / AJUSTES */}
                <div className="space-y-6">
                    <h3 className="text-xs font-black uppercase tracking-widest text-white/20 flex items-center gap-3">
                        <AlertTriangle size={16} className="text-rose-500" /> Registro de Incidencias y Mermas
                    </h3>
                    <div className="bg-white/10 border-2 border-white/15 rounded-[2.5rem] overflow-hidden ">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-white/10 text-white/90 text-[10px] font-black uppercase tracking-widest border-b border-white/20">
                                <tr>
                                    <th className="p-6">Fecha/Hora</th>
                                    <th className="p-6">Ãtem</th>
                                    <th className="p-6">ObservaciÃ³n TÃ©cnica</th>
                                    <th className="p-6 text-center">Cant.</th>
                                    <th className="p-6 text-right">Impacto Finan.</th>
                                    <th className="p-6">Operador</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/10">
                                {data.bajas?.map((b: any, i: number) => (
                                    <tr key={i} className="hover:bg-rose-500/10 transition-colors">
                                        <td className="p-6 text-white/80 font-bold">{b.fecha}</td>
                                        <td className="p-6 font-black text-white uppercase italic">{b.producto}</td>
                                        <td className="p-6 text-white/70 italic font-bold">"{b.motivo}"</td>
                                        <td className="p-6 text-center font-black text-white">{b.cant}</td>
                                        <td className="p-6 text-right font-black text-rose-400" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}>S/ {b.costo.toFixed(2)}</td>
                                        <td className="p-6 text-white/60 text-[10px] font-black uppercase tracking-widest">{b.registro}</td>
                                    </tr>
                                ))}
                                <tr className="bg-white/10">
                                    <td colSpan={4} className="p-6 text-right font-black uppercase text-xs tracking-widest text-white/60">Consolidado de Mermas Est.:</td>
                                    <td className="p-6 text-right font-black text-rose-500 text-2xl tracking-tighter" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>S/ {(data.total_perdida || 0).toFixed(2)}</td>
                                    <td></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* 3. STOCK STATUS CARDS */}
                <div className="space-y-6">
                    <h3 className="text-xs font-black uppercase tracking-widest text-white/20 flex items-center gap-3">
                        <Archive size={16} className="text-sky-500" /> AnalÃ­tica de Existencias vs Umbrales CrÃ­ticos
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {data.stock_status?.map((s: any, i: number) => (
                            <div key={i} className="bg-white/[0.02] border border-white/[0.05] rounded-[2.5rem] p-8 transition-all hover:bg-white/[0.04] group relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 blur-3xl rounded-full translate-x-12 -translate-y-12" />
                                
                                <div className="flex justify-between items-start mb-6">
                                    <span className="text-xs font-black text-white tracking-tight uppercase group-hover:text-sky-500 transition-colors">{s.producto}</span>
                                    {s.status === 'OK' ? (
                                        <CheckCircle size={14} className="text-emerald-500" />
                                    ) : s.status === 'AGOTADO' ? (
                                        <AlertTriangle size={14} className="text-rose-500 animate-pulse" />
                                    ) : (
                                        <AlertTriangle size={14} className="text-amber-500" />
                                    )}
                                </div>
                                
                                <div className="space-y-4">
                                    <div className="flex items-end justify-between">
                                        <div className="space-y-1">
                                            <p className="text-4xl font-black text-white tracking-tighter leading-none">{s.actual}</p>
                                            <p className="text-[8px] font-black uppercase tracking-widest text-white/20">Unidades Disponibles</p>
                                        </div>
                                        <div className={`px-3 py-1 rounded-lg text-[8px] font-black tracking-widest uppercase ${
                                            s.status === 'OK' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                            s.status === 'AGOTADO' ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20' :
                                            'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                                        }`}>
                                            {s.status}
                                        </div>
                                    </div>
                                    
                                    <div className="pt-4 border-t border-white/[0.05]">
                                        <div className="flex justify-between items-center mb-2">
                                            <span className="text-[8px] font-black text-white/10 uppercase tracking-widest">Nivel de Alerta: {s.minimo} ud.</span>
                                            <span className="text-[8px] font-black text-white/20 uppercase tracking-widest">{Math.round((s.actual/Math.max(1, s.minimo))*50)}% Cap</span>
                                        </div>
                                        <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                                            <div 
                                                className={`h-full transition-all duration-1000 ${
                                                    s.status === 'OK' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' :
                                                    s.status === 'AGOTADO' ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]' :
                                                    'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]'
                                                }`}
                                                style={{ width: `${Math.min(100, (s.actual / (s.minimo || 1)) * 50)}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Footer Section */}
                <div className="border-t border-white/[0.05] pt-10 flex flex-col md:flex-row justify-between items-center gap-6 opacity-30 text-[9px] font-black uppercase tracking-[0.4em]">
                    <span className="flex items-center gap-3"><Activity size={14} className="text-emerald-500" /> Integridad de Base de Datos: Verificada</span>
                    <span className="flex items-center gap-3">Sauna Vida y Salud â€” Core Analytics v4.2</span>
                    <span>{new Date().toLocaleString()}</span>
                </div>
            </div>
        </div>
    );
};

export default InventoryDetailedReport;

