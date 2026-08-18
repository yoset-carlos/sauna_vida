import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { TONOS, cx, type Tono } from './tokens';

type Variante = 'solido' | 'suave' | 'fantasma';
type Tamano = 'sm' | 'md' | 'lg';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
    tono?: Tono;
    variante?: Variante;
    tamano?: Tamano;
    /** Ícono de lucide-react a la izquierda del texto. */
    icono?: ReactNode;
    /** Muestra spinner y bloquea el botón. */
    cargando?: boolean;
    /** Ocupa todo el ancho disponible. */
    ancho?: boolean;
    children?: ReactNode;
    /** Escotilla de escape para casos puntuales (posicionamiento, ancho fijo). */
    clase?: string;
}

const TAMANOS: Record<Tamano, string> = {
    sm: 'h-9 px-4 text-[10px] gap-1.5 rounded-xl',
    md: 'h-12 px-6 text-[11px] gap-2 rounded-2xl',
    lg: 'h-14 px-8 text-xs gap-2.5 rounded-2xl',
};

/**
 * Botón del sistema. El color sale siempre de `tokens.ts` según la intención
 * de la acción, nunca se escribe a mano en la pantalla que lo usa.
 */
export const Boton = ({
    tono = 'crear',
    variante = 'solido',
    tamano = 'md',
    icono,
    cargando = false,
    ancho = false,
    children,
    clase,
    disabled,
    type = 'button',
    ...resto
}: Props) => (
    <button
        type={type}
        disabled={disabled || cargando}
        className={cx(
            'inline-flex items-center justify-center font-black uppercase tracking-widest',
            'transition-all active:scale-95 shadow-sm outline-none',
            'focus-visible:ring-4 disabled:opacity-40 disabled:pointer-events-none',
            TAMANOS[tamano],
            TONOS[tono][variante],
            TONOS[tono].foco,
            ancho && 'w-full',
            clase,
        )}
        {...resto}
    >
        {cargando ? <Loader2 size={16} className="animate-spin" /> : icono}
        {children}
    </button>
);
