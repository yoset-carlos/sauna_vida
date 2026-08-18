import React from 'react';
import { CloudOff } from 'lucide-react';
import { Insignia, TONOS, cx, type Tono } from '../../../ui';

/**
 * Tarjeta de indicador del panel.
 *
 * Cada una toma el color de LO QUE MIDE, no un color decorativo: aforo en azul,
 * dinero que entra en verde, saldo acumulado en violeta, pendientes en ámbar.
 * Así se distingue "gente" de "dinero" sin leer la etiqueta.
 *
 * El color va en la franja superior, el borde y el ícono; la cifra se queda en
 * verde oscuro para que siga siendo lo más legible de la tarjeta.
 */

interface Props {
    etiqueta: string;
    valor: string | number;
    subtexto: string;
    /** Clase de color del subtexto. Sin valor usa el gris neutro. */
    tonoSubtexto?: string;
    icono: React.ReactNode;
    tono?: Tono;
    /** Añade anillo y punto pulsante: el dato pasó de ser información a ser tarea. */
    destacado?: boolean;
    /**
     * La cifra no está confirmada por el servidor: se atenúa y se avisa.
     *
     * Existe porque un número financiero desactualizado sin marcar es peor que no
     * mostrarlo: el cajero lo lee como bueno y cuadra contra él.
     */
    desactualizado?: boolean;
    /** Qué se dice en el aviso, p. ej. "sin confirmar · hace 4 min". */
    avisoDesactualizado?: string;
    /** Momento del último dato bueno; se ve al pasar el ratón. */
    tituloAviso?: string;
}

const BORDES: Record<Tono, string> = {
    crear: 'border-emerald-200',
    editar: 'border-amber-200',
    stock: 'border-sky-200',
    historial: 'border-violet-200',
    eliminar: 'border-rose-200',
    neutro: 'border-emerald-100',
};

// La franja va como borde superior grueso y no como un div absoluto: así
// sigue el redondeo de la tarjeta en vez de sobresalir por las esquinas.
const FRANJAS: Record<Tono, string> = {
    crear: 'border-t-emerald-500',
    editar: 'border-t-amber-500',
    stock: 'border-t-sky-500',
    historial: 'border-t-violet-500',
    eliminar: 'border-t-rose-500',
    neutro: 'border-t-gray-300',
};

const TarjetaIndicador = ({
    etiqueta, valor, subtexto, tonoSubtexto, icono, tono = 'crear', destacado,
    desactualizado = false, avisoDesactualizado, tituloAviso,
}: Props) => (
    <div className={cx(
        'relative group overflow-hidden rounded-[2rem] bg-white border border-t-4 shadow-sm',
        'hover:shadow-md transition-all duration-300 p-5',
        BORDES[tono],
        FRANJAS[tono],
        destacado && 'ring-2 ring-amber-400',
    )}>
        <div className="flex items-center justify-between mb-4 relative z-10">
            <div className={cx(
                'w-12 h-12 rounded-2xl flex items-center justify-center',
                'transition-transform duration-300 group-hover:scale-110',
                TONOS[tono].insignia,
            )}>
                {icono}
            </div>
            {destacado && (
                <div className="animate-pulse bg-amber-500 w-2 h-2 rounded-full shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
            )}
        </div>

        <div className="space-y-1 relative z-10">
            <p className={cx('text-[10px] font-black uppercase tracking-[0.2em] whitespace-nowrap', TONOS[tono].texto)}>{etiqueta}</p>
            <p
                className={cx(
                    'text-3xl font-black tracking-tighter leading-none',
                    desactualizado ? 'text-gray-400' : 'text-emerald-950',
                )}
                title={tituloAviso}
            >
                {valor}
            </p>
            {desactualizado ? (
                <div className="mt-2">
                    <Insignia tono="editar" tamano="sm" icono={<CloudOff size={11} />}>
                        {avisoDesactualizado || 'sin confirmar'}
                    </Insignia>
                </div>
            ) : (
                <p className={cx('text-[10px] font-black mt-2 uppercase tracking-tight', tonoSubtexto || 'text-gray-400')}>
                    {subtexto}
                </p>
            )}
        </div>
    </div>
);

export default TarjetaIndicador;
