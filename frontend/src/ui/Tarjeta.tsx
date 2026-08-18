import type { ReactNode } from 'react';
import { TONOS, cx, type Tono } from './tokens';

interface Props {
    /** Pinta el borde y el ícono con el color de la intención. */
    tono?: Tono;
    titulo?: ReactNode;
    icono?: ReactNode;
    /** Contenido alineado a la derecha del encabezado (acciones, totales). */
    accion?: ReactNode;
    /** El contenido gestiona su propio padding. */
    sinRelleno?: boolean;
    clase?: string;
    children: ReactNode;
}

const BORDES: Record<Tono, string> = {
    crear: 'border-emerald-200',
    editar: 'border-amber-200',
    stock: 'border-sky-200',
    historial: 'border-violet-200',
    eliminar: 'border-rose-200',
    neutro: 'border-emerald-100',
};

/**
 * Superficie blanca del tema claro. El acento de color va en el borde y en el
 * ícono; el fondo se mantiene blanco para que el contenido siga siendo legible
 * en jornadas largas.
 */
export const Tarjeta = ({
    tono = 'neutro',
    titulo,
    icono,
    accion,
    sinRelleno = false,
    clase,
    children,
}: Props) => {
    const t = tono;
    return (
        <section className={cx(
            'bg-white border rounded-[2rem] shadow-sm overflow-hidden',
            BORDES[t],
            clase,
        )}>
            {(titulo || icono || accion) && (
                <header className="flex items-center gap-3 px-5 py-4 border-b border-emerald-50">
                    {icono && (
                        <div className={cx(
                            'w-9 h-9 shrink-0 rounded-xl flex items-center justify-center',
                            TONOS[t].insignia,
                        )}>
                            {icono}
                        </div>
                    )}
                    {titulo && (
                        <h3 className={cx(
                            'flex-1 min-w-0 text-[11px] font-black uppercase tracking-widest truncate',
                            TONOS[t].texto,
                        )}>
                            {titulo}
                        </h3>
                    )}
                    {accion && <div className="shrink-0">{accion}</div>}
                </header>
            )}
            <div className={cx(!sinRelleno && 'p-5')}>{children}</div>
        </section>
    );
};
