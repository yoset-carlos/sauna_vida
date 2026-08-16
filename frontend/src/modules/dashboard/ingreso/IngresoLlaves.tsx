import { Loader2, AlertCircle, Key } from 'lucide-react';

export interface Llave {
    id: number;
    numero: number;
}

interface IngresoLlavesProps {
    llaves: Llave[];
    seleccionadas: string[];
    cargando: boolean;
    error: string | null;
    onAlternar: (id: string) => void;
    onReintentar: () => void;
}

/**
 * Tablero de llaves de casillero. Es el elemento protagonista del modal: asignar
 * llave es lo que se hace en todos los ingresos, asi que las fichas son grandes,
 * cuadradas y con el numero legible de un vistazo desde el mostrador.
 */
const IngresoLlaves = ({ llaves, seleccionadas, cargando, error, onAlternar, onReintentar }: IngresoLlavesProps) => (
    <div className="h-full flex flex-col min-h-0">
        <div className="flex items-baseline justify-between mb-3 shrink-0">
            <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-[0.2em] flex items-center gap-2">
                <Key size={13} className="text-emerald-500" />
                Elige la llave
            </h3>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500">
                {seleccionadas.length > 0
                    ? `${seleccionadas.length} asignada${seleccionadas.length > 1 ? 's' : ''}`
                    : `${llaves.length} libres`}
            </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {cargando ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-emerald-300 gap-3">
                    <Loader2 size={28} className="animate-spin" />
                    <p className="text-[10px] font-black uppercase tracking-[0.2em]">Leyendo el tablero</p>
                </div>
            ) : error ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center gap-2 px-6">
                    <AlertCircle size={26} className="text-rose-500" />
                    <p className="text-[11px] font-black uppercase tracking-widest text-rose-600">No se pudo leer el tablero</p>
                    <p className="text-[10px] text-rose-400 font-bold">{error}</p>
                    <button
                        type="button"
                        onClick={onReintentar}
                        className="mt-2 px-5 h-10 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors"
                    >
                        Reintentar
                    </button>
                </div>
            ) : llaves.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center gap-2">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 border-2 border-dashed border-emerald-200 flex items-center justify-center text-emerald-300">
                        <Key size={22} />
                    </div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-emerald-700">Tablero vacío</p>
                    <p className="text-[10px] font-bold text-emerald-400">Todas las llaves están en uso</p>
                </div>
            ) : (
                <div className="grid grid-cols-5 sm:grid-cols-7 xl:grid-cols-8 gap-2">
                    {llaves.map((llave) => {
                        const activa = seleccionadas.includes(llave.id.toString());
                        return (
                            <button
                                key={llave.id}
                                type="button"
                                aria-pressed={activa}
                                onClick={() => onAlternar(llave.id.toString())}
                                className={`h-[58px] xl:h-[68px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-200 ${
                                    activa
                                        ? 'bg-emerald-600 border-emerald-700 text-white shadow-lg shadow-emerald-600/30 -translate-y-0.5'
                                        : 'bg-white border-emerald-100 text-emerald-800 hover:border-emerald-400 hover:-translate-y-0.5 hover:shadow-md'
                                }`}
                            >
                                <span className="text-xl font-black tabular-nums leading-none tracking-tight">{llave.numero}</span>
                                <span className={`w-4 h-0.5 rounded-full transition-colors ${activa ? 'bg-white/70' : 'bg-emerald-100'}`} />
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    </div>
);

export default IngresoLlaves;
