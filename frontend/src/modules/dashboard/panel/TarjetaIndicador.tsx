import React from 'react';
import { CloudOff } from 'lucide-react';
import { Insignia, TONOS, cx, type Tono } from '../../../ui';

/**
 * Tarjeta de indicador del panel.
 * Cada una toma el color semántico de lo que mide y añade elevación sutil al pasar.
 */

interface Props {
    etiqueta: string;
    valor: string | number;
    subtexto: string;
    tonoSubtexto?: string;
    icono: React.ReactNode;
    tono?: Tono;
    destacado?: boolean;
    desactualizado?: boolean;
    avisoDesactualizado?: string;
    tituloAviso?: string;
}

const ESTILOS: Record<Tono, { fondo: string; borde: string; franja: string; sombra: string }> = {
    crear: {
        fondo: 'bg-gradient-to-br from-emerald-50/80 via-white to-white',
        borde: 'border-emerald-200 hover:border-emerald-300',
        franja: 'border-t-emerald-500',
        sombra: 'hover:shadow-emerald-900/10',
    },
    editar: {
        fondo: 'bg-gradient-to-br from-amber-50/80 via-white to-white',
        borde: 'border-amber-200 hover:border-amber-300',
        franja: 'border-t-amber-500',
        sombra: 'hover:shadow-amber-900/10',
    },
    stock: {
        fondo: 'bg-gradient-to-br from-sky-50/80 via-white to-white',
        borde: 'border-sky-200 hover:border-sky-300',
        franja: 'border-t-sky-500',
        sombra: 'hover:shadow-sky-900/10',
    },
    historial: {
        fondo: 'bg-gradient-to-br from-violet-50/80 via-white to-white',
        borde: 'border-violet-200 hover:border-violet-300',
        franja: 'border-t-violet-500',
        sombra: 'hover:shadow-violet-900/10',
    },
    eliminar: {
        fondo: 'bg-gradient-to-br from-rose-50/80 via-white to-white',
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

const TarjetaIndicador = ({
    etiqueta,
    valor,
    subtexto,
    tonoSubtexto,
    icono,
    tono = 'crear',
    destacado,
    desactualizado = false,
    avisoDesactualizado,
    tituloAviso,
}: Props) => {
    const e = ESTILOS[tono];
    return (
        <div
            className={cx(
                'relative group overflow-hidden rounded-3xl border border-t-4 shadow-sm',
                'transition-all duration-300 hover:-translate-y-1 hover:shadow-xl p-5',
                e.fondo,
                e.borde,
                e.franja,
                e.sombra,
                destacado && 'ring-2 ring-amber-400',
            )}
        >
            <div className="flex items-center justify-between mb-3.5 relative z-10">
                <div className="flex items-center gap-3 min-w-0">
                    <div
                        className={cx(
                            'w-10 h-10 shrink-0 rounded-xl flex items-center justify-center',
                            'transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6',
                            TONOS[tono].insignia,
                        )}
                    >
                        {icono}
                    </div>
                    <p className={cx('text-xs font-black uppercase tracking-wider truncate', TONOS[tono].texto)}>
                        {etiqueta}
                    </p>
                </div>
                {destacado && (
                    <div className="animate-pulse bg-amber-500 w-2.5 h-2.5 shrink-0 rounded-full shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
                )}
            </div>

            <div className="space-y-1.5 relative z-10">
                <p
                    className={cx(
                        'text-3xl font-black tracking-tight leading-none tabular-nums',
                        desactualizado ? 'text-gray-400' : 'text-emerald-950',
                    )}
                    title={tituloAviso}
                >
                    {valor}
                </p>
                {desactualizado ? (
                    <div className="pt-1">
                        <Insignia tono="editar" tamano="sm" icono={<CloudOff size={11} />}>
                            {avisoDesactualizado || 'sin confirmar'}
                        </Insignia>
                    </div>
                ) : (
                    <p className={cx('text-xs font-semibold pt-0.5 truncate', tonoSubtexto || 'text-gray-500')}>
                        {subtexto}
                    </p>
                )}
            </div>
        </div>
    );
};

export default TarjetaIndicador;
