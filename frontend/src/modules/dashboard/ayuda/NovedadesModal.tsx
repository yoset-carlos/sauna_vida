import { useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { Sparkles, ChevronLeft, ChevronRight, X, ImageOff } from 'lucide-react';
import { NOVEDADES } from '../../../data/novedades';
import type { CambioNovedad } from '../../../data/novedades';

interface Props {
    esAdmin: boolean;
    onCerrar: () => void;
}

/**
 * Aviso de "que hay de nuevo".
 *
 * Se abre solo una vez por version (DashboardPage decide cuando) y despues queda
 * disponible desde el boton de ayuda. Recorre los cambios de a uno: una lista larga de
 * novedades se cierra sin leer, tres pantallas con una imagen cada una se miran.
 */
const NovedadesModal = ({ esAdmin, onCerrar }: Props) => {
    const [paso, setPaso] = useState(0);

    const novedad = NOVEDADES[0];
    // Un recepcionista no necesita enterarse de los reportes de ganancia que no puede abrir.
    const cambios: CambioNovedad[] = useMemo(
        () => (novedad?.cambios || []).filter((c) => esAdmin || !c.soloAdmin),
        [novedad, esAdmin]
    );

    if (!novedad || cambios.length === 0) return null;

    const actual = cambios[Math.min(paso, cambios.length - 1)];
    const esUltimo = paso >= cambios.length - 1;

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-2xl bg-white border border-emerald-100 rounded-[2rem] animate-in zoom-in-95 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
                <div className="px-8 pt-8 pb-5 flex items-start justify-between gap-4">
                    <div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-black uppercase tracking-widest">
                            <Sparkles size={11} /> Versión {novedad.version}
                        </span>
                        <h2 className="text-2xl font-black text-emerald-950 tracking-tight mt-3 leading-tight">
                            {novedad.titulo}
                        </h2>
                    </div>
                    <button
                        onClick={onCerrar}
                        className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-gray-400 hover:text-emerald-900 transition-all shrink-0"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar px-8 pb-6">
                    <div key={paso} className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-4">
                        <Captura src={actual.imagen} alt={actual.titulo} />

                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-500">
                                {paso + 1} de {cambios.length}
                            </p>
                            <h3 className="text-lg font-black text-emerald-950 tracking-tight mt-1">{actual.titulo}</h3>
                            <p className="text-sm font-bold text-gray-500 leading-relaxed mt-2">{actual.descripcion}</p>
                        </div>
                    </div>
                </div>

                <div className="px-8 py-5 border-t border-emerald-100 bg-emerald-50/30 flex items-center justify-between gap-4">
                    <button
                        onClick={() => setPaso((p) => Math.max(0, p - 1))}
                        disabled={paso === 0}
                        className="h-11 px-4 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-emerald-900 disabled:opacity-0 disabled:pointer-events-none transition-all flex items-center gap-1"
                    >
                        <ChevronLeft size={16} /> Anterior
                    </button>

                    <div className="flex items-center gap-2">
                        {cambios.map((_, i) => (
                            <button
                                key={i}
                                onClick={() => setPaso(i)}
                                aria-label={`Ir al cambio ${i + 1}`}
                                className={`rounded-full transition-all ${
                                    i === paso ? 'w-6 h-2 bg-emerald-600' : 'w-2 h-2 bg-emerald-200 hover:bg-emerald-300'
                                }`}
                            />
                        ))}
                    </div>

                    <button
                        onClick={() => (esUltimo ? onCerrar() : setPaso((p) => p + 1))}
                        className="h-12 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-widest rounded-2xl transition-all active:scale-95 flex items-center gap-1.5"
                    >
                        {esUltimo ? 'Entendido' : <>Siguiente <ChevronRight size={16} /></>}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

/**
 * Las capturas se agregan despues de publicar, asi que puede faltar el archivo. En ese
 * caso se muestra un marco vacio en lugar del icono de imagen rota del navegador.
 */
export const Captura = ({ src, alt }: { src?: string; alt: string }) => {
    const [falla, setFalla] = useState(false);

    if (!src || falla) {
        return (
            <div className="w-full aspect-[16/9] rounded-2xl bg-emerald-50/50 border border-dashed border-emerald-200 flex flex-col items-center justify-center gap-2">
                <ImageOff className="text-emerald-300" size={28} />
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Sin captura</p>
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            onError={() => setFalla(true)}
            className="w-full rounded-2xl border border-emerald-100 shadow-sm"
        />
    );
};

export default NovedadesModal;
