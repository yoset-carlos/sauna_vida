import type { InputHTMLAttributes, ReactNode } from 'react';
import { cx } from './tokens';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
    etiqueta?: string;
    /** Mensaje de error; pinta el borde en rose. */
    error?: string;
    /** Ayuda bajo el campo. */
    ayuda?: string;
    /** Ícono decorativo dentro del campo, a la izquierda. */
    icono?: ReactNode;
    /** Cifra grande y centrada (cantidades, montos). */
    destacado?: boolean;
    clase?: string;
}

/**
 * Campo de texto del sistema, extraído del patrón de
 * `inventario/AjusteStockModal.tsx`, que CLAUDE.md marca como canónico.
 */
export const Campo = ({
    etiqueta,
    error,
    ayuda,
    icono,
    destacado = false,
    clase,
    id,
    ...resto
}: Props) => {
    const idCampo = id || (etiqueta ? `campo-${etiqueta.replace(/\s+/g, '-').toLowerCase()}` : undefined);

    return (
        <div className="space-y-2">
            {etiqueta && (
                <label htmlFor={idCampo} className="etiqueta block">
                    {etiqueta}
                </label>
            )}

            <div className="relative">
                {icono && (
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-400 pointer-events-none">
                        {icono}
                    </span>
                )}
                <input
                    id={idCampo}
                    aria-invalid={!!error}
                    className={cx(
                        'w-full bg-white border rounded-2xl font-bold text-emerald-950',
                        'placeholder:text-emerald-300 outline-none transition-all',
                        'focus:ring-4 disabled:opacity-50 disabled:bg-emerald-50/50',
                        destacado
                            ? 'h-20 text-5xl font-black text-center bg-emerald-50/50 focus:bg-white'
                            : 'h-12 text-sm px-4',
                        !!icono && !destacado && 'pl-12',
                        error
                            ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-200/30'
                            : 'border-emerald-200 focus:border-emerald-400 focus:ring-emerald-200/20',
                        clase,
                    )}
                    {...resto}
                />
            </div>

            {error && (
                <p className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {error}
                </p>
            )}
            {ayuda && !error && (
                <p className="text-[11px] font-bold text-gray-500">{ayuda}</p>
            )}
        </div>
    );
};
