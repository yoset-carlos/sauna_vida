import React from 'react';
import { TONOS, cx, type Tono } from '../../../ui';

/** Estado vacío armónico para las tarjetas de resumen del panel. */

interface Props {
    texto: string;
    subtexto?: string;
    icono?: React.ReactNode;
    tono?: Tono;
}

const VacioResumen = ({ texto, subtexto, icono, tono = 'neutro' }: Props) => (
    <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-3 animate-fade-in">
        {icono && (
            <div className={cx(
                'w-12 h-12 rounded-2xl flex items-center justify-center border transition-transform duration-300 group-hover:scale-105',
                TONOS[tono].insignia,
            )}>
                {icono}
            </div>
        )}
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-emerald-950/75">{texto}</p>
        {subtexto && (
            <p className="text-[11px] font-medium text-gray-500 leading-snug max-w-[200px]">{subtexto}</p>
        )}
    </div>
);

export default VacioResumen;
