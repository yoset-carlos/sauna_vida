import { sanearImpresion } from '../../utils/impresionSegura';
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Printer, X, Loader2, TrendingUp, CheckSquare, Square, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { filasConteo, type DesgloseEfectivo } from '../../utils/denominaciones';

interface ActaData {
    caja_info: {
        id: number;
        fecha_apertura: string;
        fecha_cierre: string | null;
        monto_inicial: number;
        admin_name: string;
        estado: string;
        // El backend ya mandaba los tres primeros; el acta simplemente no los leía,
        // así que el cuadre impreso omitía lo contado y el descuadre.
        saldo_fisico?: number | null;
        diferencia?: number;
        observaciones?: string | null;
        desglose_efectivo?: DesgloseEfectivo | null;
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

interface PrintSections {
    cuadre: boolean;
    /** Esperado vs contado, diferencia y el conteo de billetes y monedas. */
    arqueo: boolean;
    cobros: boolean;
    egresos: boolean;
    visitas: boolean;
    productos: boolean;
    metodos: boolean;
}

interface ActaCierreModalProps {
    cajaId: number;
    onClose: () => void;
}

// ─── Helper: build 80mm thermal HTML ─────────────────────────────────────────
const build80mmHTML = (data: ActaData, sections: PrintSections): string => {
    const { caja_info, pagos_metodo, ventas_total, egresos_total, balance_actual } = data;
    const fmt = (n: number | string) => `S/ ${parseFloat(n as any).toFixed(2)}`;
    const fecha = new Date(caja_info.fecha_apertura).toLocaleDateString('es-PE');
    const apertura = new Date(caja_info.fecha_apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const cierre = caja_info.fecha_cierre
        ? new Date(caja_info.fecha_cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '--';

    let html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Acta de Cierre #${String(caja_info.id).padStart(5, '0')}</title>
  <style>
    @page { size: 80mm 9999mm; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; page-break-inside: avoid !important; }
    html, body { height: fit-content !important; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      font-weight: bold;
      width: 80mm;
      padding: 1mm 5mm 2mm 5mm;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .right  { text-align: right; }
    .bold   { font-weight: bold; }
    .title  { font-size: 15px; font-weight: bold; letter-spacing: 2px; }
    .sub    { font-size: 9px; letter-spacing: 1px; }
    .divider { border-top: 1px dashed #000; margin: 3mm 0; }
    .divider-solid { border-top: 1px solid #000; margin: 2mm 0; }
    table { width: 100%; border-collapse: collapse; page-break-inside: avoid !important; }
    td, th { padding: 1mm 0; vertical-align: top; font-size: 10px; }
    th { font-weight: bold; font-size: 9px; }
    .section-title { font-weight: bold; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; margin: 3mm 0 1mm 0; }
    .total-row td { font-weight: bold; border-top: 1px solid #000; padding-top: 2mm; }
    .badge { font-size: 9px; letter-spacing: 1px; }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">SAUNA VIDA</div>
    <div class="sub">SISTEMA DE GESTION</div>
    <div class="sub">ACTA DE CIERRE</div>
    <div class="bold" style="font-size:13px; margin:1mm 0;">#${String(caja_info.id).padStart(5, '0')}</div>
  </div>
  <div class="divider"></div>
  <table>
    <tr><td class="bold">Fecha:</td><td class="right">${fecha}</td></tr>
    <tr><td class="bold">Apertura:</td><td class="right">${apertura} (${caja_info.admin_name})</td></tr>
    <tr><td class="bold">Cierre:</td><td class="right">${cierre} (${caja_info.admin_name})</td></tr>
    <tr><td class="bold">Estado:</td><td class="right badge">${caja_info.estado.toUpperCase()}</td></tr>
  </table>
`;

    // ── Cuadre Financiero ──────────────────────────────────────────────────────
    if (sections.cuadre) {
        html += `
  <div class="divider"></div>
  <div class="section-title">Cuadre Financiero</div>
  <table>
    <tr><td>Saldo Inicial:</td><td class="right">${fmt(caja_info.monto_inicial)}</td></tr>
    <tr><td>Ventas / Ingresos:</td><td class="right">+ ${fmt(ventas_total)}</td></tr>
    <tr><td>Egresos / Gastos:</td><td class="right">- ${fmt(egresos_total)}</td></tr>
  </table>
  <div class="divider-solid"></div>
  <table>
    <tr class="total-row">
      <td class="bold">SALDO TEORICO:</td>
      <td class="right bold">${fmt(balance_actual)}</td>
    </tr>
  </table>
`;
    }

    // ── Arqueo de Efectivo ─────────────────────────────────────────────────────
    // Solo si el turno se cerró con conteo: los cierres antiguos no lo tienen y la
    // sección se omite entera en vez de imprimir ceros.
    if (sections.arqueo && caja_info.saldo_fisico !== null && caja_info.saldo_fisico !== undefined) {
        const filas = filasConteo(caja_info.desglose_efectivo);
        const dif = caja_info.diferencia ?? 0;

        html += `
  <div class="divider"></div>
  <div class="section-title">Arqueo de Efectivo</div>
  <table>
    <tr><td>Esperado:</td><td class="right">${fmt(balance_actual)}</td></tr>
    <tr><td>Contado:</td><td class="right">${fmt(caja_info.saldo_fisico)}</td></tr>
    <tr class="total-row"><td class="bold">DIFERENCIA:</td><td class="right bold">${dif < 0 ? '-' : ''}${fmt(Math.abs(dif))}</td></tr>
  </table>
`;

        if (filas.length > 0) {
            // Solo las denominaciones con cantidad: once filas de ceros gastarían
            // cuatro centímetros de papel en cada cierre.
            html += `
  <div class="section-title">Conteo Fisico</div>
  <table>
`;
            filas.forEach(fila => {
                html += `<tr><td>${fila.etiqueta}</td><td class="right">x ${fila.cantidad}</td><td class="right">${fila.subtotal.toFixed(2)}</td></tr>`;
            });
            html += `
  </table>
  <div class="divider-solid"></div>
  <table><tr class="total-row"><td class="bold">TOTAL CONTADO:</td><td class="right bold">${fmt(caja_info.saldo_fisico)}</td></tr></table>
`;
        }
    }

    // ── Cobros ─────────────────────────────────────────────────────────────────
    if (sections.cobros && data.pagos_dia && data.pagos_dia.length > 0) {
        const totalCobros = data.pagos_dia.reduce((acc, p) => acc + p.monto, 0);
        html += `
  <div class="divider"></div>
  <div class="section-title">Cobros del Turno (${data.pagos_dia.length})</div>
  <table>
    <tr><th class="left">Hora</th><th>Cliente</th><th class="right">Metodo</th><th class="right">Monto</th></tr>
`;
        data.pagos_dia.forEach(p => {
            html += `<tr><td>${p.hora}</td><td>${p.cliente}</td><td class="right">${p.metodo}</td><td class="right">${fmt(p.monto)}</td></tr>`;
        });
        html += `
  </table>
  <div class="divider-solid"></div>
  <table><tr class="total-row"><td class="bold">Total Cobrado:</td><td class="right bold">${fmt(totalCobros)}</td></tr></table>
`;
    }

    // ── Egresos ────────────────────────────────────────────────────────────────
    if (sections.egresos && data.egresos_detalle && data.egresos_detalle.length > 0) {
        const totalEg = data.egresos_detalle.reduce((acc, e) => acc + parseFloat(e.monto as any), 0);
        html += `
  <div class="divider"></div>
  <div class="section-title">Egresos / Gastos (${data.egresos_detalle.length})</div>
  <table>
    <tr><th>Hora</th><th>Descripcion</th><th class="right">Monto</th></tr>
`;
        data.egresos_detalle.forEach(e => {
            const hora = new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            html += `<tr><td>${hora}</td><td>${e.descripcion}</td><td class="right">-${fmt(e.monto)}</td></tr>`;
        });
        html += `
  </table>
  <div class="divider-solid"></div>
  <table><tr class="total-row"><td class="bold">Total Egresos:</td><td class="right bold">-${fmt(totalEg)}</td></tr></table>
`;
    }

    // ── Visitas ────────────────────────────────────────────────────────────────
    if (sections.visitas && data.visitas_resumen) {
        html += `
  <div class="divider"></div>
  <div class="section-title">Resumen de Visitas</div>
  <table>
    <tr><td>Total Visitas:</td><td class="right bold">${data.visitas_resumen.total_visitas}</td></tr>
    <tr><td>Adultos:</td><td class="right">${data.visitas_resumen.adultos}</td></tr>
    <tr><td>Ninos:</td><td class="right">${data.visitas_resumen.ninos}</td></tr>
  </table>
`;
    }

    // ── Productos ──────────────────────────────────────────────────────────────
    if (sections.productos && data.consumos_resumen && data.consumos_resumen.length > 0) {
        html += `
  <div class="divider"></div>
  <div class="section-title">Productos / Servicios</div>
  <table>
    <tr><th>Item</th><th class="right">Cant</th><th class="right">Total</th></tr>
`;
        data.consumos_resumen.forEach(c => {
            html += `<tr><td>${c.item || 'Sin nombre'}</td><td class="right">x${c.total_cantidad}</td><td class="right">${fmt(c.total_monto)}</td></tr>`;
        });
        html += `</table>`;
    }

    // ── Metodos de Pago ────────────────────────────────────────────────────────
    if (sections.metodos && pagos_metodo.length > 0) {
        html += `
  <div class="divider"></div>
  <div class="section-title">Metodos de Pago</div>
  <table>
`;
        pagos_metodo.forEach(p => {
            html += `<tr><td>${p.medio_pago.toUpperCase()}:</td><td class="right bold">${fmt(p.total)}</td></tr>`;
        });
        html += `</table>`;
    }

    html += `
  <div class="divider"></div>
  <div class="center sub" style="margin-top:2mm; margin-bottom:2mm; page-break-after:avoid;">
    Generado: ${new Date().toLocaleString('es-PE')}
  </div>
</body>
</html>`;

    return html;
};

// ─── Helper: generate 80mm jsPDF ─────────────────────────────────────────────
const generate80mmPDF = (data: ActaData, sections: PrintSections) => {
    const { caja_info, pagos_metodo, ventas_total, egresos_total, balance_actual } = data;
    const fmt = (n: number | string) => `S/ ${parseFloat(n as any).toFixed(2)}`;
    const fecha = new Date(caja_info.fecha_apertura).toLocaleDateString('es-PE');
    const apertura = new Date(caja_info.fecha_apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const cierre = caja_info.fecha_cierre
        ? new Date(caja_info.fecha_cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '--';

    const PAGE_W = 80;
    const MARGIN = 5;
    const COL_W = PAGE_W - MARGIN * 2;
    const doc = new jsPDF({ unit: 'mm', format: [PAGE_W, 200], orientation: 'portrait' }) as any;

    const teal: [number, number, number] = [0, 150, 120];
    const dark: [number, number, number] = [30, 41, 59];

    let y = 8;

    const addTitle = (text: string, size = 10) => {
        doc.setFontSize(size);
        doc.setFont('helvetica', 'bold');
        doc.text(text, PAGE_W / 2, y, { align: 'center' });
        y += size * 0.5;
    };

    const addLine = (left: string, right: string, bold = false) => {
        doc.setFontSize(8);
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(left, MARGIN, y);
        doc.text(right, PAGE_W - MARGIN, y, { align: 'right' });
        y += 4;
    };

    const addDivider = (dashed = true) => {
        y += 1;
        doc.setDrawColor(120, 120, 120);
        if (dashed) {
            doc.setLineDashPattern([1, 1], 0);
        } else {
            doc.setLineDashPattern([], 0);
        }
        doc.line(MARGIN, y, PAGE_W - MARGIN, y);
        y += 3;
    };

    const addSectionTitle = (text: string) => {
        addDivider(true);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(teal[0], teal[1], teal[2]);
        doc.text(text.toUpperCase(), MARGIN, y);
        doc.setTextColor(0, 0, 0);
        y += 4;
    };

    const ensurePage = (needed = 15) => {
        if (y + needed > doc.internal.pageSize.getHeight() - 10) {
            doc.addPage([PAGE_W, 200]);
            y = 8;
        }
    };

    // Header
    doc.setFillColor(dark[0], dark[1], dark[2]);
    doc.rect(0, 0, PAGE_W, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('SAUNA VIDA', PAGE_W / 2, 8, { align: 'center' });
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.text('SISTEMA DE GESTION - ACTA DE CIERRE', PAGE_W / 2, 13, { align: 'center' });
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`#${String(caja_info.id).padStart(5, '0')}`, PAGE_W / 2, 18, { align: 'center' });

    y = 24;
    doc.setTextColor(0, 0, 0);

    addLine('Fecha:', fecha);
    addLine('Apertura:', `${apertura} (${caja_info.admin_name})`);
    addLine('Cierre:', `${cierre} (${caja_info.admin_name})`);
    addLine('Estado:', caja_info.estado.toUpperCase());

    // Cuadre Financiero
    if (sections.cuadre) {
        addSectionTitle('Cuadre Financiero');
        addLine('Saldo Inicial:', fmt(caja_info.monto_inicial));
        addLine('Ventas / Ingresos:', `+${fmt(ventas_total)}`);
        addLine('Egresos / Gastos:', `-${fmt(egresos_total)}`);
        addDivider(false);
        addLine('SALDO TEORICO:', fmt(balance_actual), true);
    }

    // Arqueo de Efectivo
    if (sections.arqueo && caja_info.saldo_fisico !== null && caja_info.saldo_fisico !== undefined) {
        const filas = filasConteo(caja_info.desglose_efectivo);
        const dif = caja_info.diferencia ?? 0;

        // La página es de 200mm y el conteo puede añadir varios centímetros.
        ensurePage(20 + filas.length * 4);
        addSectionTitle('Arqueo de Efectivo');
        addLine('Esperado:', fmt(balance_actual));
        addLine('Contado:', fmt(caja_info.saldo_fisico));
        addDivider(false);
        addLine('DIFERENCIA:', `${dif < 0 ? '-' : ''}${fmt(Math.abs(dif))}`, true);

        if (filas.length > 0) {
            addSectionTitle('Conteo Fisico');
            filas.forEach(fila => {
                addLine(`S/ ${fila.etiqueta}  x ${fila.cantidad}`, fila.subtotal.toFixed(2));
            });
            addDivider(false);
            addLine('TOTAL CONTADO:', fmt(caja_info.saldo_fisico), true);
        }
    }

    // Cobros
    if (sections.cobros && data.pagos_dia && data.pagos_dia.length > 0) {
        ensurePage(20);
        addSectionTitle(`Cobros del Turno (${data.pagos_dia.length})`);
        autoTable(doc, {
            startY: y,
            margin: { left: MARGIN, right: MARGIN },
            tableWidth: COL_W,
            head: [['Hora', 'Cliente', 'Met.', 'Monto']],
            body: data.pagos_dia.map(p => [p.hora, p.cliente, p.metodo, fmt(p.monto)]),
            theme: 'plain',
            styles: { fontSize: 7, cellPadding: 0.8, overflow: 'linebreak' },
            headStyles: { fontStyle: 'bold', fillColor: [240, 250, 245], textColor: dark },
            columnStyles: { 3: { halign: 'right' } },
            foot: [['', '', 'TOTAL', fmt(data.pagos_dia.reduce((a, p) => a + p.monto, 0))]],
            footStyles: { fontStyle: 'bold', fillColor: [240, 250, 245] },
        });
        y = doc.lastAutoTable.finalY + 3;
    }

    // Egresos
    if (sections.egresos && data.egresos_detalle && data.egresos_detalle.length > 0) {
        ensurePage(20);
        addSectionTitle(`Egresos / Gastos (${data.egresos_detalle.length})`);
        autoTable(doc, {
            startY: y,
            margin: { left: MARGIN, right: MARGIN },
            tableWidth: COL_W,
            head: [['Hora', 'Descripcion', 'Monto']],
            body: data.egresos_detalle.map(e => [
                new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                e.descripcion,
                `-${fmt(e.monto)}`
            ]),
            theme: 'plain',
            styles: { fontSize: 7, cellPadding: 0.8, overflow: 'linebreak' },
            headStyles: { fontStyle: 'bold', fillColor: [255, 245, 245], textColor: [180, 50, 50] as [number,number,number] },
            columnStyles: { 2: { halign: 'right' } },
            foot: [['', 'TOTAL', `-${fmt(data.egresos_detalle.reduce((a, e) => a + parseFloat(e.monto as any), 0))}`]],
            footStyles: { fontStyle: 'bold', textColor: [180, 50, 50] as [number,number,number] },
        });
        y = doc.lastAutoTable.finalY + 3;
    }

    // Visitas
    if (sections.visitas && data.visitas_resumen) {
        ensurePage(15);
        addSectionTitle('Resumen de Visitas');
        addLine('Total Visitas:', String(data.visitas_resumen.total_visitas), true);
        addLine('Adultos:', String(data.visitas_resumen.adultos));
        addLine('Ninos:', String(data.visitas_resumen.ninos));
    }

    // Productos
    if (sections.productos && data.consumos_resumen && data.consumos_resumen.length > 0) {
        ensurePage(20);
        addSectionTitle('Productos / Servicios');
        autoTable(doc, {
            startY: y,
            margin: { left: MARGIN, right: MARGIN },
            tableWidth: COL_W,
            head: [['Item', 'Cant', 'Total']],
            body: data.consumos_resumen.map(c => [c.item || 'Sin nombre', `x${c.total_cantidad}`, fmt(c.total_monto)]),
            theme: 'plain',
            styles: { fontSize: 7, cellPadding: 0.8, overflow: 'linebreak' },
            headStyles: { fontStyle: 'bold', fillColor: [240, 250, 245], textColor: dark },
            columnStyles: { 2: { halign: 'right' } },
        });
        y = doc.lastAutoTable.finalY + 3;
    }

    // Metodos de Pago
    if (sections.metodos && pagos_metodo.length > 0) {
        ensurePage(15);
        addSectionTitle('Metodos de Pago');
        pagos_metodo.forEach(p => addLine(p.medio_pago.toUpperCase() + ':', fmt(p.total), true));
    }

    // Footer
    addDivider(true);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);
    doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, PAGE_W / 2, y, { align: 'center' });

    doc.save(`Acta_Cierre_${caja_info.id}.pdf`);
};

// ─── PrintOptionsModal ────────────────────────────────────────────────────────
const SECTION_LABELS: { key: keyof PrintSections; label: string }[] = [
    { key: 'cuadre',   label: 'Cuadre Financiero' },
    { key: 'arqueo',   label: 'Arqueo de Efectivo' },
    { key: 'cobros',   label: 'Cobros / Boletas del turno' },
    { key: 'egresos',  label: 'Egresos / Gastos' },
    { key: 'visitas',  label: 'Resumen de Visitas' },
    { key: 'productos', label: 'Productos / Servicios' },
    { key: 'metodos',  label: 'Metodos de Pago' },
];

interface PrintOptionsModalProps {
    action: 'print' | 'pdf';
    sections: PrintSections;
    onToggle: (key: keyof PrintSections) => void;
    onConfirm: () => void;
    onCancel: () => void;
}

const PrintOptionsModal = ({ action, sections, onToggle, onConfirm, onCancel }: PrintOptionsModalProps) => (
    <div className="fixed inset-0 z-[600] bg-emerald-950/40 flex items-center justify-center p-4 animate-fade-in">
        <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center border border-emerald-100">
                        {action === 'print' ? <Printer size={16} className="text-emerald-600" /> : <FileText size={16} className="text-emerald-600" />}
                    </div>
                    <div>
                        <p className="text-sm font-black text-gray-800">{action === 'print' ? 'Imprimir 80mm' : 'Exportar PDF 80mm'}</p>
                        <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Selecciona las secciones a incluir</p>
                    </div>
                </div>
                <button onClick={onCancel} className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-all">
                    <X size={14} />
                </button>
            </div>
            <div className="p-5 space-y-2">
                {SECTION_LABELS.map(({ key, label }) => (
                    <button
                        key={key}
                        onClick={() => onToggle(key)}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                            sections[key]
                                ? 'border-emerald-200 bg-emerald-50/50 text-emerald-700'
                                : 'border-gray-100 bg-gray-50/50 text-gray-500'
                        }`}
                    >
                        {sections[key] ? (
                            <CheckSquare size={16} className="text-emerald-500 shrink-0" />
                        ) : (
                            <Square size={16} className="text-gray-300 shrink-0" />
                        )}
                        <span className="text-xs font-black uppercase tracking-wide">{label}</span>
                    </button>
                ))}
            </div>
            <div className="px-5 pb-5 flex gap-3">
                <button
                    onClick={onCancel}
                    className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-500 text-xs font-black uppercase tracking-wider hover:bg-gray-50 transition-all"
                >
                    Cancelar
                </button>
                <button
                    onClick={onConfirm}
                    className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider transition-all active:scale-95 shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
                >
                    {action === 'print' ? <Printer size={14} /> : <FileText size={14} />}
                    {action === 'print' ? 'Imprimir' : 'Descargar'}
                </button>
            </div>
        </div>
    </div>
);

// ─── Main Component ───────────────────────────────────────────────────────────
const ActaCierreModal = ({ cajaId, onClose }: ActaCierreModalProps) => {
    const [data, setData] = useState<ActaData | null>(null);
    const [loading, setLoading] = useState(true);
    const [printOptionsOpen, setPrintOptionsOpen] = useState(false);
    const [printAction, setPrintAction] = useState<'print' | 'pdf'>('print');
    const [printSections, setPrintSections] = useState<PrintSections>({
        cuadre: true,
        arqueo: true,
        cobros: true,
        egresos: true,
        visitas: true,
        productos: true,
        metodos: true,
    });

    useEffect(() => {
        api.get(`/reporte/caja/${cajaId}`)
            .then(res => setData(res.data))
            .catch(err => console.error(err))
            .finally(() => setLoading(false));
    }, [cajaId]);

    const openOptions = (action: 'print' | 'pdf') => {
        setPrintAction(action);
        setPrintOptionsOpen(true);
    };

    const toggleSection = (key: keyof PrintSections) => {
        setPrintSections(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const confirmPrint = () => {
        if (!data) return;
        setPrintOptionsOpen(false);

        if (printAction === 'print') {
            const html = build80mmHTML(data, printSections);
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
        } else {
            generate80mmPDF(data, printSections);
        }
    };

    if (loading) {
        return (
            <div className="fixed inset-0 z-[500] bg-emerald-950/40 flex items-center justify-center">
                <div className="bg-white p-12 rounded-[2.5rem] flex flex-col items-center gap-4">
                    <Loader2 className="w-12 h-12 animate-spin text-[#059669]" />
                    <p className="font-black text-[10px] uppercase tracking-[0.3em] text-gray-400">Generando Acta...</p>
                </div>
            </div>
        );
    }

    if (!data) return null;

    const { caja_info, pagos_metodo, ventas_total, egresos_total, balance_actual } = data;

    return (
        <>
            {printOptionsOpen && (
                <PrintOptionsModal
                    action={printAction}
                    sections={printSections}
                    onToggle={toggleSection}
                    onConfirm={confirmPrint}
                    onCancel={() => setPrintOptionsOpen(false)}
                />
            )}

            <div className="fixed inset-0 z-[400] bg-emerald-950/40 flex items-center justify-center p-4">
                <div className="bg-white w-full max-w-4xl rounded-[2.5rem] shadow-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
                    {/* Header Toolbar */}
                    <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                        <button onClick={onClose} className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-rose-50 hover:text-rose-500 transition-all">
                            <X size={20} />
                        </button>
                        <div className="flex gap-3">
                            <button
                                onClick={() => openOptions('print')}
                                className="flex items-center gap-2 bg-[#022c22] hover:bg-black text-white px-5 py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-lg shadow-gray-200"
                            >
                                <Printer size={14} /> Imprimir
                            </button>
                            <button
                                onClick={() => openOptions('pdf')}
                                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-lg shadow-emerald-500/20"
                            >
                                <TrendingUp size={14} /> PDF
                            </button>
                        </div>
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 overflow-y-auto p-10 custom-scrollbar">
                        <div className="max-w-3xl mx-auto space-y-10">
                            {/* Title & Info */}
                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-gray-100 pb-8 gap-6">
                                <div>
                                    <h1 className="text-4xl font-black text-[#022c22] tracking-tighter">SAUNA VIDA</h1>
                                    <p className="text-sm font-bold text-gray-400 uppercase tracking-widest mt-1">Sistema de Gestión</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-black text-gray-300 uppercase tracking-widest leading-none mb-1">Acta de Cierre</p>
                                    <p className="text-5xl font-black text-[#022c22] tracking-tighter">#{String(caja_info.id).padStart(5, '0')}</p>
                                </div>
                            </div>

                            {/* Datos de Operación */}
                            <section className="space-y-4">
                                <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#059669]">
                                    <span className="w-1 h-5 bg-[#059669] rounded-full"></span>
                                    Datos de Operación
                                </h3>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 bg-gray-50/50 p-6 rounded-3xl border border-gray-100">
                                    <div>
                                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">FECHA:</p>
                                        <p className="text-sm font-black text-[#022c22]">{new Date(caja_info.fecha_apertura).toLocaleDateString('es-PE')}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">APERTURA:</p>
                                        <p className="text-sm font-black text-[#022c22]">{new Date(caja_info.fecha_apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({caja_info.admin_name})</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">CIERRE:</p>
                                        <p className="text-sm font-black text-[#022c22]">
                                            {caja_info.fecha_cierre ? new Date(caja_info.fecha_cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'} ({caja_info.admin_name})
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">ESTADO:</p>
                                        <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest ${caja_info.estado === 'abierta' ? 'bg-[#059669]/10 text-[#059669]' : 'bg-sky-50 text-sky-600'}`}>
                                            {caja_info.estado}
                                        </span>
                                    </div>
                                </div>
                            </section>

                            {/* Resumen Financiero */}
                            <section className="space-y-4">
                                <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#059669]">
                                    <span className="w-1 h-5 bg-[#059669] rounded-full"></span>
                                    Resumen Financiero (Cuadre)
                                </h3>
                                <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                                <th className="px-6 py-4">Concepto</th>
                                                <th className="px-6 py-4 text-center text-[#059669]">Ingresos (+)</th>
                                                <th className="px-6 py-4 text-center text-rose-400">Egresos (-)</th>
                                                <th className="px-6 py-4 text-right">Saldo</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            <tr>
                                                <td className="px-6 py-4 text-base font-black text-[#022c22]">Saldo Inicial (Base)</td>
                                                <td className="px-6 py-4 text-center text-base font-black text-[#022c22]">S/ {parseFloat(caja_info.monto_inicial as any).toFixed(2)}</td>
                                                <td className="px-6 py-4 text-center text-gray-300">-</td>
                                                <td className="px-6 py-4 text-right text-base font-black text-[#022c22]">S/ {parseFloat(caja_info.monto_inicial as any).toFixed(2)}</td>
                                            </tr>
                                            <tr>
                                                <td className="px-6 py-4 text-base font-black text-[#022c22]">Ventas / Otros Ingresos</td>
                                                <td className="px-6 py-4 text-center text-base font-black text-[#059669]">S/ {parseFloat(ventas_total as any).toFixed(2)}</td>
                                                <td className="px-6 py-4 text-center text-gray-300">-</td>
                                                <td className="px-6 py-4 text-right text-base font-black text-[#022c22]">S/ {parseFloat(ventas_total as any).toFixed(2)}</td>
                                            </tr>
                                            <tr>
                                                <td className="px-6 py-4 text-base font-black text-[#022c22]">Egresos / Gastos</td>
                                                <td className="px-6 py-4 text-center text-gray-300">-</td>
                                                <td className="px-6 py-4 text-center text-base font-black text-rose-500">S/ {parseFloat(egresos_total as any).toFixed(2)}</td>
                                                <td className="px-6 py-4 text-right text-base font-black text-rose-500">- S/ {parseFloat(egresos_total as any).toFixed(2)}</td>
                                            </tr>
                                            <tr className="bg-[#022c22] text-white">
                                                <td className="px-6 py-5 text-sm font-black uppercase tracking-widest">Saldo Teórico (Sistema)</td>
                                                <td colSpan={2}></td>
                                                <td className="px-6 py-5 text-right text-xl font-black">S/ {parseFloat(balance_actual as any).toFixed(2)}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            {/*
                              * Arqueo. Sigue el estilo local de este archivo (hex a mano)
                              * a propósito: migrarlo a los tokens del sistema es un trabajo
                              * aparte, y media tabla en cada estilo se vería peor.
                              */}
                            {caja_info.saldo_fisico !== null && caja_info.saldo_fisico !== undefined && (
                                <section className="space-y-4">
                                    <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Arqueo de Efectivo</h3>
                                    <div className="rounded-3xl border border-gray-100 overflow-hidden">
                                        <table className="w-full text-left">
                                            <tbody className="divide-y divide-gray-100">
                                                <tr>
                                                    <td className="px-6 py-4 text-base font-black text-[#022c22]">Efectivo Contado (Físico)</td>
                                                    <td className="px-6 py-4 text-right text-base font-black text-[#022c22]">S/ {parseFloat(caja_info.saldo_fisico as any).toFixed(2)}</td>
                                                </tr>
                                                <tr>
                                                    <td className="px-6 py-4 text-base font-black text-[#022c22]">Diferencia (Sobrante/Faltante)</td>
                                                    <td className={`px-6 py-4 text-right text-base font-black ${(caja_info.diferencia || 0) < 0 ? 'text-rose-500' : 'text-[#059669]'}`}>
                                                        S/ {parseFloat((caja_info.diferencia || 0) as any).toFixed(2)}
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>

                                    {filasConteo(caja_info.desglose_efectivo).length > 0 && (
                                        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                                            {filasConteo(caja_info.desglose_efectivo).map(fila => (
                                                <div key={fila.centimos} className="px-3 py-2 rounded-2xl border border-gray-100 text-center">
                                                    <span className="block text-[9px] font-black uppercase tracking-widest text-gray-400">
                                                        S/ {fila.etiqueta} × {fila.cantidad}
                                                    </span>
                                                    <span className="block text-sm font-black text-[#022c22]">{fila.subtotal.toFixed(2)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            )}

                            {/* Cobros */}
                            {data.pagos_dia && data.pagos_dia.length > 0 && (
                                <section className="space-y-4">
                                    <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#059669]">
                                        <span className="w-1 h-5 bg-[#059669] rounded-full"></span>
                                        Registro de Boletas / Cobros ({data.pagos_dia.length} operaciones)
                                    </h3>
                                    <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                        <table className="w-full text-left">
                                            <thead>
                                                <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                                    <th className="px-5 py-4">N°</th>
                                                    <th className="px-5 py-4">Hora</th>
                                                    <th className="px-5 py-4">Cliente / Concepto</th>
                                                    <th className="px-5 py-4 text-center">Método</th>
                                                    <th className="px-5 py-4 text-right">Monto</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {data.pagos_dia.map((p, i) => (
                                                    <tr key={i} className="hover:bg-gray-50/30 transition-colors">
                                                        <td className="px-5 py-3.5 text-xs font-black text-gray-300">{String(i + 1).padStart(3, '0')}</td>
                                                        <td className="px-5 py-3.5 text-xs font-bold text-gray-500 tabular-nums">{p.hora}</td>
                                                        <td className="px-5 py-3.5 text-sm font-black text-[#022c22]">{p.cliente}</td>
                                                        <td className="px-5 py-3.5 text-center">
                                                            <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg ${p.metodo === 'efectivo' ? 'bg-emerald-50 text-emerald-600' : p.metodo === 'yape' ? 'bg-violet-50 text-violet-600' : 'bg-amber-50 text-amber-600'}`}>{p.metodo}</span>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right text-sm font-black text-[#059669] tabular-nums">+S/ {p.monto.toFixed(2)}</td>
                                                    </tr>
                                                ))}
                                                <tr className="bg-[#059669]/5">
                                                    <td colSpan={4} className="px-5 py-4 text-sm font-black text-[#022c22] uppercase tracking-widest">Total Cobrado</td>
                                                    <td className="px-5 py-4 text-right text-lg font-black text-[#059669] tabular-nums">S/ {data.pagos_dia.reduce((acc, p) => acc + p.monto, 0).toFixed(2)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {/* Egresos */}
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
                                                    <th className="px-5 py-4">N°</th>
                                                    <th className="px-5 py-4">Hora</th>
                                                    <th className="px-5 py-4">Descripción</th>
                                                    <th className="px-5 py-4 text-right">Monto</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {data.egresos_detalle.map((e, i) => (
                                                    <tr key={i} className="hover:bg-gray-50/30 transition-colors">
                                                        <td className="px-5 py-3.5 text-xs font-black text-gray-300">{String(i + 1).padStart(3, '0')}</td>
                                                        <td className="px-5 py-3.5 text-xs font-bold text-gray-500 tabular-nums">{new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                                                        <td className="px-5 py-3.5 text-sm font-bold text-[#022c22]">{e.descripcion}</td>
                                                        <td className="px-5 py-3.5 text-right text-sm font-black text-rose-500 tabular-nums">-S/ {parseFloat(e.monto as any).toFixed(2)}</td>
                                                    </tr>
                                                ))}
                                                <tr className="bg-rose-50/50">
                                                    <td colSpan={3} className="px-5 py-4 text-sm font-black text-[#022c22] uppercase tracking-widest">Total Egresos</td>
                                                    <td className="px-5 py-4 text-right text-lg font-black text-rose-500 tabular-nums">-S/ {data.egresos_detalle.reduce((acc, e) => acc + parseFloat(e.monto as any), 0).toFixed(2)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

                            {/* Visitas */}
                            {data.visitas_resumen && (
                                <section className="space-y-4">
                                    <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#059669]">
                                        <span className="w-1 h-5 bg-[#059669] rounded-full"></span>
                                        Resumen de Visitas
                                    </h3>
                                    <div className="grid grid-cols-3 gap-4">
                                        <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-sky-50 border border-sky-100">
                                            <p className="text-3xl font-black text-[#022c22] tracking-tighter">{data.visitas_resumen.total_visitas || 0}</p>
                                            <p className="text-[10px] font-black text-sky-500 uppercase tracking-[0.2em] mt-1">Visitas Totales</p>
                                        </div>
                                        <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-emerald-50 border border-emerald-100">
                                            <p className="text-3xl font-black text-[#022c22] tracking-tighter">{data.visitas_resumen.adultos || 0}</p>
                                            <p className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.2em] mt-1">Adultos</p>
                                        </div>
                                        <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-amber-50 border border-amber-100">
                                            <p className="text-3xl font-black text-[#022c22] tracking-tighter">{data.visitas_resumen.ninos || 0}</p>
                                            <p className="text-[10px] font-black text-amber-500 uppercase tracking-[0.2em] mt-1">Niños</p>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Productos */}
                            <section className="space-y-4">
                                <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#059669]">
                                    <span className="w-1 h-5 bg-[#059669] rounded-full"></span>
                                    Resumen por Productos / Servicios
                                </h3>
                                <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="bg-gray-50/50 text-[9px] font-black uppercase tracking-widest text-gray-400 border-b border-gray-100">
                                                <th className="px-6 py-4">Ítem</th>
                                                <th className="px-6 py-4 text-center">Cant.</th>
                                                <th className="px-6 py-4 text-right">Monto Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {data.consumos_resumen?.map((c, i) => (
                                                <tr key={i} className="hover:bg-gray-50/30 transition-colors">
                                                    <td className="px-6 py-4 text-sm font-black text-[#022c22]">{c.item || 'Sin nombre'}</td>
                                                    <td className="px-6 py-4 text-center text-xs font-bold text-gray-500">x{c.total_cantidad}</td>
                                                    <td className="px-6 py-4 text-right text-sm font-black text-[#022c22]">S/ {parseFloat(c.total_monto).toFixed(2)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            {/* Métodos de Pago */}
                            <section className="space-y-4">
                                <h3 className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-[#059669]">
                                    <span className="w-1 h-5 bg-[#059669] rounded-full"></span>
                                    Desglose por Método de Pago
                                </h3>
                                <div className="grid grid-cols-2 gap-4">
                                    {pagos_metodo.map((p, i) => (
                                        <div key={i} className="flex flex-col items-center justify-center p-6 rounded-3xl bg-[#059669]/5 border border-[#059669]/10">
                                            <p className="text-[10px] font-black text-[#059669] uppercase tracking-[0.3em] mb-2">{p.medio_pago}</p>
                                            <p className="text-3xl font-black text-[#022c22] tracking-tighter">S/ {parseFloat(p.total).toFixed(2)}</p>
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
                    <div className="h-2 bg-[#059669]"></div>
                </div>
            </div>
        </>
    );
};

export default ActaCierreModal;
