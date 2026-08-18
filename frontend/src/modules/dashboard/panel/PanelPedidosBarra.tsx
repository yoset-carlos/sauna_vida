import { GlassWater, Check, CheckCircle2 } from 'lucide-react';
import type { PedidoPendiente } from './tipos';

/**
 * Comanda de cocina: lo pedido y todavía no entregado. Cada fila se marca con
 * el check y desaparece al instante (la baja optimista la hace DashboardPage).
 *
 * Igual que PanelDuchas, el marco de la tarjeta lo pone el contenedor de la
 * banda; aquí sólo va el contenido.
 */

interface Props {
    pedidos: PedidoPendiente[];
    onEntregar: (id: number) => void;
}

/** Números de llave de la visita de un pedido, ya listos para mostrar ('' si no hay). */
const llavesDePedido = (pedido: PedidoPendiente): string =>
    (pedido.visita?.llaves ?? [])
        .map((llave) => llave?.numero)
        .filter((nro) => nro !== null && nro !== undefined && `${nro}`.trim() !== '')
        .join(', ');

const PanelPedidosBarra = ({ pedidos, onEntregar }: Props) => (
    <div className="flex flex-col h-full min-h-0">
        <div className="px-5 py-4 border-b border-amber-100 flex items-center gap-3 shrink-0 bg-amber-50/50">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-amber-100 border-amber-200 text-amber-600 shadow-sm">
                <GlassWater size={20} />
            </div>
            <div className="flex-1 min-w-0">
                <h3 className="text-sm font-black leading-none uppercase tracking-widest text-amber-700">Pedidos barra</h3>
                <p className="text-[8px] text-amber-600 uppercase tracking-[0.3em] font-black mt-1.5">En preparación</p>
            </div>
            <div className="px-3 py-1 rounded-lg bg-amber-100 border border-amber-200 shrink-0">
                <span className="text-[10px] font-black text-amber-800 tracking-widest uppercase">
                    {pedidos.length} en cola
                </span>
            </div>
        </div>

        {pedidos.length > 0 ? (
            /* Las filas van en ámbar como la tarjeta: antes eran grises y
               la card parecía de otro módulo por dentro. */
            <div className="p-4 overflow-y-auto custom-scrollbar flex-1 min-h-0 space-y-2">
                {pedidos.map((pedido) => (
                    <div key={pedido.id} className="p-3 rounded-2xl border border-amber-100 bg-amber-50/60 flex items-center justify-between gap-3 hover:bg-amber-50 transition-all">
                        <div className="flex items-center gap-3 overflow-hidden">
                            <div className="w-10 h-10 rounded-xl bg-white border border-amber-200 flex items-center justify-center text-amber-700 font-black text-sm shrink-0 shadow-sm">
                                {pedido.cantidad}
                            </div>
                            <div className="overflow-hidden">
                                <p className="text-sm font-black text-emerald-950 truncate tracking-tighter">
                                    {pedido.producto?.nombre || pedido.servicio?.nombre || 'Producto'}
                                </p>
                                <p className="text-[10px] text-gray-500 font-black uppercase tracking-widest mt-1 truncate">
                                    {pedido.visita?.cliente?.nombre || 'Cliente'}
                                    {/* Se filtran las llaves sin número: si no, la fila terminaba en un "#," suelto. */}
                                    {llavesDePedido(pedido) && <span className="text-gray-400 ml-2 italic">#{llavesDePedido(pedido)}</span>}
                                </p>
                            </div>
                        </div>
                        <button
                            onClick={() => onEntregar(pedido.id)}
                            aria-label="Marcar como entregado"
                            className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center hover:bg-emerald-500 hover:text-white transition-all shrink-0 active:scale-90"
                        >
                            <Check size={20} />
                        </button>
                    </div>
                ))}
            </div>
        ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-14 h-14 rounded-full flex items-center justify-center bg-gray-50 text-gray-300 border border-gray-100 mb-3">
                    <CheckCircle2 size={28} strokeWidth={1.5} />
                </div>
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400">Barra libre</p>
            </div>
        )}
    </div>
);

export default PanelPedidosBarra;
