import { Insignia, TONOS, cx, type Tono } from '../../../ui';

/**
 * Encabezado de una banda del panel.
 *
 * Estructura visual clara con barra de acento semántico, título legible,
 * línea divisoria tenue e insignia de estado para guiar el escaneo visual.
 */

interface Props {
    titulo: string;
    nota: string;
    tono?: Tono;
    /** Cuántos elementos hay en curso. Si no se pasa, no se muestra insignia. */
    contador?: number;
}

const TituloBanda = ({ titulo, nota, tono = 'crear', contador }: Props) => (
    <div className="flex items-center gap-3 px-1 shrink-0">
        <span className={cx('w-1.5 h-4 rounded-full shrink-0', TONOS[tono].punto)} aria-hidden="true" />
        <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="text-xs font-black text-emerald-950 uppercase tracking-[0.2em] whitespace-nowrap">
                {titulo}
            </h3>
            <span className="hidden sm:inline text-[10px] font-bold text-gray-500 uppercase tracking-widest truncate">
                · {nota}
            </span>
        </div>
        <div className="flex-1 h-px bg-emerald-200/60" aria-hidden="true" />
        {contador !== undefined && (
            contador > 0 ? (
                <Insignia tono="editar" punto tamano="sm" clase="tabular-nums">
                    {contador} en curso
                </Insignia>
            ) : (
                <Insignia tono="crear" tamano="sm">
                    Sin pendientes
                </Insignia>
            )
        )}
    </div>
);

export default TituloBanda;
