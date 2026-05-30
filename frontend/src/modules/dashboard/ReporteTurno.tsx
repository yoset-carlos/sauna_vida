import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Printer, Download, X, FileText, CheckCircle2, TrendingUp, TrendingDown, Package, Activity } from 'lucide-react';

interface ReportData {
    caja_info: { id: number; fecha_apertura: string; monto_inicial: number };
    pagos_metodo: { medio_pago: string; total: string }[];
    flujo_caja: { tipo: string; total: string }[];
    consumos_resumen: { item: string; total_cantidad: number; total_monto: string }[];
    alquileres_resumen: { estado: string; cantidad: number; total_estimado: string }[];
    balance_actual: number;
}

const ReporteTurno = ({ onClose }: { onClose: () => void }) => {
    const [data, setData] = useState<ReportData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get('/reporte/session')
            .then(res => setData(res.data))
            .catch(err => console.error(err))
            .finally(() => setLoading(false));
    }, []);

    const handlePrint = () => window.print();

    if (loading) return <div className="p-20 text-center text-sky-950 bg-sky-50 h-screen flex flex-col items-center justify-center"><Activity className="animate-spin mb-4 text-sky-500" size={40} /> <span className="font-black uppercase tracking-widest text-xs text-sky-400">Generando informe...</span></div>;
    if (!data) return <div className="p-20 text-center text-red-400">Error al cargar el reporte.</div>;

    const totalIngresos = data.flujo_caja.find(f => f.tipo === 'ingreso')?.total || '0';
    const totalEgresos = data.flujo_caja.find(f => f.tipo === 'egreso')?.total || '0';

    return (
        <div className="fixed inset-0 z-[300] bg-[#064e3b]/80 flex flex-col p-4 md:p-10 animate-fade-in overflow-y-auto print:p-0 print:bg-white">
            {/* Toolbar - hidden on print */}
            <div className="max-w-4xl mx-auto w-full mb-8 flex justify-between items-center print:hidden">
                <div className="flex items-center gap-4">
                    <button onClick={onClose} className="p-3 bg-sky-200/50 hover:bg-sky-200 rounded-2xl text-sky-600 transition-all font-black">
                        <X size={20} />
                    </button>
                    <h2 className="text-xl font-black text-sky-950 uppercase tracking-tighter">Resumen de Turno Finalizado</h2>
                </div>
                <div className="flex gap-4">
                    <button onClick={handlePrint} className="flex items-center gap-3 bg-sky-500 hover:bg-sky-600 text-white px-8 py-3 rounded-2xl font-black uppercase text-xs shadow-xl shadow-sky-500/20 transition-all active:scale-95">
                        <Printer size={18} /> Imprimir PDF
                    </button>
                </div>
            </div>

            {/* Document Content */}
            <div className="max-w-4xl mx-auto w-full bg-white rounded-[2rem] shadow-2xl p-10 text-sky-950 print:shadow-none print:rounded-none">
                {/* Letterhead */}
                <div className="flex justify-between items-start border-b-2 border-sky-100 pb-8 mb-8">
                    <div>
                        <h1 className="text-4xl font-black uppercase tracking-tighter text-sky-900">SAUNA VIDA Y SALUD</h1>
                        <p className="text-sm font-bold text-sky-400 uppercase tracking-widest">Reporte de Arqueo Operativo</p>
                    </div>
                    <div className="text-right">
                        <p className="text-xs font-black uppercase text-sky-300">Caja ID: #{data.caja_info.id}</p>
                        <p className="text-base font-bold">{new Date(data.caja_info.fecha_apertura).toLocaleString('es-PE')}</p>
                    </div>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                    <div className="bg-sky-50 p-6 rounded-3xl border border-sky-100">
                        <p className="text-xs font-black text-sky-400 uppercase mb-1">Saldo Apertura</p>
                        <p className="text-3xl font-black text-sky-900">S/ {parseFloat(data.caja_info.monto_inicial.toString()).toFixed(2)}</p>
                    </div>
                    <div className="bg-sky-100/50 p-6 rounded-3xl border border-sky-100">
                        <p className="text-xs font-black text-sky-400 uppercase mb-1">Ingresos de Turno</p>
                        <p className="text-3xl font-black text-sky-600">+ S/ {parseFloat(totalIngresos).toFixed(2)}</p>
                    </div>
                    <div className="bg-sky-950 p-6 rounded-3xl text-white shadow-xl shadow-sky-900/10">
                        <p className="text-xs font-black text-sky-400 uppercase mb-1">Saldo Final TeÃ³rico</p>
                        <p className="text-3xl font-black">S/ {data.balance_actual.toFixed(2)}</p>
                    </div>
                </div>

                {/* Detail Sections */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    {/* Consumos */}
                    <section className="space-y-4">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-sky-400 border-b pb-2 flex items-center gap-2">
                            <Package size={14} /> Ventas y Servicios
                        </h3>
                        <table className="w-full text-base">
                            <thead>
                                <tr className="text-left text-sky-400 text-xs uppercase">
                                    <th className="pb-2">Item</th>
                                    <th className="pb-2 text-center">Cant</th>
                                    <th className="pb-2 text-right">Monto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-sky-50">
                                {data.consumos_resumen.map((c, i) => (
                                    <tr key={i}>
                                        <td className="py-2 font-bold text-sky-900">{c.item}</td>
                                        <td className="py-2 text-center text-sky-500">{c.total_cantidad}</td>
                                        <td className="py-2 text-right font-black">S/ {parseFloat(c.total_monto).toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>

                    <div className="space-y-10">
                        {/* Alquileres Audit */}
                        <section className="space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-sky-400 border-b pb-2 flex items-center gap-2">
                                <FileText size={14} /> AuditorÃ­a de Alquileres
                            </h3>
                            <div className="space-y-2">
                                {data.alquileres_resumen.map((a, i) => (
                                    <div key={i} className="flex justify-between items-center p-3 rounded-2xl bg-sky-50 border border-sky-100">
                                        <div>
                                            <p className="text-sm font-black uppercase text-sky-900">{a.estado}</p>
                                            <p className="text-xs text-sky-400">{a.cantidad} artÃ­culos</p>
                                        </div>
                                        <p className={`font-black text-base ${a.estado === 'perdido' ? 'text-red-500' : 'text-sky-500'}`}>
                                            S/ {parseFloat(a.total_estimado).toFixed(2)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* Payment Medias */}
                        <section className="space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-sky-400 border-b pb-2">DistribuciÃ³n de Pagos</h3>
                            <div className="space-y-3">
                                {data.pagos_metodo.map((p, i) => (
                                    <div key={i} className="flex justify-between items-center">
                                        <span className="text-base font-bold text-sky-600 uppercase italic">{p.medio_pago}</span>
                                        <span className="text-base font-black text-sky-900">S/ {parseFloat(p.total).toFixed(2)}</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </div>

                {/* Footer and Signatures */}
                <div className="mt-20 pt-10 border-t border-dashed border-sky-200 grid grid-cols-2 gap-20">
                    <div className="text-center pt-8 border-t border-sky-100">
                        <p className="text-sm font-bold text-sky-900 italic">Admin / Encargado</p>
                        <p className="text-[10px] font-black text-sky-300 uppercase">Firma y Sello</p>
                    </div>
                    <div className="flex flex-col items-end justify-center">
                        <div className="flex items-center gap-2 text-sky-500 font-black uppercase text-[10px]">
                            <CheckCircle2 size={12} /> Documento Auditado
                        </div>
                        <p className="text-[8px] text-sky-200 mt-2">Sauna Vida Sistema v1.0 - {new Date().toISOString()}</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ReporteTurno;

