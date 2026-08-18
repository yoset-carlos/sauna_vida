import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { TONOS, cx, type Tono } from './tokens';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'title'> {
    tono?: Tono;
    /** Obligatorio: es la única etiqueta del botón, y sirve de tooltip. */
    titulo: string;
    icono: ReactNode;
    tamano?: 'sm' | 'md';
    clase?: string;
}

/**
 * Botón cuadrado de acción para filas de tabla y cabeceras.
 *
 * A diferencia del que había en el catálogo de inventario —donde los cinco
 * botones eran `text-gray-400` y solo revelaban su color al pasar el mouse,
 * dejando la fila entera gris— este muestra el color en reposo. El color es
 * la etiqueta de la acción, así que tiene que verse sin interactuar.
 */
export const BotonIcono = ({
    tono = 'neutro',
    titulo,
    icono,
    tamano = 'md',
    clase,
    type = 'button',
    ...resto
}: Props) => (
    <button
        type={type}
        title={titulo}
        aria-label={titulo}
        className={cx(
            'inline-flex items-center justify-center rounded-xl transition-all active:scale-95',
            'outline-none focus-visible:ring-4 disabled:opacity-30 disabled:pointer-events-none',
            tamano === 'sm' ? 'w-8 h-8' : 'w-9 h-9',
            TONOS[tono].suave,
            TONOS[tono].foco,
            clase,
        )}
        {...resto}
    >
        {icono}
    </button>
);
