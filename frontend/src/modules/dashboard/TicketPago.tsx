import React from 'react';
import ReactDOM from 'react-dom';
import { Printer, X } from 'lucide-react';

interface TicketPagoProps {
    pago: {
        id: number;
        created_at: string;
        monto_total: number;
        medio_pago: string;
    };
    cliente: {
        nombre: string;
        dni: string;
    };
    consumos: any[];
    llaves: Array<{ numero: number }>;
    onClose: () => void;
}

const TicketPago = ({ pago, cliente, consumos, llaves, onClose }: TicketPagoProps) => {
    const handlePrint = () => {
        // Create an iframe to isolate the print styles completely from the app
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);

        const contentWindow = iframe.contentWindow;
        if (!contentWindow) return;

        const consumosHtml = consumos.map(c => `
            <div class="flex-between" style="font-size: 14px; margin-bottom: 4px;">
                <span style="flex: 1; text-transform: uppercase; line-height: 1.2;">
                    <strong style="margin-right: 6px;">${c.cantidad}</strong> ${c.producto?.nombre || c.servicio?.nombre}
                </span>
                <span style="font-weight: bold; margin-left: 10px;">S/ ${parseFloat(c.subtotal).toFixed(2)}</span>
            </div>
        `).join('');

        const htmlRaw = `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    @page { margin: 0; size: 80mm auto; }
                    body {
                        font-family: monospace;
                        margin: 0;
                        padding: 5mm;
                        width: 80mm;
                        background-color: white !important;
                        color: black !important;
                        box-sizing: border-box;
                    }
                    * {
                        box-sizing: border-box;
                        color: black !important;
                    }
                    .text-center { text-align: center; }
                    .flex-between { display: flex; justify-content: space-between; align-items: flex-start; }
                    .border-b { border-bottom: 1px dashed black; padding-bottom: 5px; margin-bottom: 5px; }
                    .border-y { border-top: 1px dashed black; border-bottom: 1px dashed black; padding: 5px 0; margin: 10px 0; }
                    
                    .title { font-size: 22px; font-weight: bold; margin: 0 0 2px 0; text-transform: uppercase; font-style: italic; }
                    .subtitle { font-size: 12px; font-weight: bold; margin: 0; }
                    .label { font-size: 12px; font-weight: bold; opacity: 0.8; font-style: italic; text-transform: uppercase; }
                    .value { font-size: 14px; font-weight: bold; }
                    
                </style>
            </head>
            <body>
                <div class="text-center" style="margin-bottom: 10px;">
                    <p class="title">Sauna Vida y Salud</p>
                    <p class="subtitle">RUC: 12345678901</p>
                    <p class="subtitle" style="font-weight: normal;">Calle Las Termas 123 â€¢ Cel: 987 654 321</p>
                </div>

                <div class="border-y">
                    <div class="flex-between">
                        <span class="label">FECHA:</span>
                        <span class="value">${new Date(pago.created_at).toLocaleString('es-PE')}</span>
                    </div>
                    <div class="flex-between">
                        <span class="label">LLAVES:</span>
                        <span class="value" style="font-size: 12px;">${llaves.map(l => l.numero).sort((a, b) => a - b).join(', ')}</span>
                    </div>
                </div>

                <div style="margin-bottom: 12px;">
                    <p class="label" style="margin-bottom: 2px;">CLIENTE:</p>
                    <p style="font-size: 16px; font-weight: bold; margin: 0; text-transform: uppercase;">${cliente.nombre}</p>
                    ${cliente.dni && cliente.dni !== 'null' ? `<p class="subtitle" style="margin-top: 2px;">DNI: ${cliente.dni}</p>` : ''}
                </div>

                <div style="margin-bottom: 10px;">
                    <div class="flex-between border-b" style="font-size: 12px; font-weight: bold; text-transform: uppercase; margin-bottom: 8px;">
                        <span>DescripciÃ³n</span>
                        <span>Total</span>
                    </div>
                    <div style="padding-top: 5px;">
                        ${consumosHtml}
                    </div>
                </div>

                <div class="border-y" style="padding: 8px 0;">
                    <div class="flex-between" style="align-items: center; margin-bottom: 5px;">
                        <span class="label" style="font-size: 14px;">TOTAL S/:</span>
                        <span style="font-size: 24px; font-weight: bold;">S/ ${parseFloat(pago.monto_total as any).toFixed(2)}</span>
                    </div>
                    <div class="flex-between" style="background-color: #f0f0f0; padding: 4px 6px; border-radius: 4px; margin-top: 8px;">
                        <span class="label" style="font-size: 10px; opacity: 1;">MEDIO: ${pago.medio_pago}</span>
                        <span class="label" style="font-size: 10px; opacity: 1;">VIDA Y SALUD</span>
                    </div>
                </div>

                <div class="text-center" style="margin-top: 20px;">
                    <p style="font-size: 14px; font-weight: bold; text-transform: uppercase; letter-spacing: 2px; margin: 0;">Â¡GRACIAS!</p>
                </div>
                
                <script>
                    window.onload = function() {
                        window.print();
                        // Algunas versiones de navegador necesitan tiempo o disparan el evento afterprint
                        setTimeout(function() {
                            window.parent.postMessage("CERRAR_TICKET_PAGO", "*");
                        }, 500);
                    }
                    window.onafterprint = function() {
                        window.parent.postMessage("CERRAR_TICKET_PAGO", "*");
                    }
                </script>
            </body>
            </html>
        `;

        const handleMessage = (event: MessageEvent) => {
            if (event.data === "CERRAR_TICKET_PAGO") {
                if (document.body.contains(iframe)) {
                    document.body.removeChild(iframe);
                }
                window.removeEventListener("message", handleMessage);
                onClose();
            }
        };
        window.addEventListener("message", handleMessage);

        contentWindow.document.open();
        contentWindow.document.write(htmlRaw);
        contentWindow.document.close();
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-[#064e3b]/80  animate-fade-in">
            <div className="max-w-md w-full flex flex-col gap-4 animate-slide-up">

                {/* Botones Superiores */}
                <div className="px-4 flex justify-between items-center">
                    <button onClick={onClose} className="p-3 bg-white/20 hover:bg-white/40 rounded-2xl text-white transition-all">
                        <X size={20} />
                    </button>
                    <button onClick={handlePrint} className="flex items-center gap-2 px-6 py-3 bg-sky-500 hover:bg-sky-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-sky-500/20 transition-all active:scale-95">
                        <Printer size={18} />
                        Imprimir Ticket
                    </button>
                </div>

                {/* Vista Previa Ticket en Pantalla */}
                <div id="sauna-ticket" className="bg-white text-slate-900 p-5 rounded-sm shadow-2xl relative overflow-hidden font-mono text-[11px] ticket-shadow border-t-4 border-sky-500 mx-auto w-full max-w-[300px]">

                    <div className="absolute top-0 right-0 bg-yellow-400 text-yellow-900 text-[8px] font-black uppercase tracking-widest px-2 py-1 rounded-bl-lg">
                        Vista Previa
                    </div>

                    <div className="text-center space-y-0.5 mb-4">
                        <h2 className="text-xl font-black tracking-tighter uppercase italic leading-tight">Sauna Vida y Salud</h2>
                        <p className="text-[10px] font-bold text-slate-500">RUC: 12345678901</p>
                        <p className="text-[10px] font-medium text-slate-400">Calle Las Termas 123 â€¢ Cel: 987 654 321</p>
                    </div>

                    <div className="border-y border-dashed border-slate-300 py-3 mb-4 space-y-1">
                        <div className="flex justify-between text-[11px]">
                            <span className="font-bold opacity-70 italic">FECHA:</span>
                            <span className="font-semibold">{new Date(pago.created_at).toLocaleString('es-PE')}</span>
                        </div>
                        <div className="flex justify-between text-[11px]">
                            <span className="font-bold opacity-70 italic">LLAVES:</span>
                            <span className="font-black text-sky-600 text-sm">{llaves.map(l => l.numero).sort((a, b) => a - b).join(', ')}</span>
                        </div>
                    </div>

                    <div className="mb-4 text-left font-mono">
                        <p className="font-bold text-[9px] text-slate-400 uppercase tracking-widest mb-0.5">Cliente:</p>
                        <p className="font-black text-[16px] text-sky-950 leading-none">{cliente.nombre}</p>
                        {cliente.dni && cliente.dni !== 'null' && (
                            <p className="text-[10px] font-bold text-slate-500 mt-1">DNI: {cliente.dni}</p>
                        )}
                    </div>

                    <div className="mb-4">
                        <div className="flex justify-between text-[11px] font-black uppercase border-b border-slate-900 pb-2 mb-2">
                            <span>DescripciÃ³n</span>
                            <span>Total</span>
                        </div>

                        <div className="space-y-1.5 font-mono">
                            {consumos.map((c, i) => (
                                <div key={i} className="flex justify-between items-start text-[12px] leading-tight">
                                    <span className="flex-1 pr-4 font-semibold uppercase break-all">
                                        <span className="font-black text-sky-700 mr-2">{c.cantidad}</span>
                                        {c.producto?.nombre || c.servicio?.nombre}
                                    </span>
                                    <span className="font-bold text-slate-700 whitespace-nowrap">S/ ${parseFloat(c.subtotal).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="border-t-[2px] border-slate-900 pt-3 flex flex-col gap-1">
                        <div className="flex justify-between items-center bg-slate-50 p-2 rounded-xl">
                            <span className="text-[12px] font-black italic text-slate-700">TOTAL S/:</span>
                            <span className="text-2xl font-black text-sky-600">S/ {parseFloat(pago.monto_total as any).toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-[9px] font-bold text-slate-400 uppercase px-1 mt-1">
                            <span>Medio: {pago.medio_pago}</span>
                            <span className="italic uppercase">Vida y Salud</span>
                        </div>
                    </div>

                    <div className="mt-5 text-center">
                        <p className="text-[9px] font-black text-slate-300 uppercase tracking-[0.2em] italic">Â¡Gracias!</p>
                    </div>

                    {/* Efecto decorativo (solo pantalla) */}
                    <div className="absolute bottom-0 left-0 right-0 h-2 bg-slate-50" style={{ clipPath: 'polygon(0% 0%, 2% 100%, 4% 0%, 6% 100%, 8% 0%, 10% 100%, 12% 0%, 14% 100%, 16% 0%, 18% 100%, 20% 0%, 22% 100%, 24% 0%, 26% 100%, 28% 0%, 30% 100%, 32% 0%, 34% 100%, 36% 0%, 38% 100%, 40% 0%, 42% 100%, 44% 0%, 46% 100%, 48% 0%, 50% 100%, 52% 0%, 54% 100%, 56% 0%, 58% 100%, 60% 0%, 62% 100%, 64% 0%, 66% 100%, 68% 0%, 70% 100%, 72% 0%, 74% 100%, 76% 0%, 78% 100%, 80% 0%, 82% 100%, 84% 0%, 86% 100%, 88% 0%, 90% 100%, 92% 0%, 94% 100%, 96% 0%, 98% 100%, 100% 0%)' }}></div>
                </div>

            </div>
        </div>,
        document.body
    );
};

export default TicketPago;



