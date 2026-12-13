import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sanearImpresion } from '../../../utils/impresionSegura';

export interface ReportData {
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
    pagos_metodo: { medio_pago: string; total: string }[];
    flujo_caja: { tipo: string; total: string }[];
    visitas_resumen: { adultos: string | number; ninos: string | number; total_visitas: number };
    egresos_detalle: { descripcion: string; monto: string | number; created_at: string }[];
    consumos_resumen: { item: string; total_cantidad: string; total_monto: string }[];
    pagos_dia?: { hora: string; cliente: string; metodo: string; monto: number }[];
    ventas_total: number | null;
    egresos_total: number | null;
    balance_actual: number | null;
    rango?: {
        desde: string;
        hasta: string;
    };
    desglose_auditoria?: {
        tipo: 'turnos' | 'dias';
        datos: any[];
    };
}

export interface ReportPrintSections {
    resumen: boolean;
    cuadro: boolean;
    cuadroSoloTotales: boolean;
    productos: boolean;
    cobros: boolean;
    egresos: boolean;
}

export const imprimirReporte80mm = (
    data: ReportData,
    completeDatos: any[],
    printSections: ReportPrintSections,
    label: string,
) => {
    const fmt = (n: number | string | null | undefined) =>
        n == null ? 'Restringido' : `S/ ${parseFloat(String(n)).toFixed(2)}`;
    const totEf = completeDatos.reduce((a: number, d: any) => a + d.efectivo, 0);
    const totYa = completeDatos.reduce((a: number, d: any) => a + d.yape, 0);
    const totGas = completeDatos.reduce((a: number, d: any) => a + d.gastos, 0);
    const totNet = completeDatos.reduce((a: number, d: any) => a + d.neto, 0);

    let body = `
  <div class="center">
    <div class="title">SAUNA VIDA</div>
    <div class="sub">CUADRO MENSUAL DE CAJA</div>
    <div class="bold" style="font-size:12px; margin:1mm 0;">${label}</div>
  </div>
  <div class="divider"></div>`;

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

    if (printSections.productos && data.consumos_resumen?.length > 0) {
        body += `
  <div class="divider"></div>
  <div class="section-title">Top Productos</div>
  <table><tr><th>Item</th><th class="right">Cant</th><th class="right">Total</th></tr>`;
        data.consumos_resumen.slice(0, 10).forEach((c) => {
            body += `<tr><td>${c.item || 'Sin nombre'}</td><td class="right">x${c.total_cantidad}</td><td class="right">${fmt(c.total_monto)}</td></tr>`;
        });
        body += `</table>`;
    }

    if (printSections.cobros && data.pagos_dia && data.pagos_dia.length > 0) {
        body += `
  <div class="divider"></div>
  <div class="section-title">Cobros (${data.pagos_dia.length})</div>
  <table><tr><th>Hora</th><th>Cliente</th><th class="right">Monto</th></tr>`;
        data.pagos_dia.forEach((p) => {
            body += `<tr><td>${p.hora}</td><td>${p.cliente}</td><td class="right">${fmt(p.monto)}</td></tr>`;
        });
        body += `</table>`;
    }

    if (printSections.egresos && data.egresos_detalle?.length > 0) {
        body += `
  <div class="divider"></div>
  <div class="section-title">Egresos (${data.egresos_detalle.length})</div>
  <table><tr><th>Hora</th><th>Desc.</th><th class="right">Monto</th></tr>`;
        data.egresos_detalle.forEach((e) => {
            const hora = new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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

export const exportarReporteA4PDF = (
    data: ReportData,
    completeDatos: any[],
    printSections: ReportPrintSections,
    label: string,
) => {
    const fmt = (n: number | string | null | undefined) =>
        n == null ? 'Restringido' : `S/ ${parseFloat(String(n)).toFixed(2)}`;
    const totEf = completeDatos.reduce((a: number, d: any) => a + d.efectivo, 0);
    const totYa = completeDatos.reduce((a: number, d: any) => a + d.yape, 0);
    const totGas = completeDatos.reduce((a: number, d: any) => a + d.gastos, 0);
    const totNet = completeDatos.reduce((a: number, d: any) => a + d.neto, 0);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' }) as any;
    const sky: [number, number, number] = [14, 165, 233];
    const dark: [number, number, number] = [6, 78, 59];
    const W = 210;
    const M = 14;

    doc.setFillColor(dark[0], dark[1], dark[2]);
    doc.rect(0, 0, W, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('SAUNA VIDA', M, 10);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('REPORTE FINANCIERO DE CAJA', M, 16);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(label, W - M, 14, { align: 'right' });

    let y = 30;

    const sectionHeader = (title: string) => {
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(sky[0], sky[1], sky[2]);
        doc.text(title.toUpperCase(), M, y);
        doc.setDrawColor(sky[0], sky[1], sky[2]);
        doc.line(M, y + 1, W - M, y + 1);
        doc.setTextColor(0, 0, 0);
        y += 5;
    };

    if (printSections.resumen) {
        sectionHeader('Resumen Financiero');
        autoTable(doc, {
            startY: y,
            margin: { left: M, right: M },
            head: [['Concepto', 'Monto']],
            body: [
                ['Ingresos Totales', fmt(data.ventas_total)],
                ['Egresos / Gastos', fmt(data.egresos_total)],
                ['Balance Neto', fmt(data.balance_actual)],
                ...(data.visitas_resumen ? [['Total Visitas', String(data.visitas_resumen.total_visitas)]] : []),
            ],
            theme: 'grid',
            headStyles: { fillColor: sky },
            columnStyles: { 1: { halign: 'right' } },
            styles: { fontSize: 9 },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    if (printSections.cuadro && completeDatos.length > 0) {
        if (y > 230) { doc.addPage(); y = 20; }
        sectionHeader('Cuadro Diario de Caja');
        autoTable(doc, {
            startY: y,
            margin: { left: M, right: M },
            head: [['Fecha', 'Efectivo (S/)', 'Yape (S/)', 'Gastos (S/)', 'Neto Diario (S/)']],
            body: [
                ...completeDatos.map((d: any) => [
                    new Date(d.fecha + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'short', day: '2-digit', month: 'short' }),
                    fmt(d.efectivo), fmt(d.yape), fmt(d.gastos), fmt(d.neto),
                ]),
                [
                    { content: 'TOTAL', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] as any } },
                    { content: fmt(totEf), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] as any, halign: 'right' as any } },
                    { content: fmt(totYa), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] as any, halign: 'right' as any } },
                    { content: fmt(totGas), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] as any, halign: 'right' as any } },
                    { content: fmt(totNet), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] as any, halign: 'right' as any } },
                ],
            ],
            theme: 'striped',
            headStyles: { fillColor: dark },
            columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
            styles: { fontSize: 8 },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    if (printSections.cuadroSoloTotales) {
        if (y > 230) { doc.addPage(); y = 20; }
        sectionHeader('Totales del Periodo');
        autoTable(doc, {
            startY: y,
            margin: { left: M, right: M },
            head: [['Concepto', 'Monto (S/)']],
            body: [
                ['Efectivo Total', fmt(totEf)],
                ['Yape Total', fmt(totYa)],
                ['Gastos Total', fmt(totGas)],
                [{ content: 'NETO TOTAL', styles: { fontStyle: 'bold' } }, { content: fmt(totNet), styles: { fontStyle: 'bold' } }],
            ],
            theme: 'grid',
            headStyles: { fillColor: sky },
            columnStyles: { 1: { halign: 'right' } },
            styles: { fontSize: 9 },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    if (printSections.productos && data.consumos_resumen?.length > 0) {
        if (y > 230) { doc.addPage(); y = 20; }
        sectionHeader('Top Productos / Servicios');
        autoTable(doc, {
            startY: y,
            margin: { left: M, right: M },
            head: [['Item', 'Cantidad', 'Monto Total']],
            body: data.consumos_resumen.map((c) => [c.item || 'Sin nombre', `x${c.total_cantidad}`, fmt(c.total_monto)]),
            theme: 'grid',
            headStyles: { fillColor: dark },
            columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
            styles: { fontSize: 8 },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    if (printSections.cobros && data.pagos_dia && data.pagos_dia.length > 0) {
        if (y > 230) { doc.addPage(); y = 20; }
        sectionHeader(`Cobros del Periodo (${data.pagos_dia.length})`);
        autoTable(doc, {
            startY: y,
            margin: { left: M, right: M },
            head: [['Hora', 'Cliente / Concepto', 'Metodo', 'Monto']],
            body: data.pagos_dia.map((p) => [p.hora, p.cliente, p.metodo.toUpperCase(), fmt(p.monto)]),
            foot: [['', '', 'TOTAL', fmt(data.pagos_dia.reduce((a, p) => a + p.monto, 0))]],
            theme: 'striped',
            headStyles: { fillColor: sky },
            footStyles: { fontStyle: 'bold' },
            columnStyles: { 3: { halign: 'right' } },
            styles: { fontSize: 8 },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    if (printSections.egresos && data.egresos_detalle?.length > 0) {
        if (y > 230) { doc.addPage(); y = 20; }
        sectionHeader(`Egresos / Gastos (${data.egresos_detalle.length})`);
        autoTable(doc, {
            startY: y,
            margin: { left: M, right: M },
            head: [['Hora', 'Descripcion', 'Monto']],
            body: data.egresos_detalle.map((e) => [
                new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                e.descripcion,
                `-${fmt(e.monto)}`,
            ]),
            foot: [['', 'TOTAL', `-${fmt(data.egresos_detalle.reduce((a, e) => a + parseFloat(String(e.monto)), 0))}`]],
            theme: 'striped',
            headStyles: { fillColor: [200, 50, 50] as [number, number, number] },
            footStyles: { fontStyle: 'bold', textColor: [180, 50, 50] as [number, number, number] },
            columnStyles: { 2: { halign: 'right' } },
            styles: { fontSize: 8 },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);
    doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, M, y + 4);
    doc.save(`Reporte_${label.replace(/\s/g, '_')}.pdf`);
};

export const exportarAlmacenPDF = (inventoryData: any, label: string) => {
    if (!inventoryData) return;

    const doc = new jsPDF({ unit: 'mm', format: 'a4' }) as any;
    const M = 14;
    const fmt = (n: number) => `S/ ${Number(n || 0).toFixed(2)}`;

    doc.setFillColor(6, 78, 59);
    doc.rect(0, 0, 210, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORTE DE ALMACEN', M, 12);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Periodo: ${label}`, M, 19);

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

    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, M, doc.lastAutoTable.finalY + 6);
    doc.save('Reporte_Almacen.pdf');
};
