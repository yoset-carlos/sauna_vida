import { usePermissions } from '../../hooks/usePermissions';
import { sanearImpresion } from '../../utils/impresionSegura';
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import {
    TrendingUp, TrendingDown, DollarSign, Users, Download, ShoppingBag, PieChart as PieChartIcon,
    Activity, X, Calendar, Eye, Printer, FileText, CheckSquare, Square
} from 'lucide-react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
    PieChart, Pie, Cell, Legend, Area, AreaChart
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import InventoryDetailedReport from './InventoryDetailedReport';
import GananciasPanel from './reportes/GananciasPanel';
import { useAuth } from '../../context/AuthContext';

interface ReportData {
    caja_info: { 
        id: number | null; 
        monto_inicial: number; 
        fecha_apertura: string; 
        fecha_cierre: string; 
        admin_name?: string; 
        estado?: string; 
        monto_final?: number; 
        saldo_fisico?: number | null; 
        diferencia?: number; 
        observaciones?: string | null; 
    };
    pagos_metodo: { medio_pago: string, total: string }[];
    flujo_caja: { tipo: string, total: string }[];
    visitas_resumen: { adultos: string | number; ninos: string | number; total_visitas: number; };
    egresos_detalle: { descripcion: string; monto: string | number; created_at: string; }[];
    consumos_resumen: { item: string, total_cantidad: string, total_monto: string }[];
    pagos_dia?: { hora: string; cliente: string; metodo: string; monto: number; }[];
    ventas_total: number;
    egresos_total: number;
    balance_actual: number;
    rango?: {
        desde: string;
        hasta: string;
    };
    desglose_auditoria?: {
        tipo: 'turnos' | 'dias';
        datos: any[];
    };
}

const COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];

interface ReportPrintSections {
    resumen: boolean;
    cuadro: boolean;
    cuadroSoloTotales: boolean;
    productos: boolean;
    cobros: boolean;
    egresos: boolean;
}

const REPORT_SECTION_LABELS: { key: keyof ReportPrintSections; label: string; sub?: string }[] = [
    { key: 'resumen',          label: 'Resumen Financiero',     sub: 'KPIs: Ingresos, Egresos, Balance, Visitas' },
    { key: 'cuadro',           label: 'Cuadro Diario Completo', sub: 'Todas las filas dia a dia con Efectivo, Yape, Gastos, Neto' },
    { key: 'cuadroSoloTotales',label: 'Cuadro - Solo Totales',  sub: 'Una fila de totales generales del periodo' },
    { key: 'productos',        label: 'Top Productos',          sub: 'Productos y servicios mas consumidos' },
    { key: 'cobros',           label: 'Cobros Recientes',       sub: 'Pagos y boletas del periodo' },
    { key: 'egresos',          label: 'Egresos / Gastos',       sub: 'Detalle de salidas de caja' },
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

const ReportesModulo = () => {
    const [data, setData] = useState<ReportData | null>(null);
    const [inventoryData, setInventoryData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [periodo, setPeriodo] = useState<'SESIÓN' | 'HOY' | 'AYER' | 'ESTA SEMANA' | 'MES' | 'PERSONALIZADO'>('SESIÓN');
    const [showDetailedReport, setShowDetailedReport] = useState(false);

    // Ganancias: solo el administrador, y el backend responde 403 al resto.
    const { user } = useAuth();
    const { can } = usePermissions();
    const esAdmin = can('reportes.ver_ganancias');
    const [verGanancias, setVerGanancias] = useState(false);
    const [rangoActivo, setRangoActivo] = useState<{ desde: string; hasta: string } | null>(null);

    // Audit modals state
    const [showAuditModal, setShowAuditModal] = useState(false);
    const [showExpensesModal, setShowExpensesModal] = useState(false);
    const [selectedDayExpenses, setSelectedDayExpenses] = useState<any[]>([]);
    const [selectedDayLabel, setSelectedDayLabel] = useState('');
    
    // Date pickers for CUSTOM period
    const [startDatePicker, setStartDatePicker] = useState<string>(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [endDatePicker, setEndDatePicker] = useState<string>(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });

    // Month and Year selector for MONTH period
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth()); // 0-11
    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());

    const formatDateLocal = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const fetchReport = async () => {
        setLoading(true);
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
                    // Current month: stop at today. Past/future month: full month.
                    end = isCurrentMonth ? today : lastDayOfMonth;
                }
                
                startDate = formatDateLocal(start);
                endDate = formatDateLocal(end);
            }

            // El rango se guarda para que el panel de ganancias consulte exactamente el
            // mismo periodo que el resto de la pantalla, sin recalcularlo por su cuenta.
            setRangoActivo({ desde: startDate, hasta: endDate });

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

    const completeDatos = React.useMemo(() => {
        if (!data || !data.desglose_auditoria || data.desglose_auditoria.tipo !== 'dias' || !data.rango) {
            return data?.desglose_auditoria?.datos || [];
        }
        const desde = data.rango.desde.split(' ')[0];
        let hasta = data.rango.hasta.split(' ')[0];

        // For current month, cap at today so future days don't appear
        if (periodo === 'MES') {
            const today = new Date();
            const isCurrentMonth = selectedYear === today.getFullYear() && selectedMonth === today.getMonth();
            if (isCurrentMonth) {
                hasta = formatDateLocal(today);
            }
        }

        const allDates = getDatesInRange(desde, hasta);
        
        const existingMap = new Map<string, any>();
        data.desglose_auditoria.datos.forEach((d: any) => {
            existingMap.set(d.fecha, d);
        });

        return allDates.map(fecha => {
            if (existingMap.has(fecha)) {
                return existingMap.get(fecha);
            }
            return {
                fecha,
                efectivo: 0,
                yape: 0,
                gastos: 0,
                neto: 0
            };
        });
    }, [data, periodo, selectedMonth, selectedYear]);

    useEffect(() => {
        if (periodo !== 'PERSONALIZADO') {
            fetchReport();
        }
    }, [periodo, selectedMonth, selectedYear]);

    // ── Print/PDF state ─────────────────────────────────────────────────────────
    const [showPrintOptions, setShowPrintOptions] = useState(false);
    const [printAction, setPrintAction] = useState<'print80' | 'pdfA4'>('print80');
    const [printSections, setPrintSections] = useState<ReportPrintSections>({
        resumen: true, cuadro: true, cuadroSoloTotales: false,
        productos: true, cobros: false, egresos: false,
    });

    const openPrintOptions = (action: 'print80' | 'pdfA4') => {
        setPrintAction(action);
        setShowPrintOptions(true);
    };

    const togglePrintSection = (key: keyof ReportPrintSections) => {
        setPrintSections(prev => {
            // cuadro and cuadroSoloTotales are mutually exclusive
            if (key === 'cuadro')           return { ...prev, cuadro: !prev.cuadro, cuadroSoloTotales: false };
            if (key === 'cuadroSoloTotales') return { ...prev, cuadroSoloTotales: !prev.cuadroSoloTotales, cuadro: false };
            return { ...prev, [key]: !prev[key] };
        });
    };

    const getPeriodoLabel = () => {
        const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        if (periodo === 'MES') return `${MESES[selectedMonth]} ${selectedYear}`;
        if (periodo === 'ESTA SEMANA') return 'Esta Semana';
        if (periodo === 'HOY') return 'Hoy';
        if (periodo === 'AYER') return 'Ayer';
        if (periodo === 'SESIÓN') return 'Sesión Actual';
        if (periodo === 'PERSONALIZADO') return `${startDatePicker} al ${endDatePicker}`;
        return periodo;
    };

    const confirmPrint = () => {
        if (!data) return;
        setShowPrintOptions(false);
        if (printAction === 'print80') {
            doThermally80mm();
        } else {
            doA4PDF();
        }
    };

    const doThermally80mm = () => {
        if (!data) return;
        const fmt = (n: number | string) => `S/ ${parseFloat(n as any).toFixed(2)}`;
        const label = getPeriodoLabel();
        const totEf  = completeDatos.reduce((a: number, d: any) => a + d.efectivo, 0);
        const totYa  = completeDatos.reduce((a: number, d: any) => a + d.yape, 0);
        const totGas = completeDatos.reduce((a: number, d: any) => a + d.gastos, 0);
        const totNet = completeDatos.reduce((a: number, d: any) => a + d.neto, 0);

        let body = ``;

        // Header
        body += `
  <div class="center">
    <div class="title">SAUNA VIDA</div>
    <div class="sub">CUADRO MENSUAL DE CAJA</div>
    <div class="bold" style="font-size:12px; margin:1mm 0;">${label}</div>
  </div>
  <div class="divider"></div>`;

        // Resumen KPIs
        if (printSections.resumen) {
            body += `
  <div class="section-title">Resumen Financiero</div>
  <table>
    <tr><td>Ingresos Totales:</td><td class="right bold">${fmt(data.ventas_total)}</td></tr>
    <tr><td>Egresos:</td><td class="right">${fmt(data.egresos_total)}</td></tr>
    <tr><td>Balance Neto:</td><td class="right bold">${fmt(data.balance_actual)}</td></tr>
    ${data.visitas_resumen ? `<tr><td>Visitas:</td><td class="right">${data.visitas_resumen.total_visitas}</td></tr>` : ''}
  </table>`;
        }

        // Cuadro diario completo
        if (printSections.cuadro && completeDatos.length > 0) {
            body += `
  <div class="divider"></div>
  <div class="section-title">Cuadro Diario</div>
  <table>
    <tr><th>Dia</th><th class="right">Efec.</th><th class="right">Yape</th><th class="right">Gast.</th><th class="right">Neto</th></tr>`;
            completeDatos.forEach((d: any) => {
                const dia = new Date(d.fecha + 'T00:00:00').getDate();
                body += `<tr><td>${dia}</td><td class="right">${fmt(d.efectivo)}</td><td class="right">${fmt(d.yape)}</td><td class="right">${fmt(d.gastos)}</td><td class="right bold">${fmt(d.neto)}</td></tr>`;
            });
            body += `
    <tr style="border-top:1px solid #000; font-weight:bold;">
      <td>TOTAL</td><td class="right">${fmt(totEf)}</td><td class="right">${fmt(totYa)}</td><td class="right">${fmt(totGas)}</td><td class="right">${fmt(totNet)}</td>
    </tr>
  </table>`;
        }

        // Solo totales del cuadro
        if (printSections.cuadroSoloTotales) {
            body += `
  <div class="divider"></div>
  <div class="section-title">Totales del Periodo</div>
  <table>
    <tr><td>Efectivo:</td><td class="right bold">${fmt(totEf)}</td></tr>
    <tr><td>Yape:</td><td class="right bold">${fmt(totYa)}</td></tr>
    <tr><td>Gastos:</td><td class="right">${fmt(totGas)}</td></tr>
    <tr style="border-top:1px solid #000;"><td class="bold">NETO:</td><td class="right bold">${fmt(totNet)}</td></tr>
  </table>`;
        }

        // Productos
        if (printSections.productos && data.consumos_resumen?.length > 0) {
            body += `
  <div class="divider"></div>
  <div class="section-title">Top Productos</div>
  <table><tr><th>Item</th><th class="right">Cant</th><th class="right">Total</th></tr>`;
            data.consumos_resumen.slice(0, 10).forEach(c => {
                body += `<tr><td>${c.item || 'Sin nombre'}</td><td class="right">x${c.total_cantidad}</td><td class="right">${fmt(c.total_monto)}</td></tr>`;
            });
            body += `</table>`;
        }

        // Cobros
        if (printSections.cobros && data.pagos_dia && data.pagos_dia.length > 0) {
            body += `
  <div class="divider"></div>
  <div class="section-title">Cobros (${data.pagos_dia.length})</div>
  <table><tr><th>Hora</th><th>Cliente</th><th class="right">Monto</th></tr>`;
            data.pagos_dia.forEach(p => {
                body += `<tr><td>${p.hora}</td><td>${p.cliente}</td><td class="right">${fmt(p.monto)}</td></tr>`;
            });
            body += `</table>`;
        }

        // Egresos
        if (printSections.egresos && data.egresos_detalle?.length > 0) {
            body += `
  <div class="divider"></div>
  <div class="section-title">Egresos (${data.egresos_detalle.length})</div>
  <table><tr><th>Hora</th><th>Desc.</th><th class="right">Monto</th></tr>`;
            data.egresos_detalle.forEach(e => {
                const hora = new Date(e.created_at).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
                body += `<tr><td>${hora}</td><td>${e.descripcion}</td><td class="right">-${fmt(e.monto)}</td></tr>`;
            });
            body += `</table>`;
        }

        const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8">
<title>Reporte ${label}</title>
<style>
  @page { size: 80mm 9999mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; page-break-inside: avoid !important; }
  html, body { height: fit-content !important; }
  body { font-family: 'Courier New', monospace; font-size: 11px; font-weight: bold; width: 80mm; padding: 1mm 5mm 2mm; color:#000; background:#fff; }
  .center { text-align:center; } .right { text-align:right; } .bold { font-weight:bold; }
  .title { font-size:14px; font-weight:bold; letter-spacing:2px; }
  .sub { font-size:9px; letter-spacing:1px; }
  .divider { border-top:1px dashed #000; margin:2mm 0; }
  .section-title { font-weight:bold; font-size:9px; text-transform:uppercase; letter-spacing:1px; margin:2mm 0 1mm; }
  table { width:100%; border-collapse:collapse; page-break-inside: avoid !important; }
  td, th { padding:0.5mm 0; vertical-align:top; font-size:9px; }
  th { font-weight:bold; }
</style></head>
<body>${body}
  <div class="divider"></div>
  <div class="center sub" style="margin-top:2mm; margin-bottom:2mm;">Generado: ${new Date().toLocaleString('es-PE')}</div>
</body></html>`;

        const win = window.open('', '_blank', 'width=400,height=600');
        if (!win) return;
        win.document.open();
        win.document.write(sanearImpresion(html));
        win.document.close();
        win.addEventListener('load', () => {
            // Calculate exact content height and set @page dynamically
            const contentH = win.document.body.scrollHeight;
            const heightMm = Math.ceil(contentH * 0.2646) + 5;
            const dynStyle = win.document.createElement('style');
            dynStyle.textContent = `@page { size: 80mm ${heightMm}mm !important; margin: 0 !important; }`;
            win.document.head.appendChild(dynStyle);
            win.focus();
            setTimeout(() => {
                win.print();
                win.addEventListener('afterprint', () => win.close());
            }, 200);
        });
    };

    const doA4PDF = () => {
        if (!data) return;
        const fmt = (n: number | string) => `S/ ${parseFloat(n as any).toFixed(2)}`;
        const label = getPeriodoLabel();
        const totEf  = completeDatos.reduce((a: number, d: any) => a + d.efectivo, 0);
        const totYa  = completeDatos.reduce((a: number, d: any) => a + d.yape, 0);
        const totGas = completeDatos.reduce((a: number, d: any) => a + d.gastos, 0);
        const totNet = completeDatos.reduce((a: number, d: any) => a + d.neto, 0);

        const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' }) as any;
        const sky:  [number,number,number] = [14, 165, 233];
        const dark: [number,number,number] = [30, 41, 59];
        const W = 210; const M = 14;

        // Header bar
        doc.setFillColor(dark[0], dark[1], dark[2]);
        doc.rect(0, 0, W, 22, 'F');
        doc.setTextColor(255,255,255);
        doc.setFontSize(16); doc.setFont('helvetica','bold');
        doc.text('SAUNA VIDA', M, 10);
        doc.setFontSize(8); doc.setFont('helvetica','normal');
        doc.text('CUADRO MENSUAL DE CAJA', M, 16);
        doc.setFontSize(14); doc.setFont('helvetica','bold');
        doc.text(label, W - M, 14, { align: 'right' });

        let y = 30;

        const sectionHeader = (title: string) => {
            doc.setFontSize(9); doc.setFont('helvetica','bold');
            doc.setTextColor(sky[0], sky[1], sky[2]);
            doc.text(title.toUpperCase(), M, y);
            doc.setDrawColor(sky[0], sky[1], sky[2]);
            doc.line(M, y + 1, W - M, y + 1);
            doc.setTextColor(0,0,0);
            y += 5;
        };

        // Resumen
        if (printSections.resumen) {
            sectionHeader('Resumen Financiero');
            autoTable(doc, {
                startY: y, margin: { left: M, right: M },
                head: [['Concepto','Monto']],
                body: [
                    ['Ingresos Totales', fmt(data.ventas_total)],
                    ['Egresos / Gastos', fmt(data.egresos_total)],
                    ['Balance Neto', fmt(data.balance_actual)],
                    ...(data.visitas_resumen ? [['Total Visitas', String(data.visitas_resumen.total_visitas)]] : [])
                ],
                theme: 'grid',
                headStyles: { fillColor: sky },
                columnStyles: { 1: { halign: 'right' } },
                styles: { fontSize: 9 }
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        // Cuadro diario completo
        if (printSections.cuadro && completeDatos.length > 0) {
            if (y > 230) { doc.addPage(); y = 20; }
            sectionHeader('Cuadro Diario de Caja');
            autoTable(doc, {
                startY: y, margin: { left: M, right: M },
                head: [['Fecha','Efectivo (S/)','Yape (S/)','Gastos (S/)','Neto Diario (S/)']],
                body: [
                    ...completeDatos.map((d: any) => [
                        new Date(d.fecha + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: 'short' }),
                        fmt(d.efectivo), fmt(d.yape), fmt(d.gastos), fmt(d.neto)
                    ]),
                    [{ content: 'TOTAL', styles: { fontStyle: 'bold', fillColor: [241,245,249] as any } },
                     { content: fmt(totEf), styles: { fontStyle: 'bold', fillColor: [241,245,249] as any, halign: 'right' as any } },
                     { content: fmt(totYa), styles: { fontStyle: 'bold', fillColor: [241,245,249] as any, halign: 'right' as any } },
                     { content: fmt(totGas), styles: { fontStyle: 'bold', fillColor: [241,245,249] as any, halign: 'right' as any } },
                     { content: fmt(totNet), styles: { fontStyle: 'bold', fillColor: [241,245,249] as any, halign: 'right' as any } }]
                ],
                theme: 'striped',
                headStyles: { fillColor: dark },
                columnStyles: { 1:{halign:'right'}, 2:{halign:'right'}, 3:{halign:'right'}, 4:{halign:'right'} },
                styles: { fontSize: 8 }
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        // Solo totales
        if (printSections.cuadroSoloTotales) {
            if (y > 230) { doc.addPage(); y = 20; }
            sectionHeader('Totales del Periodo');
            autoTable(doc, {
                startY: y, margin: { left: M, right: M },
                head: [['Concepto','Monto (S/)']],
                body: [
                    ['Efectivo Total', fmt(totEf)],
                    ['Yape Total', fmt(totYa)],
                    ['Gastos Total', fmt(totGas)],
                    [{ content: 'NETO TOTAL', styles: { fontStyle:'bold' } }, { content: fmt(totNet), styles: { fontStyle:'bold' } }]
                ],
                theme: 'grid', headStyles: { fillColor: sky },
                columnStyles: { 1: { halign: 'right' } }, styles: { fontSize: 9 }
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        // Productos
        if (printSections.productos && data.consumos_resumen?.length > 0) {
            if (y > 230) { doc.addPage(); y = 20; }
            sectionHeader('Top Productos / Servicios');
            autoTable(doc, {
                startY: y, margin: { left: M, right: M },
                head: [['Item','Cantidad','Monto Total']],
                body: data.consumos_resumen.map(c => [c.item || 'Sin nombre', `x${c.total_cantidad}`, fmt(c.total_monto)]),
                theme: 'grid', headStyles: { fillColor: dark },
                columnStyles: { 1:{halign:'center'}, 2:{halign:'right'} }, styles: { fontSize: 8 }
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        // Cobros
        if (printSections.cobros && data.pagos_dia && data.pagos_dia.length > 0) {
            if (y > 230) { doc.addPage(); y = 20; }
            sectionHeader(`Cobros del Periodo (${data.pagos_dia.length})`);
            autoTable(doc, {
                startY: y, margin: { left: M, right: M },
                head: [['Hora','Cliente / Concepto','Metodo','Monto']],
                body: data.pagos_dia.map(p => [p.hora, p.cliente, p.metodo.toUpperCase(), fmt(p.monto)]),
                foot: [['','','TOTAL', fmt(data.pagos_dia.reduce((a,p)=>a+p.monto,0))]],
                theme: 'striped', headStyles: { fillColor: sky }, footStyles: { fontStyle:'bold' },
                columnStyles: { 3: { halign: 'right' } }, styles: { fontSize: 8 }
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        // Egresos
        if (printSections.egresos && data.egresos_detalle?.length > 0) {
            if (y > 230) { doc.addPage(); y = 20; }
            sectionHeader(`Egresos / Gastos (${data.egresos_detalle.length})`);
            autoTable(doc, {
                startY: y, margin: { left: M, right: M },
                head: [['Hora','Descripcion','Monto']],
                body: data.egresos_detalle.map(e => [
                    new Date(e.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),
                    e.descripcion, `-${fmt(e.monto)}`
                ]),
                foot: [['','TOTAL',`-${fmt(data.egresos_detalle.reduce((a,e)=>a+parseFloat(e.monto as any),0))}`]],
                theme: 'striped', headStyles: { fillColor: [200,50,50] as [number,number,number] }, footStyles: { fontStyle:'bold', textColor:[180,50,50] as [number,number,number] },
                columnStyles: { 2: { halign: 'right' } }, styles: { fontSize: 8 }
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        // Footer
        doc.setFontSize(7); doc.setFont('helvetica','normal');
        doc.setTextColor(150,150,150);
        doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, M, y + 4);
        doc.save(`Reporte_${label.replace(/\s/g,'_')}.pdf`);
    };

    /**
     * Export del detalle de almacen. El boton existia desde el principio pero recibia una
     * funcion vacia, asi que no hacia nada al pulsarlo.
     */
    const exportarAlmacenPDF = () => {
        if (!inventoryData) return;

        const doc = new jsPDF({ unit: 'mm', format: 'a4' }) as any;
        const M = 14;
        const fmt = (n: number) => `S/ ${Number(n || 0).toFixed(2)}`;

        doc.setFillColor(6, 78, 59);
        doc.rect(0, 0, 210, 26, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(15); doc.setFont('helvetica', 'bold');
        doc.text('REPORTE DE ALMACEN', M, 12);
        doc.setFontSize(8); doc.setFont('helvetica', 'normal');
        doc.text(`Periodo: ${getPeriodoLabel()}`, M, 19);

        doc.setTextColor(40, 40, 40);
        let y = 34;

        autoTable(doc, {
            startY: y,
            head: [['Producto', 'Vendidos', 'Ingresos', 'Costo', 'Ganancia']],
            body: (inventoryData.top_sellers || []).map((p: any) => [
                p.producto,
                `${p.vendidos} ud.`,
                fmt(p.ingresos),
                p.sin_costo && !p.costo ? 'Sin costo' : fmt(p.costo),
                p.margen,
            ]),
            theme: 'striped',
            headStyles: { fillColor: [16, 185, 129] as [number, number, number] },
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
            styles: { fontSize: 8 },
        });
        y = doc.lastAutoTable.finalY + 8;

        if ((inventoryData.bajas || []).length > 0) {
            autoTable(doc, {
                startY: y,
                head: [['Fecha', 'Producto', 'Motivo', 'Cant.', 'Costo', 'Registro']],
                body: inventoryData.bajas.map((b: any) => [
                    b.fecha, b.producto, b.motivo, b.cant, fmt(b.costo), b.registro,
                ]),
                foot: [['', '', '', 'TOTAL', fmt(inventoryData.total_perdida || 0), '']],
                theme: 'striped',
                headStyles: { fillColor: [200, 50, 50] as [number, number, number] },
                footStyles: { fontStyle: 'bold', textColor: [180, 50, 50] as [number, number, number] },
                columnStyles: { 3: { halign: 'center' }, 4: { halign: 'right' } },
                styles: { fontSize: 8 },
            });
            y = doc.lastAutoTable.finalY + 8;
        }

        if (y > 230) { doc.addPage(); y = 20; }

        autoTable(doc, {
            startY: y,
            head: [['Producto', 'Stock actual', 'Minimo', 'Estado']],
            body: (inventoryData.stock_status || []).map((s: any) => [s.producto, s.actual, s.minimo, s.status]),
            theme: 'striped',
            headStyles: { fillColor: [14, 165, 233] as [number, number, number] },
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' } },
            styles: { fontSize: 8 },
        });

        doc.setFontSize(7); doc.setTextColor(150, 150, 150);
        doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, M, doc.lastAutoTable.finalY + 6);
        doc.save('Reporte_Almacen.pdf');
    };

    if (showDetailedReport && inventoryData) {
        return <InventoryDetailedReport data={inventoryData} onBack={() => setShowDetailedReport(false)} exportToPDF={exportarAlmacenPDF} />;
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
            name: c.item ? (c.item.length > 20 ? c.item.substring(0, 20) + '...' : c.item) : 'Sin Nombre',
            Cantidad: Number(c.total_cantidad)
        }));

    const maxCantidad = topConsumos.length > 0 ? Math.max(...topConsumos.map(c => c.Cantidad)) : 1;

    const pagosMetodo = data.pagos_metodo?.map(m => ({
        name: m.medio_pago.toUpperCase(),
        value: Number(m.total)
    })) || [];



    const chartGanancias = data.desglose_auditoria?.tipo === 'dias'
        ? completeDatos.map((d: any) => ({
            name: new Date(d.fecha + 'T00:00:00').toLocaleDateString([], {day: '2-digit', month: 'short'}),
            Ganancia: d.neto
        }))
        : data.desglose_auditoria?.datos.map((t: any) => ({
            name: `Turno #${t.id} (${(t.cajero || 'Cajero').split(' ')[0]})`,
            Ganancia: (t.ventas_efectivo + t.ventas_digital) - t.egresos
        })) || [];

    return (
        <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">

            {/* Print Options Modal */}
            {showPrintOptions && (
                <div className="fixed inset-0 z-[600] bg-emerald-950/40 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-sm overflow-hidden">
                        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center border border-sky-100">
                                    {printAction === 'print80' ? <Printer size={16} className="text-sky-600" /> : <FileText size={16} className="text-sky-600" />}
                                </div>
                                <div>
                                    <p className="text-sm font-black text-gray-800">{printAction === 'print80' ? 'Imprimir 80mm' : 'Exportar PDF A4'}</p>
                                    <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Selecciona las secciones a incluir</p>
                                </div>
                            </div>
                            <button onClick={() => setShowPrintOptions(false)} className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-all">
                                <X size={14} />
                            </button>
                        </div>
                        <div className="p-5 space-y-2">
                            {REPORT_SECTION_LABELS.map(({ key, label, sub }) => (
                                <button
                                    key={key}
                                    onClick={() => togglePrintSection(key)}
                                    className={`w-full flex items-start gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                                        printSections[key]
                                            ? 'border-sky-200 bg-sky-50/50 text-sky-700'
                                            : 'border-gray-100 bg-gray-50/50 text-gray-500'
                                    }`}
                                >
                                    {printSections[key]
                                        ? <CheckSquare size={16} className="text-sky-500 shrink-0 mt-0.5" />
                                        : <Square size={16} className="text-gray-300 shrink-0 mt-0.5" />}
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-wide">{label}</p>
                                        {sub && <p className="text-[9px] text-gray-400 mt-0.5">{sub}</p>}
                                    </div>
                                </button>
                            ))}
                        </div>
                        <div className="px-5 pb-5 flex gap-3">
                            <button
                                onClick={() => setShowPrintOptions(false)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-500 text-xs font-black uppercase tracking-wider hover:bg-gray-50 transition-all"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={confirmPrint}
                                className="flex-1 py-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider transition-all active:scale-95 shadow-lg shadow-sky-500/20 flex items-center justify-center gap-2"
                            >
                                {printAction === 'print80' ? <Printer size={14} /> : <FileText size={14} />}
                                {printAction === 'print80' ? 'Imprimir' : 'Descargar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Header y Filtros */}
            <div className="flex flex-col gap-4 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-gray-800 tracking-tight">Dashboard Estadístico</h1>
                        <p className="text-sm font-medium text-gray-500">Métricas y rendimiento financiero en tiempo real</p>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2">
                        {['SESIÓN', 'HOY', 'AYER', 'ESTA SEMANA', 'MES', 'PERSONALIZADO'].map(p => (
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
                        <button
                            onClick={() => openPrintOptions('print80')}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-900 text-white transition-all active:scale-95 text-[10px] font-black uppercase tracking-wide shadow-sm"
                            title="Imprimir 80mm"
                        >
                            <Printer size={14} /> 80mm
                        </button>
                        <button
                            onClick={() => openPrintOptions('pdfA4')}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white transition-all active:scale-95 text-[10px] font-black uppercase tracking-wide shadow-sm"
                            title="Descargar PDF A4"
                        >
                            <FileText size={14} /> PDF A4
                        </button>
                        <button onClick={() => setShowDetailedReport(true)} className="p-2.5 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors border border-amber-100" title="Detalle Inventario">
                            <ShoppingBag size={18} />
                        </button>
                        {esAdmin && (
                            <button
                                onClick={() => setVerGanancias(!verGanancias)}
                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all active:scale-95 text-[10px] font-black uppercase tracking-wide shadow-sm border ${
                                    verGanancias
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100'
                                }`}
                                title="Ver cuánto se está ganando de verdad"
                            >
                                <TrendingUp size={14} /> Ganancias
                            </button>
                        )}
                    </div>
                </div>

                {periodo === 'MES' && (
                    <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-gray-100 animate-fade-in">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-gray-400 uppercase tracking-wider">Seleccionar Mes:</span>
                            <select
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 outline-none focus:border-sky-300 transition-colors bg-white cursor-pointer"
                            >
                                {['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'].map((m, i) => (
                                    <option key={i} value={i}>{m}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-gray-400 uppercase tracking-wider">Año:</span>
                            <select
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(Number(e.target.value))}
                                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 outline-none focus:border-sky-300 transition-colors bg-white cursor-pointer"
                            >
                                {[2025, 2026, 2027].map(y => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {periodo === 'PERSONALIZADO' && (
                    <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-gray-100 animate-fade-in">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-gray-400 uppercase tracking-wider">Desde:</span>
                            <input
                                type="date"
                                value={startDatePicker}
                                onChange={(e) => setStartDatePicker(e.target.value)}
                                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 outline-none focus:border-sky-300 transition-colors"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-gray-400 uppercase tracking-wider">Hasta:</span>
                            <input
                                type="date"
                                value={endDatePicker}
                                onChange={(e) => setEndDatePicker(e.target.value)}
                                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 outline-none focus:border-sky-300 transition-colors"
                            />
                        </div>
                        <button
                            onClick={fetchReport}
                            className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-sky-500/10 active:scale-95"
                        >
                            Filtrar Rango
                        </button>
                    </div>
                )}
            </div>

            {/* Ganancias del periodo. Va arriba de todo cuando se activa: es la pregunta
                que el dueno abre a responder, y el resto del reporte queda debajo. */}
            {verGanancias && esAdmin && rangoActivo && (
                <GananciasPanel desde={rangoActivo.desde} hasta={rangoActivo.hasta} />
            )}

            {/* KPIs Principales */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-sky-50 text-sky-500 rounded-2xl flex items-center justify-center border border-sky-100"><TrendingUp size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Ingresos Totales</p>
                            <p className="text-2xl font-black text-gray-800 tracking-tighter">S/ {(data.ventas_total || 0).toFixed(2)}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100"><TrendingDown size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Egresos / Gastos</p>
                            <p className="text-2xl font-black text-gray-800 tracking-tighter">S/ {(data.egresos_total || 0).toFixed(2)}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-emerald-50 text-emerald-500 rounded-2xl flex items-center justify-center border border-emerald-100"><DollarSign size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Balance Neto</p>
                            <p className="text-2xl font-black text-gray-800 tracking-tighter">S/ {(data.balance_actual || 0).toFixed(2)}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-violet-50 text-violet-500 rounded-2xl flex items-center justify-center border border-violet-100"><Users size={24} /></div>
                        <div>
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Visitas Totales</p>
                            <p className="text-2xl font-black text-gray-800 tracking-tighter">{data.visitas_resumen?.total_visitas || 0}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Gráficos Recharts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Gráfico de Líneas: Tops */}
                {/* Gráfico de Evolución de Ganancias */}
                <div className="lg:col-span-2 bg-white p-6 rounded-[2.5rem] border border-gray-100 shadow-sm">
                    <h3 className="text-sm font-black text-gray-700 mb-6 flex items-center gap-2 uppercase tracking-wide">
                        <TrendingUp size={18} className="text-emerald-500" />
                        Evolución de Ganancias (Rendimiento Neto)
                    </h3>
                    <div className="h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartGanancias} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
                                <defs>
                                    <linearGradient id="colorGanancia" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                                <RechartsTooltip
                                    contentStyle={{ borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)', fontWeight: 'bold', fontSize: '13px' }}
                                />
                                <Area type="monotone" dataKey="Ganancia" stroke="#10b981" fill="url(#colorGanancia)" strokeWidth={3} dot={{ r: 6, fill: '#10b981', stroke: '#fff', strokeWidth: 3 }} activeDot={{ r: 8, stroke: '#10b981', strokeWidth: 2 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Gráfico Circular: Medios de Pago */}
                <div className="bg-white p-6 rounded-[2.5rem] border border-gray-100 shadow-sm flex flex-col">
                    <h3 className="text-sm font-black text-gray-700 mb-2 flex items-center gap-2 uppercase tracking-wide">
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

            {/* Ranking de Productos Más Vendidos */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm">
                <h3 className="text-sm font-black text-gray-700 mb-6 flex items-center gap-2 uppercase tracking-wide">
                    <ShoppingBag size={18} className="text-sky-500" />
                    Top de Productos Más Demandados (Estilo Sauna Tropical)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-5 flex flex-col justify-center">
                        {topConsumos.map((c, idx) => {
                            const pct = maxCantidad > 0 ? (Number(c.Cantidad) / maxCantidad) * 100 : 0;
                            return (
                                <div key={idx} className="space-y-2">
                                    <div className="flex justify-between items-center text-xs font-black">
                                        <span className="text-gray-700 uppercase tracking-tight">{c.name}</span>
                                        <span className="text-emerald-600 font-mono">{c.Cantidad} unidades</span>
                                    </div>
                                    <div className="w-full h-3 bg-emerald-50 rounded-full overflow-hidden border border-emerald-100/30">
                                        <div 
                                            className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 rounded-full transition-all duration-500" 
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                        {topConsumos.length === 0 && (
                            <div className="py-10 text-center text-gray-300 font-bold uppercase tracking-widest text-xs">Sin consumos en este periodo</div>
                        )}
                    </div>
                    
                    <div className="bg-emerald-50/50 border border-emerald-100/50 p-6 rounded-3xl flex flex-col justify-center space-y-2">
                        <h4 className="text-xs font-black text-emerald-900 uppercase tracking-wider">💡 Sugerencia del Sistema</h4>
                        <p className="text-xs text-emerald-800 font-medium leading-relaxed">
                            Los productos listados arriba representan las mayores fuentes de transacciones del periodo. Asegúrate de contar con stock suficiente de estos artículos en barra y vestidores para maximizar las ventas diarias.
                        </p>
                    </div>
                </div>
            </div>

            {/* Cuadro Diario de Caja / Turnos (Boceto PDF) */}
            <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
                    <h3 className="text-sm font-black text-gray-700 flex items-center gap-2 uppercase tracking-wide">
                        <Activity size={16} className="text-sky-500" />
                        {data.desglose_auditoria?.tipo === 'turnos' ? 'Auditoría de Turnos de Caja' : 'Cuadro Diario de Caja'}
                    </h3>
                    <span className="text-xs font-black uppercase tracking-wider text-gray-400">Periodo actual: {periodo}</span>
                </div>
                <div className="p-6 overflow-x-auto">
                    {data.desglose_auditoria?.datos && data.desglose_auditoria.datos.length > 0 ? (
                        <table className="w-full text-left border-collapse">
                            {data.desglose_auditoria.tipo === 'turnos' ? (
                                <>
                                    <thead>
                                        <tr className="border-b border-gray-100 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                            <th className="pb-4">Turno ID</th>
                                            <th className="pb-4">Cajero</th>
                                            <th className="pb-4">Apertura / Cierre</th>
                                            <th className="pb-4 text-right">Inicial</th>
                                            <th className="pb-4 text-right">Ef. Ventas</th>
                                            <th className="pb-4 text-right">Yape / Dig.</th>
                                            <th className="pb-4 text-right">Gastos</th>
                                            <th className="pb-4 text-right">Diferencia</th>
                                            <th className="pb-4 text-center">Estado</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 text-sm font-bold text-gray-700">
                                        {data.desglose_auditoria.datos.map((t: any) => (
                                            <tr key={t.id} className="hover:bg-gray-50/50">
                                                <td className="py-4 text-sky-600 font-mono">#{t.id}</td>
                                                <td className="py-4">{t.cajero}</td>
                                                <td className="py-4 text-xs font-semibold text-gray-500">
                                                    <div>Apertura: {new Date(t.apertura).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
                                                    {t.cierre ? (
                                                        <div>Cierre: {new Date(t.cierre).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
                                                    ) : (
                                                        <div className="text-emerald-500 font-black uppercase text-[9px] tracking-wider">Activo</div>
                                                    )}
                                                </td>
                                                <td className="py-4 text-right font-mono">S/ {t.monto_inicial.toFixed(2)}</td>
                                                <td className="py-4 text-right text-emerald-600 font-mono">+S/ {t.ventas_efectivo.toFixed(2)}</td>
                                                <td className="py-4 text-right text-violet-600 font-mono">+S/ {t.ventas_digital.toFixed(2)}</td>
                                                <td className="py-4 text-right text-rose-500 font-mono">-S/ {t.egresos.toFixed(2)}</td>
                                                <td className={`py-4 text-right font-mono ${t.diferencia === null ? 'text-gray-400' : t.diferencia === 0 ? 'text-emerald-600' : t.diferencia > 0 ? 'text-sky-600' : 'text-rose-500'}`}>
                                                    {t.diferencia !== null ? `S/ ${t.diferencia.toFixed(2)}` : 'N/A'}
                                                </td>
                                                <td className="py-4 text-center">
                                                    <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md ${t.estado === 'abierta' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-gray-100 text-gray-600'}`}>
                                                        {t.estado}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </>
                            ) : (
                                <>
                                    <thead>
                                        <tr className="border-b border-gray-100 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                            <th className="pb-4">Fecha</th>
                                            <th className="pb-4 text-right">Efectivo (Ventas)</th>
                                            <th className="pb-4 text-right">Yape / Digital</th>
                                            <th className="pb-4 text-right">Gastos / Egresos</th>
                                            <th className="pb-4 text-right">Neto Diario</th>
                                            <th className="pb-4 text-center">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 text-sm font-bold text-gray-700">
                                        {completeDatos.map((d: any) => (
                                            <tr key={d.fecha} className="hover:bg-gray-50/50">
                                                <td className="py-4 text-gray-800">{new Date(d.fecha + 'T00:00:00').toLocaleDateString([], {weekday: 'short', day: '2-digit', month: 'short'})}</td>
                                                <td className="py-4 text-right text-emerald-600 font-mono">+S/ {d.efectivo.toFixed(2)}</td>
                                                <td className="py-4 text-right text-violet-600 font-mono">+S/ {d.yape.toFixed(2)}</td>
                                                <td className="py-4 text-right text-rose-500 font-mono">-S/ {d.gastos.toFixed(2)}</td>
                                                <td className="py-4 text-right text-gray-900 font-black font-mono">S/ {d.neto.toFixed(2)}</td>
                                                <td className="py-4 text-center">
                                                    <button
                                                        onClick={() => {
                                                            const filtered = data.egresos_detalle.filter(e => {
                                                                const eg = new Date(e.created_at);
                                                                const y = eg.getFullYear();
                                                                const m = String(eg.getMonth() + 1).padStart(2, '0');
                                                                const dy = String(eg.getDate()).padStart(2, '0');
                                                                return `${y}-${m}-${dy}` === d.fecha;
                                                            });
                                                            setSelectedDayExpenses(filtered);
                                                            setSelectedDayLabel(d.fecha);
                                                            setShowExpensesModal(true);
                                                        }}
                                                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors text-xs font-black uppercase tracking-wider inline-flex items-center gap-1"
                                                    >
                                                        <Eye size={12} /> Ver Gastos
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </>
                            )}
                        </table>
                    ) : (
                        <div className="py-10 text-center text-gray-300 font-bold uppercase tracking-widest text-xs">Sin registros de auditoría en este periodo</div>
                    )}
                </div>
            </div>

            {/* Tablas Inferiores */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Ingresos Recientes */}
                <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                    <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                        <h3 className="text-sm font-black text-gray-700 flex items-center gap-2 uppercase tracking-wide">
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
                                            <td className="px-5 py-3.5 text-sm font-bold text-gray-700">{p.cliente || 'Ticket Libre'}</td>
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
                        <h3 className="text-sm font-black text-gray-700 flex items-center gap-2 uppercase tracking-wide">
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
                                            <td className="px-6 py-4 text-sm font-bold text-gray-700">{e.descripcion}</td>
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

            {/* Modal de Auditoría */}
            {showAuditModal && (
                <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in">
                    <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-2xl w-full max-w-5xl max-h-[85vh] overflow-hidden flex flex-col">
                        <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-500 border border-sky-100">
                                    <Activity size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-gray-800 tracking-tight">
                                        {data.desglose_auditoria?.tipo === 'turnos' ? 'Auditoría de Turnos de Caja' : 'Cuadro Diario de Caja'}
                                    </h3>
                                    <p className="text-xs text-gray-500 font-medium">Periodo: {periodo} ({data.desglose_auditoria?.tipo === 'turnos' ? data.desglose_auditoria?.datos.length : completeDatos.length} registros)</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowAuditModal(false)}
                                className="w-10 h-10 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-all"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-8 overflow-y-auto custom-scrollbar flex-1">
                            {((data.desglose_auditoria?.tipo === 'turnos' ? data.desglose_auditoria?.datos : completeDatos) || []).length > 0 ? (
                                <table className="w-full text-left border-collapse">
                                    {data.desglose_auditoria?.tipo === 'turnos' ? (
                                        <>
                                            <thead>
                                                <tr className="border-b border-gray-100 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                                    <th className="pb-4">Turno ID</th>
                                                    <th className="pb-4">Cajero</th>
                                                    <th className="pb-4">Apertura / Cierre</th>
                                                    <th className="pb-4 text-right">Inicial</th>
                                                    <th className="pb-4 text-right">Ef. Ventas</th>
                                                    <th className="pb-4 text-right">Yape / Dig.</th>
                                                    <th className="pb-4 text-right">Gastos</th>
                                                    <th className="pb-4 text-right">Diferencia</th>
                                                    <th className="pb-4 text-center">Estado</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50 text-sm font-bold text-gray-700">
                                                {data.desglose_auditoria.datos.map((t: any) => (
                                                    <tr key={t.id} className="hover:bg-gray-50/50">
                                                        <td className="py-4 text-sky-600 font-mono">#{t.id}</td>
                                                        <td className="py-4">{t.cajero}</td>
                                                        <td className="py-4 text-xs font-semibold text-gray-500">
                                                            <div>Apertura: {new Date(t.apertura).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
                                                            {t.cierre ? (
                                                                <div>Cierre: {new Date(t.cierre).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
                                                            ) : (
                                                                <div className="text-emerald-500 font-black uppercase text-[9px] tracking-wider">Activo</div>
                                                            )}
                                                        </td>
                                                        <td className="py-4 text-right font-mono">S/ {t.monto_inicial.toFixed(2)}</td>
                                                        <td className="py-4 text-right text-emerald-600 font-mono">+S/ {t.ventas_efectivo.toFixed(2)}</td>
                                                        <td className="py-4 text-right text-violet-600 font-mono">+S/ {t.ventas_digital.toFixed(2)}</td>
                                                        <td className="py-4 text-right text-rose-500 font-mono">-S/ {t.egresos.toFixed(2)}</td>
                                                        <td className={`py-4 text-right font-mono ${t.diferencia === null ? 'text-gray-400' : t.diferencia === 0 ? 'text-emerald-600' : t.diferencia > 0 ? 'text-sky-600' : 'text-rose-500'}`}>
                                                            {t.diferencia !== null ? `S/ ${t.diferencia.toFixed(2)}` : 'N/A'}
                                                        </td>
                                                        <td className="py-4 text-center">
                                                            <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md ${t.estado === 'abierta' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-gray-100 text-gray-600'}`}>
                                                                {t.estado}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </>
                                    ) : (
                                        <>
                                            <thead>
                                                <tr className="border-b border-gray-100 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                                    <th className="pb-4">Fecha</th>
                                                    <th className="pb-4 text-right">Efectivo (Ventas)</th>
                                                    <th className="pb-4 text-right">Yape / Digital</th>
                                                    <th className="pb-4 text-right">Gastos / Egresos</th>
                                                    <th className="pb-4 text-right">Neto Diario</th>
                                                    <th className="pb-4 text-center">Acciones</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50 text-sm font-bold text-gray-700">
                                                {completeDatos.map((d: any) => (
                                                    <tr key={d.fecha} className="hover:bg-gray-50/50">
                                                        <td className="py-4 text-gray-800">{new Date(d.fecha + 'T00:00:00').toLocaleDateString([], {weekday: 'short', day: '2-digit', month: 'short'})}</td>
                                                        <td className="py-4 text-right text-emerald-600 font-mono">+S/ {d.efectivo.toFixed(2)}</td>
                                                        <td className="py-4 text-right text-violet-600 font-mono">+S/ {d.yape.toFixed(2)}</td>
                                                        <td className="py-4 text-right text-rose-500 font-mono">-S/ {d.gastos.toFixed(2)}</td>
                                                        <td className="py-4 text-right text-gray-900 font-black font-mono">S/ {d.neto.toFixed(2)}</td>
                                                        <td className="py-4 text-center">
                                                            <button
                                                                onClick={() => {
                                                                    const filtered = data.egresos_detalle.filter(e => {
                                                                        const eg = new Date(e.created_at);
                                                                        const y = eg.getFullYear();
                                                                        const m = String(eg.getMonth() + 1).padStart(2, '0');
                                                                        const dy = String(eg.getDate()).padStart(2, '0');
                                                                        return `${y}-${m}-${dy}` === d.fecha;
                                                                    });
                                                                    setSelectedDayExpenses(filtered);
                                                                    setSelectedDayLabel(d.fecha);
                                                                    setShowExpensesModal(true);
                                                                }}
                                                                className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors text-xs font-black uppercase tracking-wider inline-flex items-center gap-1"
                                                            >
                                                                <Eye size={12} /> Ver Gastos
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </>
                                    )}
                                </table>
                            ) : (
                                <div className="py-20 text-center text-gray-300 font-bold uppercase tracking-widest text-xs">Sin movimientos para auditar en este periodo</div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Secundario: Detalle de Gastos por Día */}
            {showExpensesModal && (
                <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in">
                    <div className="bg-white rounded-[2rem] border border-gray-100 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
                        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-rose-50/50">
                            <h4 className="text-base font-black text-rose-950 uppercase tracking-wider flex items-center gap-2">
                                <TrendingDown size={18} className="text-rose-500" />
                                Egresos del Día ({selectedDayLabel})
                            </h4>
                            <button
                                onClick={() => setShowExpensesModal(false)}
                                className="w-8 h-8 rounded-lg bg-white/50 text-gray-500 hover:bg-white flex items-center justify-center transition-all border border-rose-100"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-6 max-h-[60vh] overflow-y-auto custom-scrollbar">
                            {selectedDayExpenses.length > 0 ? (
                                <div className="space-y-4">
                                    {selectedDayExpenses.map((e, idx) => (
                                        <div key={idx} className="p-4 rounded-2xl bg-rose-50/30 border border-rose-100/50 flex justify-between items-center">
                                            <div>
                                                <p className="text-sm font-bold text-gray-800">{e.descripcion}</p>
                                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                                    Hora: {new Date(e.created_at).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                                                </span>
                                            </div>
                                            <p className="text-base font-black text-rose-500 tabular-nums">S/ {parseFloat(e.monto.toString()).toFixed(2)}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="py-10 text-center text-gray-300 font-bold uppercase tracking-widest text-xs">No se registraron gastos en esta fecha</div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ReportesModulo;
