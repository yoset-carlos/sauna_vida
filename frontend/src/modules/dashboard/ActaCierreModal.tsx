import { sanearImpresion } from '../../utils/impresionSegura';
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Printer, Loader2, TrendingUp, TrendingDown, CheckSquare, Square, FileText, User, Clock, Wallet, Scale, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Boton, Insignia, Modal, Tabs, cx } from '../../ui';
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

type Detalle = 'cobros' | 'gastos' | 'productos' | 'visitas';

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
    <Modal
        nivel="modalAlto"
        ancho="sm"
        onCerrar={onCancel}
        tono="crear"
        titulo={action === 'print' ? 'Imprimir 80 mm' : 'Exportar PDF 80 mm'}
        subtitulo="Elige qué secciones incluir"
        icono={action === 'print' ? <Printer size={20} /> : <FileText size={20} />}
        pie={
            <>
                <Boton tono="neutro" variante="suave" onClick={onCancel}>Cancelar</Boton>
                <Boton tono="crear" icono={action === 'print' ? <Printer size={16} /> : <FileText size={16} />} onClick={onConfirm}>
                    {action === 'print' ? 'Imprimir' : 'Descargar'}
                </Boton>
            </>
        }
    >
        <div className="space-y-2">
            {SECTION_LABELS.map(({ key, label }) => (
                <button
                    key={key}
                    type="button"
                    onClick={() => onToggle(key)}
                    aria-pressed={sections[key]}
                    className={cx(
                        'w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left active:scale-[0.98]',
                        sections[key]
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-gray-200 bg-white text-gray-500 hover:border-emerald-200 hover:bg-emerald-50/40',
                    )}
                >
                    {sections[key]
                        ? <CheckSquare size={18} className="text-emerald-600 shrink-0" />
                        : <Square size={18} className="text-gray-300 shrink-0" />}
                    <span className="text-sm font-bold">{label}</span>
                </button>
            ))}
        </div>
    </Modal>
);
// ─── Main Component ───────────────────────────────────────────────────────────
const ActaCierreModal = ({ cajaId, onClose }: ActaCierreModalProps) => {
    const [data, setData] = useState<ActaData | null>(null);
    const [loading, setLoading] = useState(true);
    const [detalle, setDetalle] = useState<Detalle>('cobros');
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
            <Modal onCerrar={onClose} ancho="sm" tono="crear" titulo="Reporte de caja" icono={<FileText size={20} />}>
                <div className="py-10 flex flex-col items-center gap-4">
                    <Loader2 className="w-10 h-10 animate-spin text-emerald-500" />
                    <p className="text-sm font-semibold text-gray-500 animate-pulse">Generando reporte…</p>
                </div>
            </Modal>
        );
    }

    if (!data) {
        return (
            <Modal onCerrar={onClose} ancho="sm" tono="eliminar" titulo="Reporte de caja" icono={<AlertTriangle size={20} />}
                pie={<Boton tono="neutro" variante="suave" onClick={onClose}>Cerrar</Boton>}>
                <p className="text-sm font-medium text-gray-600">No se pudo cargar el reporte de este turno. Inténtalo de nuevo.</p>
            </Modal>
        );
    }

    const { caja_info, pagos_metodo, ventas_total, egresos_total, balance_actual } = data;
    const n = (v: unknown) => parseFloat(String(v ?? '0')) || 0;
    const money = (v: unknown) => `S/ ${n(v).toFixed(2)}`;
    const hora = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';
    const fechaLarga = new Date(caja_info.fecha_apertura).toLocaleDateString('es-PE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    const abierta = caja_info.estado === 'abierta';
    const minutos = caja_info.fecha_cierre
        ? Math.max(0, Math.round((new Date(caja_info.fecha_cierre).getTime() - new Date(caja_info.fecha_apertura).getTime()) / 60000))
        : null;
    const duracion = minutos === null ? 'en curso' : minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;

    const tieneArqueo = caja_info.saldo_fisico !== null && caja_info.saldo_fisico !== undefined;
    const dif = n(caja_info.diferencia);
    const estadoDif = dif === 0
        ? { texto: 'Caja cuadrada', clase: 'bg-emerald-50 border-emerald-200 text-emerald-700', icono: <CheckCircle2 size={20} /> }
        : dif < 0
            ? { texto: `Faltante de ${money(Math.abs(dif))}`, clase: 'bg-rose-50 border-rose-200 text-rose-700', icono: <AlertTriangle size={20} /> }
            : { texto: `Sobrante de ${money(dif)}`, clase: 'bg-amber-50 border-amber-200 text-amber-700', icono: <AlertTriangle size={20} /> };

    const totalCobrado = (data.pagos_dia ?? []).reduce((a, p) => a + p.monto, 0);
    const totalEgresos = (data.egresos_detalle ?? []).reduce((a, e) => a + n(e.monto), 0);
    const totalMetodos = pagos_metodo.reduce((a, p) => a + n(p.total), 0);
    const filas = filasConteo(caja_info.desglose_efectivo);

    const pestanas = [
        { id: 'cobros' as Detalle, etiqueta: 'Cobros', conteo: data.pagos_dia?.length ?? 0, tono: 'crear' as const },
        { id: 'gastos' as Detalle, etiqueta: 'Gastos', conteo: data.egresos_detalle?.length ?? 0, tono: 'eliminar' as const },
        { id: 'productos' as Detalle, etiqueta: 'Productos', conteo: data.consumos_resumen?.length ?? 0, tono: 'editar' as const },
        { id: 'visitas' as Detalle, etiqueta: 'Visitas', tono: 'stock' as const },
    ];

    const colorMetodo = (m: string) => {
        const k = m.toLowerCase();
        if (k === 'efectivo') return { barra: 'bg-emerald-500', texto: 'text-emerald-700', fondo: 'bg-emerald-50 border-emerald-200' };
        if (k === 'yape') return { barra: 'bg-violet-500', texto: 'text-violet-700', fondo: 'bg-violet-50 border-violet-200' };
        return { barra: 'bg-amber-500', texto: 'text-amber-700', fondo: 'bg-amber-50 border-amber-200' };
    };

    const vacio = (texto: string) => (
        <div className="py-10 text-center text-sm font-medium text-gray-500">{texto}</div>
    );
    const thBase = 'px-4 py-3 text-xs font-bold uppercase tracking-wider text-gray-500';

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

            <Modal
                onCerrar={onClose}
                ancho="lg"
                tono="crear"
                icono={<FileText size={20} />}
                titulo={`Turno #${String(caja_info.id).padStart(5, '0')}`}
                subtitulo={<span className="capitalize">{fechaLarga}</span>}
                pie={
                    <>
                        <Boton tono="neutro" variante="suave" onClick={onClose}>Cerrar</Boton>
                        <Boton tono="historial" variante="suave" icono={<FileText size={16} />} onClick={() => openOptions('pdf')}>PDF</Boton>
                        <Boton tono="crear" icono={<Printer size={16} />} onClick={() => openOptions('print')}>Imprimir</Boton>
                    </>
                }
            >
                <div className="space-y-6">
                    {/* Quién, cuándo y cuánto duró */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-gray-600">
                        {abierta ? <Insignia tono="crear" punto>Abierta</Insignia> : <Insignia tono="neutro">Cerrada</Insignia>}
                        <span className="flex items-center gap-1.5"><User size={15} className="text-gray-400" /> {caja_info.admin_name}</span>
                        <span className="flex items-center gap-1.5 tabular-nums">
                            <Clock size={15} className="text-gray-400" />
                            {hora(caja_info.fecha_apertura)} → {abierta ? 'en curso' : hora(caja_info.fecha_cierre)}
                            <span className="text-gray-400">· {duracion}</span>
                        </span>
                    </div>

                    {/* Cuadre: lee de izquierda a derecha como una cuenta */}
                    <section className="space-y-3">
                        <h4 className="text-sm font-black text-emerald-950">Cuadre del turno</h4>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
                            {[
                                { et: 'Monto inicial', val: money(caja_info.monto_inicial), signo: '', fondo: 'from-sky-50', borde: 'hover:border-sky-300', texto: 'text-sky-800', chip: 'bg-sky-100 text-sky-700', ico: <Wallet size={18} /> },
                                { et: 'Ventas', val: money(ventas_total), signo: '+', fondo: 'from-emerald-50', borde: 'hover:border-emerald-300', texto: 'text-emerald-800', chip: 'bg-emerald-100 text-emerald-700', ico: <TrendingUp size={18} /> },
                                { et: 'Gastos', val: money(egresos_total), signo: '−', fondo: 'from-rose-50', borde: 'hover:border-rose-300', texto: 'text-rose-800', chip: 'bg-rose-100 text-rose-700', ico: <TrendingDown size={18} /> },
                                { et: 'Saldo teórico', val: money(balance_actual), signo: '=', fondo: 'from-violet-50', borde: 'hover:border-violet-300', texto: 'text-violet-800', chip: 'bg-violet-100 text-violet-700', ico: <Scale size={18} /> },
                            ].map((c, i) => (
                                <div
                                    key={c.et}
                                    style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'backwards' }}
                                    className={cx(
                                        'group animate-slide-up relative rounded-2xl border border-gray-100 bg-gradient-to-br to-white p-4 shadow-sm',
                                        'transition-all duration-300 hover:-translate-y-1 hover:shadow-lg', c.fondo, c.borde,
                                    )}
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <div className={cx('w-9 h-9 rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6', c.chip)}>{c.ico}</div>
                                        {c.signo && <span className="text-2xl font-black text-gray-300">{c.signo}</span>}
                                    </div>
                                    <p className="text-xs font-bold text-gray-500">{c.et}</p>
                                    <p className={cx('text-xl font-black tabular-nums tracking-tight mt-0.5', c.texto)}>{c.val}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Arqueo: el resultado importante, con color de semáforo */}
                    {tieneArqueo && (
                        <section className="space-y-3">
                            <h4 className="text-sm font-black text-emerald-950">Arqueo de efectivo</h4>
                            <div className={cx('rounded-2xl border p-4 flex items-center gap-4 animate-fade-in', estadoDif.clase)}>
                                <div className="shrink-0">{estadoDif.icono}</div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-base font-black">{estadoDif.texto}</p>
                                    <p className="text-sm font-medium opacity-80 tabular-nums">
                                        Esperado {money(balance_actual)} · Contado {money(caja_info.saldo_fisico)}
                                    </p>
                                </div>
                            </div>
                            {filas.length > 0 && (
                                <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                                    {filas.map((fila) => (
                                        <div key={fila.centimos} className="px-3 py-2 rounded-xl border border-gray-100 bg-white text-center hover:border-emerald-300 hover:shadow-sm transition-all">
                                            <span className="block text-xs font-semibold text-gray-500">S/ {fila.etiqueta} × {fila.cantidad}</span>
                                            <span className="block text-sm font-black text-emerald-950 tabular-nums">{fila.subtotal.toFixed(2)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {caja_info.observaciones && (
                                <p className="text-sm font-medium text-gray-600 italic bg-gray-50 border border-gray-100 rounded-xl px-4 py-3">«{caja_info.observaciones}»</p>
                            )}
                        </section>
                    )}

                    {/* Método de pago: barra proporcional */}
                    <section className="space-y-3">
                        <h4 className="text-sm font-black text-emerald-950">Cómo se pagó</h4>
                        {pagos_metodo.length === 0 ? vacio('No se registraron cobros') : (
                            <div className="space-y-3">
                                {pagos_metodo.map((p) => {
                                    const c = colorMetodo(p.medio_pago);
                                    const pct = totalMetodos > 0 ? (n(p.total) / totalMetodos) * 100 : 0;
                                    return (
                                        <div key={p.medio_pago} className={cx('rounded-2xl border p-4 transition-all hover:shadow-md', c.fondo)}>
                                            <div className="flex items-center justify-between mb-2">
                                                <span className={cx('text-sm font-black capitalize', c.texto)}>{p.medio_pago}</span>
                                                <span className={cx('text-lg font-black tabular-nums', c.texto)}>{money(p.total)}</span>
                                            </div>
                                            <div className="h-2 rounded-full bg-white/80 overflow-hidden">
                                                <div className={cx('h-full rounded-full transition-all duration-700', c.barra)} style={{ width: `${pct}%` }} />
                                            </div>
                                            <p className="text-xs font-semibold text-gray-500 mt-1.5">{pct.toFixed(0)}% del total cobrado</p>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* Detalle en pestañas: se ve una cosa a la vez en vez de un scroll interminable */}
                    <section className="space-y-3">
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <h4 className="text-sm font-black text-emerald-950">Detalle</h4>
                            <Tabs pestanas={pestanas} activa={detalle} onCambiar={setDetalle} />
                        </div>

                        <div key={detalle} className="rounded-2xl border border-gray-100 overflow-hidden animate-fade-in">
                            {detalle === 'cobros' && (
                                !data.pagos_dia?.length ? vacio('Sin cobros en este turno') : (
                                    <table className="w-full text-left">
                                        <thead><tr className="bg-gray-50 border-b border-gray-100">
                                            <th className={thBase}>Hora</th><th className={thBase}>Cliente</th>
                                            <th className={cx(thBase, 'text-center')}>Medio</th><th className={cx(thBase, 'text-right')}>Monto</th>
                                        </tr></thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {data.pagos_dia.map((p, i) => (
                                                <tr key={i} className="hover:bg-emerald-50/40 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-semibold text-gray-500 tabular-nums">{p.hora}</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-emerald-950">{p.cliente}</td>
                                                    <td className="px-4 py-3 text-center">
                                                        <Insignia tamano="sm" tono={p.metodo === 'efectivo' ? 'crear' : p.metodo === 'yape' ? 'historial' : 'editar'}>{p.metodo}</Insignia>
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-sm font-black text-emerald-700 tabular-nums">+ {money(p.monto)}</td>
                                                </tr>
                                            ))}
                                            <tr className="bg-emerald-50/60">
                                                <td colSpan={3} className="px-4 py-3 text-sm font-black text-emerald-950">Total cobrado</td>
                                                <td className="px-4 py-3 text-right text-base font-black text-emerald-700 tabular-nums">{money(totalCobrado)}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                )
                            )}

                            {detalle === 'gastos' && (
                                !data.egresos_detalle?.length ? vacio('Sin gastos en este turno') : (
                                    <table className="w-full text-left">
                                        <thead><tr className="bg-gray-50 border-b border-gray-100">
                                            <th className={thBase}>Hora</th><th className={thBase}>Descripción</th><th className={cx(thBase, 'text-right')}>Monto</th>
                                        </tr></thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {data.egresos_detalle.map((e, i) => (
                                                <tr key={i} className="hover:bg-rose-50/40 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-semibold text-gray-500 tabular-nums">{hora(e.created_at)}</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-emerald-950">{e.descripcion}</td>
                                                    <td className="px-4 py-3 text-right text-sm font-black text-rose-600 tabular-nums">− {money(e.monto)}</td>
                                                </tr>
                                            ))}
                                            <tr className="bg-rose-50/60">
                                                <td colSpan={2} className="px-4 py-3 text-sm font-black text-emerald-950">Total gastos</td>
                                                <td className="px-4 py-3 text-right text-base font-black text-rose-600 tabular-nums">− {money(totalEgresos)}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                )
                            )}

                            {detalle === 'productos' && (
                                !data.consumos_resumen?.length ? vacio('Sin productos ni servicios vendidos') : (
                                    <table className="w-full text-left">
                                        <thead><tr className="bg-gray-50 border-b border-gray-100">
                                            <th className={thBase}>Ítem</th><th className={cx(thBase, 'text-center')}>Cant.</th><th className={cx(thBase, 'text-right')}>Total</th>
                                        </tr></thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {data.consumos_resumen.map((c, i) => (
                                                <tr key={i} className="hover:bg-amber-50/40 transition-colors">
                                                    <td className="px-4 py-3 text-sm font-bold text-emerald-950">{c.item || 'Sin nombre'}</td>
                                                    <td className="px-4 py-3 text-center text-sm font-semibold text-gray-500">× {c.total_cantidad}</td>
                                                    <td className="px-4 py-3 text-right text-sm font-black text-emerald-950 tabular-nums">{money(c.total_monto)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )
                            )}

                            {detalle === 'visitas' && (
                                !data.visitas_resumen ? vacio('Sin datos de visitas') : (
                                    <div className="grid grid-cols-3 gap-3 p-4">
                                        {[
                                            { et: 'Visitas', val: data.visitas_resumen.total_visitas || 0, clase: 'bg-sky-50 border-sky-100 text-sky-600' },
                                            { et: 'Adultos', val: data.visitas_resumen.adultos || 0, clase: 'bg-emerald-50 border-emerald-100 text-emerald-600' },
                                            { et: 'Niños', val: data.visitas_resumen.ninos || 0, clase: 'bg-amber-50 border-amber-100 text-amber-600' },
                                        ].map((v) => (
                                            <div key={v.et} className={cx('rounded-2xl border p-5 text-center transition-all hover:-translate-y-1 hover:shadow-md', v.clase)}>
                                                <p className="text-3xl font-black text-emerald-950 tabular-nums">{v.val}</p>
                                                <p className="text-xs font-bold mt-1">{v.et}</p>
                                            </div>
                                        ))}
                                    </div>
                                )
                            )}
                        </div>
                    </section>
                </div>
            </Modal>
        </>
    );
};

export default ActaCierreModal;