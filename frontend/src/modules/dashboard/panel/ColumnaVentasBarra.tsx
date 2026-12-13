import { ShoppingCart, ArrowUpRight } from 'lucide-react';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { VentaProducto } from './tipos';

/**
 * Lo más vendido en barra hoy y el total recaudado.
 * Tono ámbar (`editar`) que identifica productos en toda la app.
 */

interface Props {
    top: VentaProducto[];
    total: number;
    totalRegistros: number;
    onVerDetalle: () => void;
}

const ColumnaVentasBarra = ({ top, total, totalRegistros, onVerDetalle }: Props) => (
    <ColumnaResumen
        tono="editar"
        icono={<ShoppingCart size={17} />}
        titulo="Ventas barra"
        insignia={top.length > 0 ? `Top ${top.length}` : undefined}
        pie={
            <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Total del día</span>
                    {totalRegistros > 0 && (
                        <button
                            type="button"
                            onClick={onVerDetalle}
                            className="inline-flex items-center gap-1 text-[10px] font-black text-amber-700 uppercase tracking-wider mt-0.5 hover:text-amber-800 transition-colors text-left"
                        >
                            Ver {totalRegistros} {totalRegistros === 1 ? 'producto' : 'productos'}
                            <ArrowUpRight size={12} />
                        </button>
                    )}
                </div>
                <span className="text-xl font-black text-emerald-950 tracking-tight leading-none shrink-0 tabular-nums">
                    S/ {total.toFixed(2)}
                </span>
            </div>
        }
    >
        {top.length > 0 ? (
            <div className="flex flex-col gap-2">
                {top.map((venta, i) => (
                    <div
                        key={i}
                        style={{ animationDelay: `${Math.min(i, 6) * 35}ms`, animationFillMode: 'backwards' }}
                        className="flex items-center justify-between gap-2.5 p-2.5 bg-white/90 hover:bg-amber-50/70 rounded-2xl border border-amber-200/70 transition-colors animate-slide-up"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums">
                                {i + 1}
                            </span>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs font-bold text-emerald-950 truncate">{venta.nombre}</span>
                                {venta.clientes && venta.clientes.length > 0 && (
                                    <span className="text-[10px] font-medium text-gray-500 truncate">
                                        {venta.clientes.join(' · ')}
                                    </span>
                                )}
                            </div>
                        </div>
                        <span className="shrink-0 font-black text-xs text-amber-700 tabular-nums">
                            S/ {Number(venta.total).toFixed(2)}
                        </span>
                    </div>
                ))}
            </div>
        ) : (
            <VacioResumen
                tono="editar"
                icono={<ShoppingCart size={20} />}
                texto="Sin ventas hoy"
                subtexto="Los productos vendidos en barra o cargados a cuentas se listarán aquí."
            />
        )}
    </ColumnaResumen>
);

export default ColumnaVentasBarra;
