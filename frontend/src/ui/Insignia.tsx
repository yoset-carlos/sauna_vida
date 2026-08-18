import type { ReactNode } from 'react';
import { TONOS, cx, type Tono } from './tokens';

interface Props {
    tono?: Tono;
    /** Punto de color a la izquierda (estados: activo, agotado, pendiente). */
    punto?: boolean;
    icono?: ReactNode;
    tamano?: 'sm' | 'md';
    clase?: string;
    children: ReactNode;
}

/** Etiqueta de estado o de tipo. Reemplaza los mapas de badges locales. */
export const Insignia = ({
    tono = 'neutro',
    punto = false,
    icono,
    tamano = 'md',
    clase,
    children,
}: Props) => (
    <span className={cx(
        'inline-flex items-center gap-1.5 rounded-lg font-black uppercase tracking-widest whitespace-nowrap',
        tamano === 'sm' ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]',
        TONOS[tono].insignia,
        clase,
    )}>
        {punto && <span className={cx('w-1.5 h-1.5 rounded-full shrink-0', TONOS[tono].punto)} />}
        {icono}
        {children}
    </span>
);
