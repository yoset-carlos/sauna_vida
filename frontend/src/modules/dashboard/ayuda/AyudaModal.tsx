import { useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { Search, X, LifeBuoy, Sparkles, Info } from 'lucide-react';
import useDebounce from '../../../hooks/useDebounce';
import { SECCIONES_AYUDA, filtrarGuias } from '../../../data/ayuda';
import { APP_VERSION } from '../../../version';
import { Captura } from './NovedadesModal';

interface Props {
    esAdmin: boolean;
    onCerrar: () => void;
    onVerNovedades: () => void;
}

/**
 * Centro de ayuda.
 *
 * Vive dentro del sistema y no como manual aparte porque el manual aparte se imprime una
 * vez, se desactualiza y nadie lo tiene a mano cuando hace falta. Aqui el personal nuevo
 * puede resolver una duda sin llamar a nadie, con el sistema abierto delante.
 */
const AyudaModal = ({ esAdmin, onCerrar, onVerNovedades }: Props) => {
    const [busqueda, setBusqueda] = useState('');
    const busquedaDiferida = useDebounce(busqueda, 250);
    const [seccionActiva, setSeccionActiva] = useState(SECCIONES_AYUDA[0].id);

    const secciones = useMemo(
        () => filtrarGuias(SECCIONES_AYUDA, busquedaDiferida, esAdmin),
        [busquedaDiferida, esAdmin]
    );

    const buscando = busquedaDiferida.trim().length > 0;
    // Buscando se muestran todos los resultados juntos: filtrar por seccion ademas de por
    // texto obligaria a adivinar en cual esta lo que se busca.
    const visibles = buscando ? secciones : secciones.filter((s) => s.id === seccionActiva);

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-5xl h-[92vh] bg-white border border-emerald-100 rounded-[2rem] animate-in zoom-in-95 shadow-2xl flex flex-col overflow-hidden">
                <div className="px-8 pt-7 pb-5 border-b border-emerald-100 flex flex-wrap items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                        <LifeBuoy size={22} />
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-2xl font-black text-emerald-950 tracking-tight leading-none">
                            Cómo usar el <span className="text-emerald-500 italic">sistema.</span>
                        </h2>
                        <p className="text-[10px] font-bold text-gray-400 mt-1">Versión {APP_VERSION}</p>
                    </div>

                    <div className="relative group flex-1 min-w-[14rem] sm:max-w-sm ml-auto">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-400 group-focus-within:text-emerald-600 transition-all" size={18} />
                        <input
                            type="text" autoFocus
                            placeholder="Buscar: compra, cierre, yape…"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            className="w-full h-12 bg-white border border-emerald-200 rounded-2xl pl-12 pr-4 text-emerald-900 text-sm font-bold focus:outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 transition-all placeholder:text-gray-400"
                        />
                    </div>

                    <button
                        onClick={onCerrar}
                        className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-gray-400 hover:text-emerald-900 transition-all shrink-0"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 flex min-h-0">
                    {!buscando && (
                        <nav className="w-56 shrink-0 border-r border-emerald-100 bg-emerald-50/30 p-4 space-y-1.5 overflow-y-auto custom-scrollbar hidden md:block">
                            {secciones.map((s) => (
                                <button
                                    key={s.id}
                                    onClick={() => setSeccionActiva(s.id)}
                                    className={`w-full text-left px-4 py-3 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all ${
                                        seccionActiva === s.id
                                            ? 'bg-emerald-600 text-white shadow-md'
                                            : 'text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                >
                                    {s.titulo}
                                </button>
                            ))}

                            <button
                                onClick={onVerNovedades}
                                className="w-full text-left px-4 py-3 rounded-2xl text-[11px] font-black uppercase tracking-widest text-amber-700 hover:bg-amber-50 transition-all flex items-center gap-2 mt-4 border-t border-emerald-100 pt-5"
                            >
                                <Sparkles size={14} /> Novedades
                            </button>
                        </nav>
                    )}

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-6 sm:p-8 space-y-8">
                        {/* En móvil no hay barra lateral: las secciones se recorren en fila. */}
                        {!buscando && (
                            <div className="flex md:hidden gap-1.5 overflow-x-auto custom-scrollbar pb-1">
                                {secciones.map((s) => (
                                    <button
                                        key={s.id}
                                        onClick={() => setSeccionActiva(s.id)}
                                        className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all ${
                                            seccionActiva === s.id ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700'
                                        }`}
                                    >
                                        {s.titulo}
                                    </button>
                                ))}
                            </div>
                        )}

                        {visibles.length === 0 ? (
                            <div className="py-20 flex flex-col items-center justify-center text-center">
                                <Search className="text-emerald-200 mb-4" size={36} />
                                <h3 className="text-sm font-black text-emerald-900 uppercase tracking-widest">Sin resultados</h3>
                                <p className="text-gray-500 text-xs font-bold mt-2 max-w-sm">
                                    Prueba con otra palabra, por ejemplo «caja», «llave», «compra» o «internet».
                                </p>
                            </div>
                        ) : visibles.map((s) => (
                            <section key={s.id} className="space-y-5">
                                {buscando && (
                                    <h3 className="text-[10px] font-black uppercase tracking-widest text-emerald-400">{s.titulo}</h3>
                                )}

                                {s.guias.map((g) => (
                                    <article key={g.id} className="rounded-[2rem] border border-emerald-100 bg-white p-6 space-y-4">
                                        <h4 className="text-base font-black text-emerald-950 tracking-tight">{g.titulo}</h4>

                                        <ol className="space-y-2.5">
                                            {g.pasos.map((paso, i) => (
                                                <li key={i} className="flex gap-3">
                                                    <span className="w-6 h-6 shrink-0 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black flex items-center justify-center mt-0.5">
                                                        {i + 1}
                                                    </span>
                                                    <span className="text-sm font-bold text-gray-600 leading-relaxed">{paso}</span>
                                                </li>
                                            ))}
                                        </ol>

                                        {g.nota && (
                                            <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex gap-2.5">
                                                <Info size={15} className="text-amber-600 shrink-0 mt-0.5" />
                                                <span>{g.nota}</span>
                                            </p>
                                        )}

                                        {g.imagen && <Captura src={g.imagen} alt={g.titulo} />}
                                    </article>
                                ))}
                            </section>
                        ))}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default AyudaModal;
