import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Printer, Download, X, FileText, CheckCircle2, TrendingUp, TrendingDown, Package, Activity } from 'lucide-react';
import { filasConteo, type DesgloseEfectivo } from '../../utils/denominaciones';

interface ReportData {
    caja_info: { 
        id: number; 
        fecha_apertura: string; 
        monto_inicial: number;
        saldo_fisico?: number | null;
        /** Null en los cierres anteriores al conteo por denominaciones. */
        desglose_efectivo?: DesgloseEfectivo | null;
        diferencia?: number;
        observaciones?: string | null;
    };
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

    if (loading) return <div className="p-20 text-center text-emerald-950 bg-emerald-50 h-screen flex flex-col items-center justify-center"><Activity className="animate-spin mb-4 text-emerald-600" size={40} /> <span className="font-black uppercase tracking-widest text-xs text-emerald-500">Generando informe...</span></div>;
    if (!data) return <div className="p-20 text-center text-rose-400">Error al cargar el reporte.</div>;

    const totalIngresos = data.flujo_caja.find(f => f.tipo === 'ingreso')?.total || '0';
    const totalEgresos = data.flujo_caja.find(f => f.tipo === 'egreso')?.total || '0';

    return (
        <div className="fixed inset-0 z-[300] bg-emerald-950/40 flex flex-col p-4 md:p-10 animate-fade-in overflow-y-auto print:p-0 print:bg-white">
            {/* Toolbar - hidden on print */}
            <div className="max-w-4xl mx-auto w-full mb-8 flex justify-between items-center print:hidden">
                <div className="flex items-center gap-4">
                    <button onClick={onClose} className="p-3 bg-emerald-200/50 hover:bg-emerald-200 rounded-2xl text-emerald-700 transition-all font-black">
                        <X size={20} />
                    </button>
                    <h2 className="text-xl font-black text-emerald-950 uppercase tracking-tighter">Resumen de Turno Finalizado</h2>
                </div>
                <div className="flex gap-4">
                    <button onClick={handlePrint} className="flex items-center gap-3 bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-3 rounded-2xl font-black uppercase text-xs shadow-xl shadow-emerald-600/20 transition-all active:scale-95">
                        <Printer size={18} /> Imprimir PDF
                    </button>
                </div>
            </div>

            {/* Document Content */}
            <div className="max-w-4xl mx-auto w-full bg-white rounded-[2rem] shadow-2xl p-10 text-emerald-950 print:shadow-none print:rounded-none">
                {/* Letterhead */}
                <div className="flex justify-between items-start border-b-2 border-emerald-100 pb-8 mb-8">
                    <div>
                        <h1 className="text-4xl font-black uppercase tracking-tighter text-emerald-900">SAUNA VIDA Y SALUD</h1>
                        <p className="text-sm font-bold text-emerald-500 uppercase tracking-widest">Reporte de Arqueo Operativo</p>
                    </div>
                    <div className="text-right">
                        <p className="text-xs font-black uppercase text-emerald-300">Caja ID: #{data.caja_info.id}</p>
                        <p className="text-base font-bold">{new Date(data.caja_info.fecha_apertura).toLocaleString('es-PE')}</p>
                    </div>
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-100">
                        <p className="text-xs font-black text-emerald-500 uppercase mb-1">Saldo Apertura</p>
                        <p className="text-3xl font-black text-emerald-900">S/ {parseFloat(data.caja_info.monto_inicial.toString()).toFixed(2)}</p>
                    </div>
                    <div className="bg-emerald-100/50 p-6 rounded-3xl border border-emerald-100">
                        <p className="text-xs font-black text-emerald-500 uppercase mb-1">Ingresos de Turno</p>
                        <p className="text-3xl font-black text-emerald-700">+ S/ {parseFloat(totalIngresos).toFixed(2)}</p>
                    </div>
                    <div className="bg-emerald-950 p-6 rounded-3xl text-white shadow-xl shadow-emerald-900/10">
                        <p className="text-xs font-black text-emerald-500 uppercase mb-1">Saldo Final Teórico</p>
                        <p className="text-3xl font-black">S/ {data.balance_actual.toFixed(2)}</p>
                    </div>
                </div>

                {/* Audit and Cash Reconciliation */}
                {data.caja_info.saldo_fisico !== null && data.caja_info.saldo_fisico !== undefined && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 bg-gray-50 p-6 rounded-3xl border border-gray-100">
                        <div className="space-y-2">
                            <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Conciliación de Efectivo Físico</h4>
                            <div className="flex justify-between items-center py-2 border-b border-gray-200/50 text-sm font-semibold text-gray-600">
                                <span>Efectivo Esperado (Sistema):</span>
                                <span className="font-mono text-gray-800">S/ {data.balance_actual.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between items-center py-2 border-b border-gray-200/50 text-sm font-semibold text-gray-600">
                                <span>Efectivo Contado (Físico):</span>
                                <span className="font-mono text-gray-800">S/ {data.caja_info.saldo_fisico.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between items-center py-2 text-sm font-black">
                                <span className="text-gray-700">Diferencia (Sobrante/Faltante):</span>
                                <span className={`font-mono text-lg ${
                                    (data.caja_info.diferencia || 0) === 0 ? 'text-emerald-600' :
                                    (data.caja_info.diferencia || 0) > 0 ? 'text-emerald-700' : 'text-rose-500'
                                }`}>
                                    S/ {data.caja_info.diferencia !== undefined ? data.caja_info.diferencia.toFixed(2) : '0.00'}
                                </span>
                            </div>
                        </div>
                        <div className="flex flex-col justify-start space-y-2">
                            <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Observaciones del Cajero</h4>
                            <div className="bg-white p-4 rounded-2xl border border-gray-200/40 text-xs italic text-gray-600 h-full min-h-[60px] overflow-y-auto">
                                {data.caja_info.observaciones || "Sin observaciones registradas."}
                            </div>
                        </div>

                        {/*
                          * El conteo va a todo el ancho y debajo: como tercera columna
                          * comprimiría los tres importes de la izquierda, que son lo
                          * primero que se mira al revisar un turno.
                          */}
                        {filasConteo(data.caja_info.desglose_efectivo).length > 0 && (
                            <div className="md:col-span-2 space-y-2 border-t border-gray-200/60 pt-4">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">
                                    Conteo Físico del Cajón
                                </h4>
                                <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                                    {filasConteo(data.caja_info.desglose_efectivo).map(fila => (
                                        <div key={fila.centimos} className="bg-white px-3 py-2 rounded-xl border border-gray-200/40 text-center">
                                            <span className="block text-[9px] font-black uppercase tracking-widest text-gray-400">
                                                S/ {fila.etiqueta} × {fila.cantidad}
                                            </span>
                                            <span className="block text-sm font-black text-gray-800 font-mono">
                                                {fila.subtotal.toFixed(2)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Detail Sections */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    {/* Consumos */}
                    <section className="space-y-4">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-emerald-500 border-b pb-2 flex items-center gap-2">
                            <Package size={14} /> Ventas y Servicios
                        </h3>
                        <table className="w-full text-base">
                            <thead>
                                <tr className="text-left text-emerald-500 text-xs uppercase">
                                    <th className="pb-2">Item</th>
                                    <th className="pb-2 text-center">Cant</th>
                                    <th className="pb-2 text-right">Monto</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-emerald-50">
                                {data.consumos_resumen.map((c, i) => (
                                    <tr key={i}>
                                        <td className="py-2 font-bold text-emerald-900">{c.item}</td>
                                        <td className="py-2 text-center text-emerald-600">{c.total_cantidad}</td>
                                        <td className="py-2 text-right font-black">S/ {parseFloat(c.total_monto).toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>

                    <div className="space-y-10">
                        {/* Alquileres Audit */}
                        <section className="space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-emerald-500 border-b pb-2 flex items-center gap-2">
                                <FileText size={14} /> Auditoría de Alquileres
                            </h3>
                            <div className="space-y-2">
                                {data.alquileres_resumen.map((a, i) => (
                                    <div key={i} className="flex justify-between items-center p-3 rounded-2xl bg-emerald-50 border border-emerald-100">
                                        <div>
                                            <p className="text-sm font-black uppercase text-emerald-900">{a.estado}</p>
                                            <p className="text-xs text-emerald-500">{a.cantidad} artículos</p>
                                        </div>
                                        <p className={`font-black text-base ${a.estado === 'perdido' ? 'text-rose-500' : 'text-emerald-600'}`}>
                                            S/ {parseFloat(a.total_estimado).toFixed(2)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* Payment Medias */}
                        <section className="space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-emerald-500 border-b pb-2">Distribución de Pagos</h3>
                            <div className="space-y-3">
                                {data.pagos_metodo.map((p, i) => (
                                    <div key={i} className="flex justify-between items-center">
                                        <span className="text-base font-bold text-emerald-700 uppercase italic">{p.medio_pago}</span>
                                        <span className="text-base font-black text-emerald-900">S/ {parseFloat(p.total).toFixed(2)}</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </div>

                {/* Footer and Signatures */}
                <div className="mt-20 pt-10 border-t border-dashed border-emerald-200 grid grid-cols-2 gap-20">
                    <div className="text-center pt-8 border-t border-emerald-100">
                        <p className="text-sm font-bold text-emerald-900 italic">Admin / Encargado</p>
                        <p className="text-[10px] font-black text-emerald-300 uppercase">Firma y Sello</p>
                    </div>
                    <div className="flex flex-col items-end justify-center">
                        <div className="flex items-center gap-2 text-emerald-600 font-black uppercase text-[10px]">
                            <CheckCircle2 size={12} /> Documento Auditado
                        </div>
                        <p className="text-[8px] text-emerald-200 mt-2">Sauna Vida Sistema v1.0 - {new Date().toISOString()}</p>
                    </div>
                </div>
            </div>

            {/* Ticket style for 80mm POS print */}
            <style>
                {`
                @media print {
                    @page {
                        size: 80mm auto;
                        margin: 0;
                    }
                    body {
                        background: white !important;
                        color: black !important;
                        font-family: 'Courier New', Courier, monospace !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    /* Ensure container takes full 80mm width and no rounding/shadows */
                    .fixed {
                        position: static !important;
                        background: white !important;
                        padding: 0 !important;
                        margin: 0 !important;
                    }
                    .bg-\\[\\#064e3b\\]\\/80 {
                        background: white !important;
                    }
                    .bg-white {
                        background: white !important;
                        box-shadow: none !important;
                        border-radius: 0 !important;
                        border: none !important;
                        padding: 10px !important;
                        width: 100% !important;
                        max-width: 80mm !important;
                        margin: 0 auto !important;
                    }
                    .shadow-2xl, .shadow-xl {
                        box-shadow: none !important;
                    }
                    .rounded-3xl, .rounded-2xl, .rounded-\\[2rem\\] {
                        border-radius: 0 !important;
                        border: none !important;
                        background: none !important;
                        padding: 5px 0 !important;
                    }
                    .grid {
                        display: block !important;
                    }
                    .grid-cols-1, .grid-cols-2, .grid-cols-3, .md\\:grid-cols-3, .md\\:grid-cols-2 {
                        display: block !important;
                        width: 100% !important;
                    }
                    /* Headers and texts */
                    h1 {
                        font-size: 16px !important;
                        text-align: center !important;
                        margin-bottom: 2px !important;
                    }
                    .text-emerald-900 {
                        color: black !important;
                    }
                    .text-emerald-950 {
                        color: black !important;
                    }
                    .text-emerald-500 {
                        color: black !important;
                        font-size: 10px !important;
                        text-align: center !important;
                    }
                    .text-right {
                        text-align: right !important;
                        margin-top: 5px !important;
                    }
                    /* Signature columns apiladas */
                    .grid-cols-2.gap-20 {
                        margin-top: 30px !important;
                        display: flex !important;
                        flex-direction: column !important;
                        gap: 25px !important;
                        align-items: center !important;
                    }
                    .grid-cols-2.gap-20 > div {
                        width: 70% !important;
                        text-align: center !important;
                        border-top: 1px solid black !important;
                        padding-top: 5px !important;
                    }
                    /* Hide elements for printer */
                    .print\\:hidden {
                        display: none !important;
                    }
                    /* Clean table print */
                    table {
                        width: 100% !important;
                        font-size: 11px !important;
                        border-collapse: collapse !important;
                    }
                    th, td {
                        padding: 4px 0 !important;
                        border-bottom: 1px dashed #ccc !important;
                    }
                    /* Summary cards styled as simple list */
                    .grid-cols-1 > div {
                        border-bottom: 1px dashed black !important;
                        margin-bottom: 8px !important;
                        padding-bottom: 4px !important;
                    }
                    .text-3xl {
                        font-size: 18px !important;
                        font-weight: bold !important;
                        color: black !important;
                    }
                    /* Keep layout values dark */
                    .text-emerald-600, .text-emerald-700, .text-rose-500, .text-emerald-600, .text-rose-500 {
                        color: black !important;
                    }
                    /* Margins */
                    .mb-10, .mb-8 {
                        margin-bottom: 10px !important;
                    }
                    .mt-20 {
                        margin-top: 15px !important;
                    }
                    .p-10 {
                        padding: 10px !important;
                    }
                }
                `}
            </style>
        </div>
    );
};

export default ReporteTurno;

