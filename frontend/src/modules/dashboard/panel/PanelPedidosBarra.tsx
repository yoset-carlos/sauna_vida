import { GlassWater, Check, CheckCircle2, KeyRound } from 'lucide-react';
import { Insignia } from '../../../ui';
import type { PedidoPendiente } from './tipos';

/**
 * Comandas de barra/cocina pendientes de entrega.
 * Tono ámbar (`editar`) consistente con productos de barra en `tokens.ts`.
 */

interface Props {
    pedidos: PedidoPendiente[];
    onEntregar: (id: number) => void;
}

const llavesDePedido = (pedido: PedidoPendiente): string =>
    (pedido.visita?.llaves ?? [])
        .map((llave) => llave?.numero)
        .filter((nro) => nro !== null && nro !== undefined && `${nro}`.trim() !== '')
        .join(', ');

const PanelPedidosBarra = ({ pedidos, onEntregar }: Props) => (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
        <header className="px-5 py-4 border-b border-amber-100 flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-amber-50/80 via-white to-white">
            <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center border bg-amber-50 border-amber-200 text-amber-600 shadow-sm transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                    <GlassWater size={20} />
                </div>
                <div className="min-w-0">
                    <h3 className="text-xs font-black leading-none uppercase tracking-wider text-amber-700 truncate">
                        Pedidos en barra
                    </h3>
                    <p className="text-[11px] text-gray-500 font-semibold mt-1 truncate">
                        Comandas por entregar
                    </p>
                </div>
            </div>
            <Insignia
                tono={pedidos.length > 0 ? 'editar' : 'crear'}
                punto={pedidos.length > 0}
                tamano="sm"
                clase="shrink-0 tabular-nums"
            >
                {pedidos.length > 0 ? `${pedidos.length} pendientes` : 'Al día'}
            </Insignia>
        </header>

        {pedidos.length > 0 ? (
            <div className="p-4 overflow-y-auto custom-scrollbar flex-1 min-h-0 space-y-2.5">
                {pedidos.map((pedido, i) => {
                    const llaves = llavesDePedido(pedido);
                    return (
                        <div
                            key={pedido.id}
                            style={{ animationDelay: `${Math.min(i, 8) * 35}ms`, animationFillMode: 'backwards' }}
                            className="p-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 flex items-center justify-between gap-3 hover:bg-amber-50/80 hover:border-amber-300 transition-all shadow-sm animate-slide-up"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-white border border-amber-200 flex items-center justify-center text-amber-700 font-black text-sm shrink-0 shadow-sm tabular-nums">
                                    {pedido.cantidad}×
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-black text-emerald-950 truncate tracking-tight">
                                        {pedido.producto?.nombre || pedido.servicio?.nombre || 'Producto'}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                        <span className="text-xs text-gray-600 font-bold truncate max-w-[130px]">
                                            {pedido.visita?.cliente?.nombre || 'Cliente'}
                                        </span>
                                        {llaves && (
                                            <Insignia
                                                tono="editar"
                                                tamano="sm"
                                                icono={<KeyRound size={10} aria-hidden="true" />}
                                                clase="normal-case tracking-normal"
                                            >
                                                #{llaves}
                                            </Insignia>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => onEntregar(pedido.id)}
                                aria-label="Marcar como entregado"
                                className="h-10 px-3.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center gap-1.5 transition-all shrink-0 active:scale-95 shadow-sm text-[10px] font-black uppercase tracking-wider"
                            >
                                <Check size={15} strokeWidth={2.5} />
                                <span className="hidden sm:inline">Entregar</span>
                            </button>
                        </div>
                    );
                })}
            </div>
        ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2 animate-fade-in">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-emerald-50 text-emerald-600 border border-emerald-200 transition-transform duration-300 group-hover:scale-105">
                    <CheckCircle2 size={22} />
                </div>
                <p className="text-[11px] font-black uppercase tracking-[0.18em] text-emerald-950/75">Barra al día</p>
                <p className="text-[11px] font-medium text-gray-500">
                    Todos los pedidos han sido preparados y entregados.
                </p>
            </div>
        )}
    </div>
);

export default PanelPedidosBarra;
