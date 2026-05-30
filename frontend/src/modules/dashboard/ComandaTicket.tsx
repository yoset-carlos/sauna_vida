import React from 'react';
import ReactDOM from 'react-dom';
import { Printer, X } from 'lucide-react';

interface ComandaTicketItem {
    cantidad: number;
    nombre: string;
}

interface ComandaTicketProps {
    items?: ComandaTicketItem[];
    itemNombre?: string;
    cantidad?: number;
    clienteNombre: string;
    llaves: string; // e.g. "2, 5"
    totalPersonas: number;
    hora: string;
    onClose: () => void;
    onPrintAndClose: () => void;
}

const ComandaTicket = ({ items, itemNombre, cantidad, clienteNombre, llaves, totalPersonas, hora, onClose, onPrintAndClose }: ComandaTicketProps) => {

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

        const htmlRaw = `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    /* Minimalist thermal printer CSS */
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
                    .flex-between { display: flex; justify-content: space-between; align-items: center; }
                    .border-b { border-bottom: 2px dashed black; padding-bottom: 10px; margin-bottom: 10px; }
                    .border-t { border-top: 2px dashed black; padding-top: 10px; margin-top: 10px; }
                    
                    /* Typography */
                    .title { font-size: 24px; font-weight: bold; margin: 0 0 5px 0; text-transform: uppercase; }
                    .subtitle { font-size: 14px; margin: 0; text-transform: uppercase; }
                    .label { font-size: 14px; font-weight: bold; text-transform: uppercase; }
                    .value { font-size: 18px; font-weight: bold; text-transform: uppercase; }
                    .value-large { font-size: 30px; font-weight: bold; }
                    
                    /* Order box */
                    .order-box {
                        border: 2px solid black;
                        border-radius: 5px;
                        padding: 15px 5px;
                        text-align: center;
                        margin-bottom: 15px;
                    }
                    .qty { font-size: 48px; font-weight: bold; margin: 0; line-height: 1; }
                    .item { font-size: 24px; font-weight: bold; margin: 10px 0 0 0; text-transform: uppercase; }
                    
                    .footer { font-size: 14px; font-weight: bold; text-transform: uppercase; letter-spacing: 2px; }
                </style>
            </head>
            <body>
                <div class="border-b text-center">
                    <p class="title">⭐ COMANDA ⭐</p>
                    <p class="subtitle">Preparación de Barra</p>
                </div>

                <div class="border-b">
                    <div class="flex-between" style="margin-bottom: 5px;">
                        <span class="label">Llave:</span>
                        <span class="value-large">${llaves} <span style="font-size: 14px; font-weight: normal;">(${totalPersonas} pers.)</span></span>
                    </div>
                    <div class="flex-between" style="margin-bottom: 5px;">
                        <span class="label">Cliente:</span>
                        <span class="value">${clienteNombre}</span>
                    </div>
                    <div class="flex-between">
                        <span class="label">Hora:</span>
                        <span class="value" style="font-size: 14px;">${hora}</span>
                    </div>
                </div>

                <div class="order-box">
                    ${items && items.length > 0 ? items.map(item => `
                        <div style="display: flex; align-items: flex-start; justify-content: flex-start; margin-bottom: 12px; border-bottom: 2px dashed #000; padding-bottom: 12px;">
                            <span style="font-size: 36px; font-weight: bold; margin-right: 15px; min-width: 60px; text-align: left;">${item.cantidad}</span>
                            <span style="font-size: 24px; font-weight: bold; text-transform: uppercase; text-align: left; padding-top: 8px;">${item.nombre}</span>
                        </div>
                    `).join('') : `
                        ${cantidad && cantidad > 0 ? `<p class="qty">${cantidad}</p>` : ''}
                        <p class="item">${itemNombre}</p>
                    `}
                </div>

                <div class="border-t text-center">
                    <p class="footer">Sauna Vida y Salud</p>
                </div>
                
                <script>
                    window.onload = function() {
                        window.print();
                        setTimeout(function() {
                            window.parent.postMessage("CERRAR_COMANDA_TICKET", "*");
                        }, 500);
                    }
                    window.onafterprint = function() {
                        window.parent.postMessage("CERRAR_COMANDA_TICKET", "*");
                    }
                </script>
            </body>
            </html>
        `;

        const handleMessage = (event: MessageEvent) => {
            if (event.data === "CERRAR_COMANDA_TICKET") {
                if (document.body.contains(iframe)) {
                    document.body.removeChild(iframe);
                }
                window.removeEventListener("message", handleMessage);
                onPrintAndClose();
            }
        };
        window.addEventListener("message", handleMessage);

        contentWindow.document.open();
        contentWindow.document.write(htmlRaw);
        contentWindow.document.close();
    };

    return ReactDOM.createPortal(
        <div id="comanda-overlay" className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#064e3b]/80 animate-fade-in">
            <div className="max-w-sm w-full flex flex-col gap-5 animate-slide-up">

                {/* Botones - Solo visibles en pantalla */}
                <div className="px-4 flex justify-between items-center">
                    <button onClick={onClose} className="p-3 bg-white/10 hover:bg-white/30 rounded-2xl text-white transition-all active:scale-90">
                        <X size={22} />
                    </button>
                    <button onClick={handlePrint} className="flex items-center gap-3 px-8 py-4 bg-[#00C49A] hover:bg-[#00A880] text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl shadow-[#00C49A]/30 transition-all active:scale-95">
                        <Printer size={20} />
                        Imprimir Comanda
                    </button>
                </div>

                {/* Vista Previa del Ticket de Comanda en Pantalla */}
                <div className="bg-white text-slate-900 p-6 rounded-sm shadow-2xl relative overflow-hidden font-mono border-t-4 border-[#00C49A] mx-auto w-full max-w-[300px]">

                    <div className="absolute top-0 right-0 bg-yellow-400 text-yellow-900 text-[8px] font-black uppercase tracking-widest px-2 py-1 rounded-bl-lg">
                        Vista Previa
                    </div>

                    {/* Encabezado */}
                    <div className="text-center border-b-[2px] border-dashed border-slate-400 pb-5 mb-5">
                        <p className="text-3xl font-black tracking-tighter uppercase leading-none mb-1 text-slate-900">⭐ COMANDA ⭐</p>
                        <p className="text-sm font-black text-slate-500 uppercase tracking-widest">Preparación de Barra</p>
                    </div>

                    {/* Info del Cliente */}
                    <div className="border-b-[2px] border-dashed border-slate-300 pb-5 mb-5 space-y-3">
                        <div className="flex justify-between items-center text-slate-900">
                            <span className="text-sm font-black text-slate-500 uppercase">Llave:</span>
                            <span className="text-3xl font-black">{llaves} <span className="text-base font-bold text-slate-500">({totalPersonas} pers.)</span></span>
                        </div>
                        <div className="flex justify-between items-center text-slate-900">
                            <span className="text-sm font-black text-slate-500 uppercase">Cliente:</span>
                            <span className="text-lg font-black uppercase">{clienteNombre}</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-900">
                            <span className="text-sm font-black text-slate-500 uppercase">Hora:</span>
                            <span className="text-base font-black">{hora}</span>
                        </div>
                    </div>

                    {/* El Pedido - GRANDE Y CLARO */}
                    <div className="bg-slate-50 rounded-lg p-5 text-left border-2 border-slate-200 mb-4 text-slate-900">
                        {items && items.length > 0 ? (
                            <div className="flex flex-col gap-3">
                                {items.map((item, idx) => (
                                    <div key={idx} className="flex items-start border-b-[2px] border-dashed border-slate-300 pb-4 last:border-0 last:pb-0">
                                        <span className="text-4xl font-black mr-5 uppercase tracking-tighter min-w-[55px] text-left leading-none">{item.cantidad}</span>
                                        <span className="text-2xl font-black uppercase leading-tight pt-1">{item.nombre}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center">
                                {cantidad && cantidad > 0 ? (
                                    <p className="text-5xl font-black leading-tight uppercase tracking-tight">
                                        {cantidad}
                                    </p>
                                ) : null}
                                <p className="text-2xl font-black uppercase tracking-tight mt-2 leading-snug">
                                    {itemNombre}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="text-center pt-3 border-t-[2px] border-dashed border-slate-300">
                        <p className="text-sm font-black text-slate-500 uppercase tracking-[0.3em]">Sauna Vida y Salud</p>
                    </div>

                    {/* Efecto decorativo zigzag */}
                    <div className="absolute bottom-0 left-0 right-0 h-2 bg-slate-50" style={{ clipPath: 'polygon(0% 0%, 2% 100%, 4% 0%, 6% 100%, 8% 0%, 10% 100%, 12% 0%, 14% 100%, 16% 0%, 18% 100%, 20% 0%, 22% 100%, 24% 0%, 26% 100%, 28% 0%, 30% 100%, 32% 0%, 34% 100%, 36% 0%, 38% 100%, 40% 0%, 42% 100%, 44% 0%, 46% 100%, 48% 0%, 50% 100%, 52% 0%, 54% 100%, 56% 0%, 58% 100%, 60% 0%, 62% 100%, 64% 0%, 66% 100%, 68% 0%, 70% 100%, 72% 0%, 74% 100%, 76% 0%, 78% 100%, 80% 0%, 82% 100%, 84% 0%, 86% 100%, 88% 0%, 90% 100%, 92% 0%, 94% 100%, 96% 0%, 98% 100%, 100% 0%)' }}></div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ComandaTicket;



