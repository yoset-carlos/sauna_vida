import { Sparkles } from 'lucide-react';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { ServicioResumen } from './tipos';

/**
 * Servicios registrados hoy, en violeta — el tono de 'servicio' en tokens.ts.
 * Escala cada barra respecto al servicio más solicitado del día para mostrar proporción real.
 */

interface Props {
    servicios: ServicioResumen[];
}

const ColumnaServicios = ({ servicios }: Props) => {
    const totalHoy = servicios.reduce((acc, s) => acc + (Number(s.cantidad) || 0), 0);
    const maxCantidad = Math.max(1, ...servicios.map((s) => Number(s.cantidad) || 0));

    return (
        <ColumnaResumen
            tono="historial"
            icono={<Sparkles size={17} />}
            titulo="Servicios"
            insignia={totalHoy > 0 ? `${totalHoy} hoy` : undefined}
            pie={
                servicios.length > 0 ? (
                    <div className="flex items-center justify-between text-xs">
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                            Tipos activos
                        </span>
                        <span className="font-black text-violet-700 tabular-nums">
                            {servicios.length} {servicios.length === 1 ? 'servicio' : 'servicios'}
                        </span>
                    </div>
                ) : undefined
            }
        >
            {servicios.length > 0 ? (
                <div className="flex flex-col gap-3">
                    {servicios.map((servicio, i) => {
                        const pct = Math.min(100, Math.max(8, Math.round((servicio.cantidad / maxCantidad) * 100)));
                        return (
                            <div
                                key={i}
                                style={{ animationDelay: `${Math.min(i, 6) * 35}ms`, animationFillMode: 'backwards' }}
                                className="flex flex-col gap-1.5 animate-slide-up"
                            >
                                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                                    <span className="truncate text-emerald-950">{servicio.nombre}</span>
                                    <span className="shrink-0 px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-[11px] font-black text-violet-700 tabular-nums">
                                        {servicio.cantidad}
                                    </span>
                                </div>
                                <div className="h-2 w-full rounded-full overflow-hidden bg-violet-100/80">
                                    <div
                                        className="h-full rounded-full bg-violet-500 transition-all duration-500"
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <VacioResumen
                    tono="historial"
                    icono={<Sparkles size={20} />}
                    texto="Sin servicios hoy"
                    subtexto="Las entradas, duchas y servicios aparecerán conforme ingresen clientes."
                />
            )}
        </ColumnaResumen>
    );
};

export default ColumnaServicios;
