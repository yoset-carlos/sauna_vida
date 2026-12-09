// frontend/src/components/boletas/TicketBoleta.tsx
import { useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useEmpresa } from '../../hooks/useEmpresa';

/**
 * Lo que devuelve `GET /boletas/detalle`.
 *
 * `cabecera` es un `SELECT b.*, …, i.*`, así que trae decenas de columnas de dos
 * tablas y MariaDB entrega los DECIMAL como cadena. Se declara solo lo que el
 * ticket usa, y los importes como `string | number` porque llegan de las dos
 * formas según la columna.
 */
export interface CabeceraBoleta {
    creado_at?: string;
    numero_boleta?: string;
    sunat_numero?: string | null;
    cliente_nombre?: string | null;
    cliente_dni?: string | null;
    total: string | number;
    descuento?: string | number | null;
    pagado_inicio?: number | boolean | null;
    monto_pagado_inicio?: string | number | null;
    monto_efectivo?: string | number | null;
    monto_yape?: string | number | null;
    pagos_separados?: number | boolean;
    efectivo_total_cobrado?: string | number | null;
    yape_total_cobrado?: string | number | null;
    comprobante_total?: string | number;
    pagado_al_ingresar?: string | number;
    pagado_al_salir?: string | number;
}

export interface ItemBoleta {
    descripcion: string;
    cantidad: string | number;
    precio: string | number;
    total?: string | number;
    es_perdida?: boolean;
}

interface Props {
    cabecera: CabeceraBoleta;
    items: ItemBoleta[];
}

/**
 * El ticket de 80 mm, tal y como sale por la impresora térmica.
 *
 * Es puramente visual: no pide datos ni sabe de dónde vienen. Existe como pieza
 * aparte porque se pinta en dos sitios —el diálogo que se abre al cobrar y la
 * página `/boleta/:id`— y antes estaba escrito una sola vez dentro de la
 * página, que es lo que obligaba a abrir una pestaña para verlo.
 *
 * `data-ticket` es la marca que usa la regla de impresión de `index.css` para
 * dejar en el papel SOLO esto y esconder el resto de la aplicación. Sin ese
 * atributo, imprimir desde el diálogo sacaría el menú lateral y el velo del
 * fondo.
 *
 * La única excepción a lo de «no pide datos» es el RUC del emisor: ver
 * `useEmpresa()`.
 */
export function TicketBoleta({ cabecera, items }: Props) {
    const ticketRef = useRef<HTMLDivElement>(null);

    /*
     * Antes de imprimir se copia el ticket a un contenedor directo de <body>.
     * Ocultar el resto con `visibility` no basta: aunque no se vea, conserva su
     * altura y el navegador genera hojas en blanco para ese espacio. Una copia
     * aislada permite quitar la aplicación del flujo de impresión sin perder el
     * ticket por estar dentro de ella. También cubre Ctrl+P, no solo el botón.
     */
    useEffect(() => {
        const prepararImpresion = () => {
            if (!ticketRef.current || document.querySelector('[data-ticket-print-root]')) return;

            const printRoot = document.createElement('div');
            printRoot.setAttribute('data-ticket-print-root', '');
            printRoot.appendChild(ticketRef.current.cloneNode(true));
            document.body.appendChild(printRoot);
            document.body.setAttribute('data-printing-ticket', '');
        };

        const limpiarImpresion = () => {
            document.querySelector('[data-ticket-print-root]')?.remove();
            document.body.removeAttribute('data-printing-ticket');
        };

        window.addEventListener('beforeprint', prepararImpresion);
        window.addEventListener('afterprint', limpiarImpresion);

        return () => {
            window.removeEventListener('beforeprint', prepararImpresion);
            window.removeEventListener('afterprint', limpiarImpresion);
            limpiarImpresion();
        };
    }, []);

    /*
     * El RUC sale de `configuracion`, no de aquí.
     *
     * Estuvo escrito a mano en esta línea hasta el 2026-08-21, conviviendo con
     * el de `configuracion` —que decía otro— y con el del emisor de la API de
     * facturación —que decía un tercero—. Un comprobante con el RUC equivocado
     * es un problema tributario, así que ahora hay una sola fuente y se edita
     * en Administración.
     *
     * Se pide una vez por sesión y queda cacheado; mientras no esté, la línea
     * no se pinta: mejor un hueco que un número inventado.
     */
    const { data: empresa } = useEmpresa();
    /* MariaDB devuelve los DECIMAL como cadena; el legacy los emite así y el
       frontend los ha leído siempre con `parseFloat`. Se conserva ese criterio. */
    const num = (v: string | number | boolean | null | undefined): number =>
        typeof v === 'number' ? v : parseFloat(String(v ?? 0)) || 0;

    const importeItem = (item: ItemBoleta): number =>
        num(item.total) || num(item.cantidad) * num(item.precio);

    const subtotalItems = items.reduce((acc, item) => acc + importeItem(item), 0);
    const pagosSeparados = Boolean(Number(cabecera.pagos_separados));
    const pagadoInicio = pagosSeparados ? num(cabecera.pagado_al_ingresar) : cabecera.pagado_inicio ? num(cabecera.monto_pagado_inicio) : 0;
    const descuento = num(cabecera.descuento);
    const totalFinal = pagosSeparados ? num(cabecera.comprobante_total) : num(cabecera.total);
    const pagadoSalida = num(cabecera.pagado_al_salir);

    return (
        <div
            ref={ticketRef}
            data-ticket
            className="receipt-container bg-white w-full max-w-[80mm] p-4 text-xs leading-normal font-mono text-black"
        >
            {/* Cabecera */}
            <div className="text-center mb-2">
                <h1 className="font-bold text-base uppercase mb-1">SAUNA &amp; PISCINA TROPICAL</h1>
                <div className="text-xs leading-tight space-y-0.5">
                    {empresa?.ruc && <p>RUC: {empresa.ruc}</p>}
                    <p>Cel: 981 776 888</p>
                    <p>AV. Confederación N° 646</p>
                    <p className="font-bold">SICUANI-CUSCO-PERÚ</p>
                </div>
            </div>

            {/*
                El tipo de documento y su número, en grande y centrados.
                
                Es como se lee cualquier boleta electrónica peruana, y no es
                decoración: quien recibe el papel tiene que poder identificar el
                comprobante de un vistazo para consultarlo en SUNAT. Antes esto
                era una línea de 11 px perdida entre la fecha y el cliente.
                
                Los dos números NO son lo mismo. `sunat_numero` es el del
                comprobante y el único que vale fuera de casa; `numero_boleta` es
                el correlativo interno del sauna, que va por 1.666 cobros. Por
                eso el primero manda y el segundo queda debajo, en pequeño.
            */}
            {cabecera.sunat_numero && (
                <>
                    <div className="border-b border-dashed border-black my-2" />
                    <div className="text-center py-1 border border-black">
                        <p className="text-2xs font-bold uppercase leading-tight">
                            Boleta de Venta Electrónica
                        </p>
                        <p className="text-sm font-bold tracking-wide leading-tight">
                            {cabecera.sunat_numero}
                        </p>
                    </div>
                    <p className="text-center text-3xs mt-1 leading-tight">
                        N.º interno {cabecera.numero_boleta}
                    </p>
                </>
            )}

            <div className="border-b border-dashed border-black my-2" />

            <div className="text-xs mb-2 leading-tight space-y-0.5">
                <div className="flex justify-between">
                    <span className="font-bold">FECHA:</span>
                    <span>{format(new Date(cabecera.creado_at || new Date()), 'dd/MM/yy HH:mm', { locale: es })}</span>
                </div>

                {/*
                    Sin comprobante electrónico, el número interno va en la
                    misma línea de siempre. El bloque destacado de arriba solo
                    aparece cuando SÍ lo hay.
                */}
                {!cabecera.sunat_numero && (
                    <div className="flex justify-between">
                        <span className="font-bold">BOLETA:</span>
                        <span>{cabecera.numero_boleta}</span>
                    </div>
                )}

                <div className="mt-1 flex gap-1">
                    <span className="font-bold whitespace-nowrap">CLIENTE:</span>
                    <span className="uppercase truncate">{cabecera.cliente_nombre || 'CLIENTE VARIOS'}</span>
                </div>
                {cabecera.cliente_dni && (
                    <div className="flex gap-1">
                        <span className="font-bold">DNI:</span>
                        <span>{cabecera.cliente_dni}</span>
                    </div>
                )}
            </div>

            <div className="border-b border-black border-dashed mb-2" />

            <table className="w-full text-xs mb-2">
                <thead>
                    <tr className="text-left border-b border-black">
                        <th className="pb-1 w-full font-bold">DESCRIPCIÓN</th>
                        <th className="pb-1 text-center font-bold whitespace-nowrap px-1">CANT</th>
                        <th className="pb-1 text-right font-bold whitespace-nowrap">TOTAL</th>
                    </tr>
                </thead>
                <tbody className="divide-stone-400">
                    {items.map((item, idx) => (
                        <tr key={idx}>
                            <td className="py-1 align-top pr-1 leading-tight">
                                {item.es_perdida && <span className="font-bold mr-1">[*P]</span>}
                                {item.descripcion}
                            </td>
                            <td className="py-1 align-top text-center font-bold px-1">{item.cantidad}</td>
                            <td className="py-1 align-top text-right font-bold whitespace-nowrap">
                                {importeItem(item).toFixed(2)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="border-b border-black border-dashed mb-2" />

            <div className="space-y-0.5 text-xs">
                <div className="flex justify-between">
                    <span>SUBTOTAL:</span>
                    <span>{subtotalItems.toFixed(2)}</span>
                </div>

                {descuento > 0 && (
                    <div className="flex justify-between">
                        <span>DESCUENTO:</span>
                        <span>- {descuento.toFixed(2)}</span>
                    </div>
                )}

                {!pagosSeparados && pagadoInicio > 0 && (
                    <div className="flex justify-between">
                        <span>ADELANTO:</span>
                        <span>- {pagadoInicio.toFixed(2)}</span>
                    </div>
                )}

                <div className="flex justify-between font-bold text-sm mt-2 pt-1 border-t border-black">
                    <span>{pagosSeparados ? 'TOTAL DE LA CUENTA:' : 'TOTAL A PAGAR:'}</span>
                    <span>S/ {totalFinal.toFixed(2)}</span>
                </div>

                {pagosSeparados && <>
                    <div className="flex justify-between"><span>PAGADO AL ENTRAR:</span><span>S/ {pagadoInicio.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>PAGADO AL SALIR:</span><span>S/ {pagadoSalida.toFixed(2)}</span></div>
                    <div className="flex justify-between font-bold"><span>SALDO PENDIENTE:</span><span>S/ {Math.max(0, totalFinal - pagadoInicio - pagadoSalida).toFixed(2)}</span></div>
                </>}

                <div className="mt-2 pt-1 text-2xs border-t border-dotted border-black leading-tight">
                    <div className="flex justify-between font-bold mb-1">
                        <span>MÉTODO DE PAGO:</span>
                    </div>
                    {num(pagosSeparados ? cabecera.efectivo_total_cobrado : cabecera.monto_efectivo) > 0 && (
                        <div className="flex justify-between">
                            <span>EFECTIVO:</span>
                            <span>{num(pagosSeparados ? cabecera.efectivo_total_cobrado : cabecera.monto_efectivo).toFixed(2)}</span>
                        </div>
                    )}
                    {num(pagosSeparados ? cabecera.yape_total_cobrado : cabecera.monto_yape) > 0 && (
                        <div className="flex justify-between">
                            <span>YAPE:</span>
                            <span>{num(pagosSeparados ? cabecera.yape_total_cobrado : cabecera.monto_yape).toFixed(2)}</span>
                        </div>
                    )}
                </div>
            </div>

            <div className="text-center mt-4 border-t border-black pt-2 space-y-1">
                <p className="font-bold text-xs uppercase">¡Gracias por su preferencia!</p>

                {/*
                    La leyenda que SUNAT exige en el papel de un comprobante
                    electrónico. Sin ella el ticket no dice qué es, y no es un
                    adorno: es lo que distingue una representación impresa de un
                    recibo interno cualquiera.
                */}
                {cabecera.sunat_numero && (
                    <p className="text-3xs leading-tight uppercase">
                        Representación impresa de la boleta de venta electrónica.
                        Consúltela en www.sunat.gob.pe
                    </p>
                )}
            </div>
        </div>
    );
}
