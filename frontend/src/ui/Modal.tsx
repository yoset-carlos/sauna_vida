import { useEffect, useRef, type ReactNode } from 'react';
import ReactDOM from 'react-dom';
import { X } from 'lucide-react';
import { TONOS, cx, type Tono } from './tokens';

type Ancho = 'sm' | 'md' | 'lg' | 'xl' | 'full';
type Nivel = 'modal' | 'modalAlto' | 'alerta';

interface Props {
    abierto?: boolean;
    /** Capa nativa para avisos de sesión por encima de modales antiguos. */
    prioritario?: boolean;
    onCerrar: () => void;
    titulo?: ReactNode;
    /** Segunda línea bajo el título. */
    subtitulo?: ReactNode;
    /** Ícono de lucide-react; se pinta con el `tono`. */
    icono?: ReactNode;
    tono?: Tono;
    ancho?: Ancho;
    /** Orden de apilamiento. `modalAlto` para un modal abierto desde otro. */
    nivel?: Nivel;
    /** Barra inferior fija (botones de acción). */
    pie?: ReactNode;
    /** Desactiva el cierre por clic en el fondo y por Escape. */
    bloqueado?: boolean;
    /** El contenido gestiona su propio padding y scroll. */
    sinRelleno?: boolean;
    children: ReactNode;
}

const ANCHOS: Record<Ancho, string> = {
    sm: 'max-w-sm',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-6xl',
    full: 'max-w-[1200px]',
};

const NIVELES: Record<Nivel, string> = {
    modal: 'z-modal',
    modalAlto: 'z-modalAlto',
    alerta: 'z-alerta',
};

/**
 * Modal único del sistema.
 *
 * Sustituye los 39 overlays que estaban copiados a mano, cada uno con su
 * propio fondo (`#064e3b/80`, `emerald-950/40`, `gray-900/70`, `black/60`) y
 * su z-index inventado. Ese desorden era la causa del salto de color: el
 * backdrop del modal de consumos era verde y su panel azul-noche.
 *
 * Aquí el fondo es siempre el mismo y el panel siempre blanco.
 */
export const Modal = ({
    abierto = true,
    prioritario = false,
    onCerrar,
    titulo,
    subtitulo,
    icono,
    tono = 'crear',
    ancho = 'md',
    nivel = 'modal',
    pie,
    bloqueado = false,
    sinRelleno = false,
    children,
}: Props) => {
    const dialogo = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        if (prioritario && abierto && dialogo.current && !dialogo.current.open) dialogo.current.showModal();
        return () => { dialogo.current?.close(); };
    }, [prioritario, abierto]);
    // Cerrar con Escape. Antes ningún modal lo soportaba.
    useEffect(() => {
        if (!abierto || bloqueado) return;
        const alPulsar = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCerrar();
        };
        window.addEventListener('keydown', alPulsar);
        return () => window.removeEventListener('keydown', alPulsar);
    }, [abierto, bloqueado, onCerrar]);

    // Evitar que el fondo haga scroll mientras el modal está abierto.
    useEffect(() => {
        if (!abierto) return;
        const previo = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previo; };
    }, [abierto]);

    if (!abierto) return null;

    const contenido = (
        <div className={cx('fixed inset-0 flex items-center justify-center p-4', NIVELES[nivel])}>
            <div
                className="absolute inset-0 bg-emerald-950/40 animate-fade-in"
                onClick={bloqueado ? undefined : onCerrar}
            />

            <div
                role="dialog"
                aria-modal="true"
                className={cx(
                    'relative w-full bg-white border border-emerald-100 rounded-[2rem] shadow-2xl',
                    'flex flex-col max-h-[90vh] overflow-hidden animate-zoom-in',
                    ANCHOS[ancho],
                )}
            >
                {(titulo || icono) && (
                    <header className="shrink-0 flex items-start gap-4 px-6 py-5 border-b border-emerald-100 bg-emerald-50/40">
                        {icono && (
                            <div className={cx(
                                'w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center',
                                TONOS[tono].insignia,
                            )}>
                                {icono}
                            </div>
                        )}
                        <div className="min-w-0 flex-1">
                            <h2 className="text-lg font-black text-emerald-950 tracking-tight leading-tight truncate">
                                {titulo}
                            </h2>
                            {subtitulo && (
                                <p className="text-gray-500 text-xs font-bold mt-0.5 truncate">{subtitulo}</p>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={onCerrar}
                            aria-label="Cerrar"
                            disabled={bloqueado}
                            className="shrink-0 w-9 h-9 rounded-xl bg-white border border-emerald-200 text-gray-400
                                       hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50
                                       transition-all flex items-center justify-center active:scale-95"
                        >
                            <X size={18} />
                        </button>
                    </header>
                )}

                <div className={cx(
                    'flex-1 min-h-0 overflow-y-auto custom-scrollbar',
                    !sinRelleno && 'p-6',
                )}>
                    {children}
                </div>

                {pie && (
                    <footer className="shrink-0 px-6 py-4 border-t border-emerald-100 bg-emerald-50/40 flex items-center justify-end gap-3">
                        {pie}
                    </footer>
                )}
            </div>
        </div>
    );
    return ReactDOM.createPortal(prioritario ? <dialog ref={dialogo} className="fixed inset-0 m-0 w-screen h-screen max-w-none max-h-none bg-transparent p-0 border-0" onCancel={e => { e.preventDefault(); if (!bloqueado) onCerrar(); }}>{contenido}</dialog> : contenido, document.body);
};
