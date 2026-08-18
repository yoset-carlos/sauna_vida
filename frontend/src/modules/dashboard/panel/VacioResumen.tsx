import React from 'react';

/** Estado vacío de una columna de la franja de resumen. */

interface Props {
    texto: string;
    icono?: React.ReactNode;
}

const VacioResumen = ({ texto, icono }: Props) => (
    <div className="h-full flex flex-col items-center justify-center gap-2 text-center">
        {icono && (
            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-gray-50 text-gray-300 border border-gray-100">
                {icono}
            </div>
        )}
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400">{texto}</p>
    </div>
);

export default VacioResumen;
