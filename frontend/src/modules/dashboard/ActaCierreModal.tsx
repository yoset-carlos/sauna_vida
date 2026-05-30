import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Printer, X, Loader2, CheckCircle2, Wallet, DollarSign, TrendingUp } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface ActaData {
    caja_info: {
        id: number;
        fecha_apertura: string;
        fecha_cierre: string | null;
        monto_inicial: number;
        admin_name: string;
        estado: string;
    };
    pagos_metodo: { medio_pago: string; total: string }[];
    flujo_caja: { tipo: string; total: string }[];
    ventas_total: number;
    egresos_total: number;
    balance_actual: number;
    ventas_cliente?: {
        cliente: string;
        llave: string;
        total_gastado: number;
    }[];
    consumos_resumen?: { 
        item: string; 
        total_cantidad: string; 
        total_monto: string;
        categoria?: string;
    }[];
    pagos_dia?: {
        hora: string;
        cliente: string;
        metodo: string;
        monto: number;
    }[];
    egresos_detalle?: {
        descripcion: string;
        monto: string | number;
        created_at: string;
    }[];
    visitas_resumen?: {
        adultos: string | number;
        ninos: string | number;
        total_visitas: number;
    };
}

interface ActaCierreModalProps {
    cajaId: number;
    onClose: () => void;
}

const ActaCierreModal = ({ cajaId, onClose }: ActaCierreModalProps) => {
    const [data, setData] = useState<ActaData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get(`/reporte/caja/${cajaId}`)
            .then(res => setData(res.data))
            .catch(err => console.error(err))
            .finally(() => setLoading(false));
    }, [cajaId]);

    const handlePrint = () => {
        const printContent = document.getElementById('reporte-impresion');
        if (!printContent) return;

        const printWindow = window.open('', '_blank');
        if (!printWindow) return;

        printWindow.document.write(`
            <html>
                <head>
                    <title>Acta de Cierre #${cajaId}</title>
                    <script src="https://cdn.tailwindcss.com"></script>
                    <style>
                        @media print {
                            .no-print { display: none; }
                            body { background: white; }
                        }
                    </style>
                </head>
                <body class="bg-white p-8">
                    ${printContent.innerHTML}
                    <script>
                        window.onload = () => {
                            window.print();
                            window.onafterprint = () => window.close();
                        };
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    };

    const exportToPDF = () => {
        if (!data) return;
        const doc = new jsPDF() as any;
        
        // Colores y Fuentes
        const primaryColor: [number, number, number] = [30, 41, 59]; // Slate 800
        const accentColor: [number, number, number] = [0, 196, 154]; // Teal
        
        // 1. Header Brandeado
        doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.rect(0, 0, 210, 40, 'F');
        
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(24);
        doc.setFont('helvetica', 'bold');
        doc.text('SAUNA VIDA', 14, 25);
        
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text('SISTEMA DE GESTIÃ“N / ACTA DE CIERRE', 14, 32);
        
        doc.setFontSize(28);
        doc.text(`#${String(data.caja_info.id).padStart(5, '0')}`, 196, 28, { align: 'right' });
        
        // 2. Datos de OperaciÃ³n
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.setFontSize(14);
        doc.text('1. DATOS DE OPERACIÃ“N', 14, 55);
        
        autoTable(doc, {
            startY: 60,
            head: [['Fecha', 'Apertura', 'Cierre', 'Estado']],
            body: [[
                new Date(data.caja_info.fecha_apertura).toLocaleDateString('es-ES'),
                new Date(data.caja_info.fecha_apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                data.caja_info.fecha_cierre ? new Date(data.caja_info.fecha_cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--',
                data.caja_info.estado.toUpperCase()
            ]],
            theme: 'grid',
            headStyles: { fillColor: primaryColor }
        });
        
        // 3. Resumen Financiero
        const finalY1 = doc.lastAutoTable.finalY || 60;
        doc.text('2. RESUMEN FINANCIERO (CUADRE)', 14, finalY1 + 15);
        
        autoTable(doc, {
            startY: finalY1 + 20,
            head: [['Concepto', 'Ingresos (+)', 'Egresos (-)', 'Saldo']],
            body: [
                ['Saldo Inicial (Base)', `S/ ${parseFloat(data.caja_info.monto_inicial as any).toFixed(2)}`, '-', `S/ ${parseFloat(data.caja_info.monto_inicial as any).toFixed(2)}`],
                ['Ventas / Otros Ingresos', `S/ ${parseFloat(data.ventas_total as any).toFixed(2)}`, '-', `S/ ${parseFloat(data.ventas_total as any).toFixed(2)}`],
                ['Egresos / Gastos', '-', `S/ ${parseFloat(data.egresos_total as any).toFixed(2)}`, `- S/ ${parseFloat(data.egresos_total as any).toFixed(2)}`],
                [{ content: 'SALDO TEÃ“RICO (SISTEMA)', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }, '', '', { content: `S/ ${parseFloat(data.balance_actual as any).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }]
            ],
            theme: 'striped',
            headStyles: { fillColor: accentColor }
        });
        
        // 4. Venta por Cliente
        const finalY2 = doc.lastAutoTable.finalY || 100;
        if (data.ventas_cliente && data.ventas_cliente.length > 0) {
            doc.text('3. VENTA POR CLIENTE / PERSONA', 14, finalY2 + 15);
            autoTable(doc, {
                startY: finalY2 + 20,
                head: [['Cliente', 'Llave(s)', 'Total Gastado']],
                body: data.ventas_cliente.map(c => [c.cliente, c.llave, `S/ ${c.total_gastado.toFixed(2)}`]),
                theme: 'grid',
                headStyles: { fillColor: primaryColor }
            });
        }
        
        // 5. Detalle por Productos
        const finalY3 = doc.lastAutoTable.finalY || finalY2;
        if (data.consumos_resumen && data.consumos_resumen.length > 0) {
            if (finalY3 > 220) doc.addPage();
            doc.text('4. RESUMEN POR PRODUCTOS / SERVICIOS', 14, (finalY3 > 220 ? 20 : finalY3 + 15));
            autoTable(doc, {
                startY: (finalY3 > 220 ? 25 : finalY3 + 20),
                head: [['Ãtem', 'Cant.', 'Monto Total']],
                body: data.consumos_resumen.map(c => [c.item, c.total_cantidad, `S/ ${parseFloat(c.total_monto).toFixed(2)}`]),
                theme: 'grid',
                headStyles: { fillColor: primaryColor }
            });
        }
        
        // 6. Desglose por MÃ©todo
        const finalY4 = doc.lastAutoTable.finalY || finalY3;
        if (finalY4 > 240) doc.addPage();
        doc.text('5. DESGLOSE POR MÃ‰TODO DE PAGO', 14, (finalY4 > 240 ? 20 : finalY4 + 15));
        autoTable(doc, {
            startY: (finalY4 > 240 ? 25 : finalY4 + 20),
            head: [['MÃ©todo de Pago', 'Monto Total']],
            body: data.pagos_metodo.map(p => [p.medio_pago, `S/ ${parseFloat(p.total).toFixed(2)}`]),
            theme: 'grid',
            headStyles: { fillColor: accentColor }
        });
        
        doc.save(`Acta_Cierre_${data.caja_info.id}.pdf`);
    };

    if (loading) {
        return (
            <div className="fixed inset-0 z-[500] bg-[#064e3b]/80 flex items-center justify-center">
                <div className="bg-white p-12 rounded-[2.5rem] flex flex-col items-center gap-4">
                    <Loader2 className="w-12 h-12 animate-spin text-[#00C49A]" />
                    <p className="font-black text-[10px] uppercase tracking-[0.3em] text-gray-400">Generando Acta...</p>
                </div>
            </div>
        );
    }

    if (!data) return null;

    const { caja_info, pagos_metodo, ventas_total, egresos_total, balance_actual } = data;

    return (
        <div className="fixed inset-0 z-[400] bg-[#064e3b]/80 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-4xl rounded-[2.5rem] shadow-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
                {/* Header Toolbar */}
                <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                    <button onClick={onClose} className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-red-50 hover:text-red-500 transition-all">
                        <X size={20} />
                    </button>
                    <div className="flex gap-3 invisible">
                        <button
                            onClick={handlePrint}
                            className="flex items-center gap-2 bg-[#1E293B] hover:bg-black text-white px-6 py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-lg shadow-gray-200"
                        >
                            <Printer size={16} /> Imprimir
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto p-10 custom-scrollbar" id="reporte-impresion">
                    <div className="max-w-3xl mx-auto space-y-10">
                        {/* Title & Info */}
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-gray-100 pb-8 gap-6">
                            <div className="flex items-center gap-6">
                                <div>
                                    <h1 className="text-4xl font-black text-[#1E293B] tracking-tighter">SAUNA VIDA</h1>
                                    <p className="text-sm font-bold text-gray-400 uppercase tracking-widest mt-1">Sistema de GestiÃ³n</p>
                                </div>
                                <div className="flex gap-2 h-fit">
                                    <button
                                        onClick={handlePrint}
                                        className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-[#1E293B] px-4 py-2 rounded-xl font-black uppercase text-[9px] tracking-widest transition-all active:scale-95"
                                    >
                                        <Printer size={14} /> Imprimir
                                    </button>
                                    <button
                                        onClick={exportToPDF}
                                        className="flex items-center gap-2 bg-[#1E293B] hover:bg-black text-white px-4 py-2 rounded-xl font-black uppercase text-[9px] tracking-widest transition-all active:scale-95 shadow-lg shadow-gray-200"
                                    >
                                        <TrendingUp size={14} className="text-[#00C49A]" /> PDF
                                    </button>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-xs font-black text-gray-300 uppercase tracking-widest leading-none mb-1">Acta de Cierre</p>
                                <p className="text-5xl font-black text-[#1E293B] tracking-tighter">#{String(caja_info.id).padStart(5, '0')}</p>
                            </div>
                        </div>

                        {/* Datos de OperaciÃ³n */}
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#00C49A]">
                                <span className="w-1 h-5 bg-[#00C49A] rounded-full"></span>
                                Datos de OperaciÃ³n
                            </h3>
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 bg-gray-50/50 p-6 rounded-3xl border border-gray-100">
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">FECHA:</p>
                                    <p className="text-sm font-black text-[#1E293B]">{new Date(caja_info.fecha_apertura).toLocaleDateString('es-ES')}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">APERTURA:</p>
                                    <p className="text-sm font-black text-[#1E293B]">{new Date(caja_info.fecha_apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({caja_info.admin_name})</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">CIERRE:</p>
                                    <p className="text-sm font-black text-[#1E293B]">
                                        {caja_info.fecha_cierre ? new Date(caja_info.fecha_cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'} ({caja_info.admin_name})
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">ESTADO:</p>
                                    <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest ${caja_info.estado === 'abierta' ? 'bg-[#00C49A]/10 text-[#00C49A]' : 'bg-sky-50 text-sky-600'}`}>
                                        {caja_info.estado}
                                    </span>
                                </div>
                            </div>
                        </section>

                        {/* Resumen Financiero */}
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#00C49A]">
                                <span className="w-1 h-5 bg-[#00C49A] rounded-full"></span>
                                Resumen Financiero (Cuadre)
                            </h3>
                            <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                            <th className="px-6 py-4">Concepto</th>
                                            <th className="px-6 py-4 text-center text-[#00C49A]">Ingresos (+)</th>
                                            <th className="px-6 py-4 text-center text-red-400">Egresos (-)</th>
                                            <th className="px-6 py-4 text-right">Saldo</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        <tr>
                                            <td className="px-6 py-4 text-base font-black text-[#1E293B]">Saldo Inicial (Base)</td>
                                            <td className="px-6 py-4 text-center text-base font-black text-[#1E293B]">S/ {parseFloat(caja_info.monto_inicial as any).toFixed(2)}</td>
                                            <td className="px-6 py-4 text-center text-gray-300">-</td>
                                            <td className="px-6 py-4 text-right text-base font-black text-[#1E293B]">S/ {parseFloat(caja_info.monto_inicial as any).toFixed(2)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 text-base font-black text-[#1E293B]">Ventas / Otros Ingresos</td>
                                            <td className="px-6 py-4 text-center text-base font-black text-[#00C49A]">S/ {parseFloat(ventas_total as any).toFixed(2)}</td>
                                            <td className="px-6 py-4 text-center text-gray-300">-</td>
                                            <td className="px-6 py-4 text-right text-base font-black text-[#1E293B]">S/ {parseFloat(ventas_total as any).toFixed(2)}</td>
                                        </tr>
                                        <tr>
                                            <td className="px-6 py-4 text-base font-black text-[#1E293B]">Egresos / Gastos</td>
                                            <td className="px-6 py-4 text-center text-gray-300">-</td>
                                            <td className="px-6 py-4 text-center text-base font-black text-rose-500">S/ {parseFloat(egresos_total as any).toFixed(2)}</td>
                                            <td className="px-6 py-4 text-right text-base font-black text-rose-500">- S/ {parseFloat(egresos_total as any).toFixed(2)}</td>
                                        </tr>
                                        <tr className="bg-[#1E293B] text-white">
                                            <td className="px-6 py-5 text-sm font-black uppercase tracking-widest">Saldo TeÃ³rico (Sistema)</td>
                                            <td colSpan={2}></td>
                                            <td className="px-6 py-5 text-right text-xl font-black">S/ {parseFloat(balance_actual as any).toFixed(2)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {/* Registro de Boletas / Cobros */}
                        {data.pagos_dia && data.pagos_dia.length > 0 && (
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#00C49A]">
                                <span className="w-1 h-5 bg-[#00C49A] rounded-full"></span>
                                Registro de Boletas / Cobros ({data.pagos_dia.length} operaciones)
                            </h3>
                            <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                            <th className="px-5 py-4">NÂ°</th>
                                            <th className="px-5 py-4">Hora</th>
                                            <th className="px-5 py-4">Cliente / Concepto</th>
                                            <th className="px-5 py-4 text-center">MÃ©todo</th>
                                            <th className="px-5 py-4 text-right">Monto</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {data.pagos_dia.map((p, i) => (
                                            <tr key={i} className="hover:bg-gray-50/30 transition-colors">
                                                <td className="px-5 py-3.5 text-xs font-black text-gray-300">{String(i + 1).padStart(3, '0')}</td>
                                                <td className="px-5 py-3.5 text-xs font-bold text-gray-500 tabular-nums">{p.hora}</td>
                                                <td className="px-5 py-3.5 text-sm font-black text-[#1E293B]">{p.cliente}</td>
                                                <td className="px-5 py-3.5 text-center">
                                                    <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg ${p.metodo === 'efectivo' ? 'bg-emerald-50 text-emerald-600' : p.metodo === 'yape' ? 'bg-violet-50 text-violet-600' : 'bg-amber-50 text-amber-600'}`}>{p.metodo}</span>
                                                </td>
                                                <td className="px-5 py-3.5 text-right text-sm font-black text-[#00C49A] tabular-nums">+S/ {p.monto.toFixed(2)}</td>
                                            </tr>
                                        ))}
                                        <tr className="bg-[#00C49A]/5">
                                            <td colSpan={4} className="px-5 py-4 text-sm font-black text-[#1E293B] uppercase tracking-widest">Total Cobrado</td>
                                            <td className="px-5 py-4 text-right text-lg font-black text-[#00C49A] tabular-nums">S/ {data.pagos_dia.reduce((acc, p) => acc + p.monto, 0).toFixed(2)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                        )}

                        {/* Detalle de Egresos */}
                        {data.egresos_detalle && data.egresos_detalle.length > 0 && (
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-rose-500">
                                <span className="w-1 h-5 bg-rose-500 rounded-full"></span>
                                Detalle de Egresos / Gastos ({data.egresos_detalle.length} salidas)
                            </h3>
                            <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                            <th className="px-5 py-4">NÂ°</th>
                                            <th className="px-5 py-4">Hora</th>
                                            <th className="px-5 py-4">DescripciÃ³n</th>
                                            <th className="px-5 py-4 text-right">Monto</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {data.egresos_detalle.map((e, i) => (
                                            <tr key={i} className="hover:bg-gray-50/30 transition-colors">
                                                <td className="px-5 py-3.5 text-xs font-black text-gray-300">{String(i + 1).padStart(3, '0')}</td>
                                                <td className="px-5 py-3.5 text-xs font-bold text-gray-500 tabular-nums">{new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                                                <td className="px-5 py-3.5 text-sm font-bold text-[#1E293B]">{e.descripcion}</td>
                                                <td className="px-5 py-3.5 text-right text-sm font-black text-rose-500 tabular-nums">-S/ {parseFloat(e.monto as any).toFixed(2)}</td>
                                            </tr>
                                        ))}
                                        <tr className="bg-rose-50/50">
                                            <td colSpan={3} className="px-5 py-4 text-sm font-black text-[#1E293B] uppercase tracking-widest">Total Egresos</td>
                                            <td className="px-5 py-4 text-right text-lg font-black text-rose-500 tabular-nums">-S/ {data.egresos_detalle.reduce((acc, e) => acc + parseFloat(e.monto as any), 0).toFixed(2)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                        )}

                        {/* Resumen de Visitas */}
                        {data.visitas_resumen && (
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#00C49A]">
                                <span className="w-1 h-5 bg-[#00C49A] rounded-full"></span>
                                Resumen de Visitas
                            </h3>
                            <div className="grid grid-cols-3 gap-4">
                                <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-sky-50 border border-sky-100">
                                    <p className="text-3xl font-black text-[#1E293B] tracking-tighter">{data.visitas_resumen.total_visitas || 0}</p>
                                    <p className="text-[10px] font-black text-sky-500 uppercase tracking-[0.2em] mt-1">Visitas Totales</p>
                                </div>
                                <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-emerald-50 border border-emerald-100">
                                    <p className="text-3xl font-black text-[#1E293B] tracking-tighter">{data.visitas_resumen.adultos || 0}</p>
                                    <p className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.2em] mt-1">Adultos</p>
                                </div>
                                <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-amber-50 border border-amber-100">
                                    <p className="text-3xl font-black text-[#1E293B] tracking-tighter">{data.visitas_resumen.ninos || 0}</p>
                                    <p className="text-[10px] font-black text-amber-500 uppercase tracking-[0.2em] mt-1">NiÃ±os</p>
                                </div>
                            </div>
                        </section>
                        )}

                        {/* Detalle por Productos */}
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#00C49A]">
                                <span className="w-1 h-5 bg-[#00C49A] rounded-full"></span>
                                Resumen por Productos / Servicios
                            </h3>
                            <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                            <th className="px-6 py-4">Ãtem</th>
                                            <th className="px-6 py-4 text-center">Cant.</th>
                                            <th className="px-6 py-4 text-right">Monto Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {data.consumos_resumen?.map((c, i) => (
                                            <tr key={i} className="hover:bg-gray-50/30 transition-colors">
                                                <td className="px-6 py-4 text-sm font-black text-[#1E293B]">{c.item}</td>
                                                <td className="px-6 py-4 text-center text-xs font-bold text-gray-500">x{c.total_cantidad}</td>
                                                <td className="px-6 py-4 text-right text-sm font-black text-[#1E293B]">S/ {parseFloat(c.total_monto).toFixed(2)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {/* Desglose por Medio de Pago */}
                        <section className="space-y-4">
                            <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#00C49A]">
                                <span className="w-1 h-5 bg-[#00C49A] rounded-full"></span>
                                Desglose por MÃ©todo de Pago
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
                                {pagos_metodo.map((p, i) => (
                                    <div key={i} className="flex flex-col items-center justify-center p-6 rounded-3xl bg-[#00C49A]/5 border border-[#00C49A]/10">
                                        <p className="text-[10px] font-black text-[#00C49A] uppercase tracking-[0.3em] mb-2">{p.medio_pago}</p>
                                        <p className="text-3xl font-black text-[#1E293B] tracking-tighter">S/ {parseFloat(p.total).toFixed(2)}</p>
                                    </div>
                                ))}
                                {pagos_metodo.length === 0 && (
                                    <div className="col-span-2 p-10 text-center bg-gray-50 rounded-3xl text-gray-400 font-bold uppercase text-[10px] tracking-widest">
                                        No se registraron movimientos
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>

                {/* Bottom Decorator */}
                <div className="h-2 bg-[#00C49A]"></div>
            </div>
        </div>
    );
};

export default ActaCierreModal;

