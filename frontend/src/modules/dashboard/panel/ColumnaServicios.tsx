import { Activity } from 'lucide-react';
import ColumnaResumen from './ColumnaResumen';
import VacioResumen from './VacioResumen';
import type { ServicioResumen } from './tipos';

/**
 * Servicios registrados hoy, en violeta — el tono de 'servicio' en tokens.ts.
 */

interface Props {
    servicios: ServicioResumen[];
}

/**
 * Tope de la barra. Es un valor de referencia, no un máximo real: con más de 20
 * servicios del mismo tipo la barra se queda llena. Sirve para comparar entre
 * servicios de un mismo día, no para medir en absoluto.
 */
const TOPE_BARRA = 20;

const ColumnaServicios = ({ servicios }: Props) => (
    <ColumnaResumen tono="historial" icono={<Activity size={16} />} titulo="Servicios">
        {servicios.length > 0 ? (
            <div className="flex flex-col gap-3.5">
                {servicios.map((servicio, i) => (
                    <div key={i} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-tighter text-gray-800">
                            <span className="truncate pr-2">{servicio.nombre}</span>
                            <span className="text-violet-600 shrink-0">{servicio.cantidad}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full overflow-hidden bg-violet-100">
                            <div
                                className="h-full rounded-full bg-violet-500"
                                style={{ width: `${Math.min((servicio.cantidad / TOPE_BARRA) * 100, 100)}%` }}
                            />
                        </div>
                    </div>
                ))}
            </div>
        ) : (
            <VacioResumen texto="Sin registros" />
        )}
    </ColumnaResumen>
);

export default ColumnaServicios;
