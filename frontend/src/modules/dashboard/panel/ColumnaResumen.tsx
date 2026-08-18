import React from 'react';
import { TONOS, cx, type Tono } from '../../../ui';

/**
 * Columna de la franja de resumen.
 *
 * Las tres columnas comparten una sola superficie blanca: los divisores son
 * líneas internas, no bordes de tarjeta. Por eso el color de cada una vive en el
 * punto y el ícono — es lo que queda del código de color de `tokens.ts` cuando
 * no hay un borde propio que teñir.
 */

interface Props {
    tono: Tono;
    icono: React.ReactNode;
    titulo: string;
    /** Insignia a la derecha del título. Se omite si no hay nada que avisar. */
    insignia?: string;
    children: React.ReactNode;
    /** Bloque fijo al pie, separado por un divisor (p. ej. el total del día). */
    pie?: React.ReactNode;
}

const ColumnaResumen = ({ tono, icono, titulo, insignia, children, pie }: Props) => (
    <div className="h-[260px] flex flex-col p-5 gap-3 min-w-0">
        {/* La insignia mide más que el texto: la fila se fija en 28px para que los tres
            títulos de la franja queden a la misma altura, la tengan o no. */}
        <div className="h-7 flex items-center gap-2.5 shrink-0">
            <span className={cx('w-2 h-2 rounded-full shrink-0', TONOS[tono].punto)} />
            <span className={cx('shrink-0', TONOS[tono].texto)}>{icono}</span>
            <h4 className={cx('text-[11px] font-black uppercase tracking-[0.2em] truncate', TONOS[tono].texto)}>{titulo}</h4>
            {insignia && (
                <span className={cx('ml-auto shrink-0 px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider', TONOS[tono].insignia)}>
                    {insignia}
                </span>
            )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">{children}</div>

        {pie && <div className="shrink-0 pt-3 border-t border-emerald-100">{pie}</div>}
    </div>
);

export default ColumnaResumen;
