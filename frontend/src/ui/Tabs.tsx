import type { ReactNode } from 'react';
import { TONOS, cx, type Tono } from './tokens';

export interface Pestana<T extends string = string> {
    id: T;
    etiqueta: string;
    icono?: ReactNode;
    /** Contador a la derecha de la etiqueta. */
    conteo?: number;
    /** Color propio de la pestaña. Por defecto, el del grupo. */
    tono?: Tono;
}

interface Props<T extends string> {
    pestanas: Pestana<T>[];
    activa: T;
    onCambiar: (id: T) => void;
    /** Tono por defecto de la pestaña activa. */
    tono?: Tono;
    /** `pildora` = contenedor redondeado; `linea` = subrayado inferior. */
    variante?: 'pildora' | 'linea';
    clase?: string;
}

/**
 * Grupo de pestañas. El markup era idéntico —y estaba copiado— en Clientes e
 * Inventario (`bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100`).
 *
 * Cada pestaña puede llevar su propio tono, que es lo que permite que los
 * filtros de tipo del inventario (Venta / Alquiler / Servicio) se pinten con
 * el color de su categoría en vez de todos en verde.
 */
export const Tabs = <T extends string>({
    pestanas,
    activa,
    onCambiar,
    tono = 'crear',
    variante = 'pildora',
    clase,
}: Props<T>) => {
    if (variante === 'linea') {
        return (
            <div className={cx('flex items-center gap-1 border-b border-emerald-100 overflow-x-auto custom-scrollbar', clase)}>
                {pestanas.map((p) => {
                    const esActiva = p.id === activa;
                    const t = p.tono || tono;
                    return (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => onCambiar(p.id)}
                            aria-current={esActiva}
                            className={cx(
                                'inline-flex items-center gap-2 px-4 py-3 text-[10px] font-black uppercase tracking-widest',
                                'border-b-2 -mb-px transition-all whitespace-nowrap',
                                esActiva
                                    ? cx(TONOS[t].texto, 'border-current')
                                    : 'text-gray-400 border-transparent hover:text-emerald-700',
                            )}
                        >
                            {p.icono}
                            {p.etiqueta}
                            {p.conteo !== undefined && (
                                <span className={cx(
                                    'px-1.5 py-0.5 rounded-md text-[9px]',
                                    esActiva ? TONOS[t].insignia : 'bg-gray-100 text-gray-500',
                                )}>
                                    {p.conteo}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        );
    }

    return (
        <div className={cx(
            'inline-flex items-center gap-1 bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100',
            'overflow-x-auto custom-scrollbar max-w-full',
            clase,
        )}>
            {pestanas.map((p) => {
                const esActiva = p.id === activa;
                const t = p.tono || tono;
                return (
                    <button
                        key={p.id}
                        type="button"
                        onClick={() => onCambiar(p.id)}
                        aria-current={esActiva}
                        className={cx(
                            'inline-flex items-center gap-2 px-5 h-10 rounded-[1.5rem] whitespace-nowrap',
                            'text-[10px] font-black uppercase tracking-widest transition-all active:scale-95',
                            esActiva
                                ? cx(TONOS[t].solido, 'shadow-md')
                                : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 border border-transparent',
                        )}
                    >
                        {p.icono}
                        {p.etiqueta}
                        {p.conteo !== undefined && (
                            <span className={cx(
                                'px-1.5 py-0.5 rounded-md text-[9px]',
                                esActiva ? 'bg-white/20' : 'bg-emerald-100 text-emerald-700',
                            )}>
                                {p.conteo}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
};
