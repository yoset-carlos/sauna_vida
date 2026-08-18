import { ShoppingCart } from 'lucide-react';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { VentaProducto } from './tipos';

/**
 * Lo más vendido en barra hoy (el backend recorta a 5) y el total recaudado.
 * La lista scrollea por dentro; el total queda fijo al pie porque es la cifra
 * que se contrasta con la caja al cerrar el turno.
 */

interface Props {
    top: VentaProducto[];
    total: number;
    /** Cuántas ventas hay en total; si es 0 no se ofrece "ver más". */
    totalRegistros: number;
    onVerDetalle: () => void;
}

const ColumnaVentasBarra = ({ top, total, totalRegistros, onVerDetalle }: Props) => (
    <ColumnaResumen
        tono="editar"
        icono={<ShoppingCart size={16} />}
        titulo="Ventas barra"
        pie={
            <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col min-w-0">
                    <span className="text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Total del día</span>
                    {totalRegistros > 0 && (
                        <button
                            onClick={onVerDetalle}
                            className="text-[9px] font-black text-emerald-600 uppercase tracking-wider underline mt-1 hover:text-emerald-700 transition-colors text-left"
                        >
                            Ver las {totalRegistros} ventas
                        </button>
                    )}
                </div>
                <span className="text-2xl font-black text-emerald-950 tracking-tighter leading-none shrink-0">
                    S/ {total.toFixed(0)}
                </span>
            </div>
        }
    >
        {top.length > 0 ? (
            <div className="flex flex-col gap-2">
                {top.map((venta, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 p-2.5 bg-amber-50/60 rounded-xl border border-amber-100">
                        <div className="flex flex-col gap-0.5 overflow-hidden">
                            <span className="text-[11px] font-black uppercase tracking-tighter text-emerald-950 truncate">{venta.nombre}</span>
                            {venta.clientes && venta.clientes.length > 0 && (
                                <span className="text-[9px] font-black text-gray-500 tracking-wide truncate">
                                    {venta.clientes.join(' · ')}
                                </span>
                            )}
                        </div>
                        {/* Number(): un SUM sobre DECIMAL puede llegar como cadena y toFixed reventaría. */}
                        <span className="shrink-0 font-black text-sm text-amber-600">S/ {Number(venta.total).toFixed(0)}</span>
                    </div>
                ))}
            </div>
        ) : (
            <VacioResumen texto="Sin ventas" />
        )}
    </ColumnaResumen>
);

export default ColumnaVentasBarra;
