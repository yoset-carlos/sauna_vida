import React from 'react';
import { Insignia, TONOS, cx, type Tono } from '../../../ui';

/**
 * Tarjeta individual de la banda "Cómo va el día".
 *
 * Comparte la misma geometría, elevación y franja superior semántica que
 * `TarjetaIndicador`, manteniendo la coherencia visual de todo el Dashboard.
 */

interface Props {
    tono: Tono;
    icono: React.ReactNode;
    titulo: string;
    /** Insignia a la derecha del título. Se omite si no hay nada que avisar. */
    insignia?: string;
    puntoInsignia?: boolean;
    children: React.ReactNode;
    /** Bloque fijo al pie, separado por un divisor (p. ej. el total del día). */
    pie?: React.ReactNode;
}

const ESTILOS: Record<Tono, { fondo: string; borde: string; franja: string; sombra: string }> = {
    crear: {
        fondo: 'bg-gradient-to-br from-emerald-50/70 via-white to-white',
        borde: 'border-emerald-200 hover:border-emerald-300',
        franja: 'border-t-emerald-500',
        sombra: 'hover:shadow-emerald-900/10',
    },
    editar: {
        fondo: 'bg-gradient-to-br from-amber-50/70 via-white to-white',
        borde: 'border-amber-200 hover:border-amber-300',
        franja: 'border-t-amber-500',
        sombra: 'hover:shadow-amber-900/10',
    },
    stock: {
        fondo: 'bg-gradient-to-br from-sky-50/70 via-white to-white',
        borde: 'border-sky-200 hover:border-sky-300',
        franja: 'border-t-sky-500',
        sombra: 'hover:shadow-sky-900/10',
    },
    historial: {
        fondo: 'bg-gradient-to-br from-violet-50/70 via-white to-white',
        borde: 'border-violet-200 hover:border-violet-300',
        franja: 'border-t-violet-500',
        sombra: 'hover:shadow-violet-900/10',
    },
    eliminar: {
        fondo: 'bg-gradient-to-br from-rose-50/70 via-white to-white',
        borde: 'border-rose-200 hover:border-rose-300',
        franja: 'border-t-rose-500',
        sombra: 'hover:shadow-rose-900/10',
    },
    neutro: {
        fondo: 'bg-white',
        borde: 'border-emerald-100 hover:border-emerald-200',
        franja: 'border-t-gray-300',
        sombra: 'hover:shadow-emerald-900/5',
    },
};

const ColumnaResumen = ({ tono, icono, titulo, insignia, puntoInsignia = false, children, pie }: Props) => {
    const e = ESTILOS[tono];

    return (
        <article
            className={cx(
                'group relative h-[300px] flex flex-col p-5 gap-3.5 min-w-0 overflow-hidden',
                'rounded-3xl border border-t-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl',
                e.fondo,
                e.borde,
                e.franja,
                e.sombra,
            )}
        >
            <header className="flex items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div
                        className={cx(
                            'w-9 h-9 shrink-0 rounded-xl flex items-center justify-center',
                            'transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6',
                            TONOS[tono].insignia,
                        )}
                    >
                        {icono}
                    </div>
                    <h4 className={cx('text-xs font-black uppercase tracking-wider truncate', TONOS[tono].texto)}>
                        {titulo}
                    </h4>
                </div>
                {insignia && (
                    <Insignia tono={tono} punto={puntoInsignia} tamano="sm" clase="shrink-0 tabular-nums">
                        {insignia}
                    </Insignia>
                )}
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5">{children}</div>

            {pie && <footer className="shrink-0 pt-3 border-t border-gray-200/80">{pie}</footer>}
        </article>
    );
};

export default ColumnaResumen;
