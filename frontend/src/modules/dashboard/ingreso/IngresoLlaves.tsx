import { Loader2, AlertCircle, KeyRound, Check } from 'lucide-react';
import { Insignia, cx } from '../../../ui';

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
 * cuadradas, con icono de llave y el color ambar del modulo de llaves para
 * separarlo visualmente del resto del formulario.
 */
const IngresoLlaves = ({ llaves, seleccionadas, cargando, error, onAlternar, onReintentar }: IngresoLlavesProps) => (
    <div className="h-full flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-3 shrink-0 gap-2">
            <h3 className="text-[11px] font-black text-emerald-950 uppercase tracking-[0.2em] flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                    <KeyRound size={14} aria-hidden="true" />
                </span>
                Elige la llave
            </h3>
            <Insignia
                tono={seleccionadas.length > 0 ? 'editar' : 'neutro'}
                punto={seleccionadas.length > 0}
                tamano="sm"
                clase="tabular-nums"
            >
                {seleccionadas.length > 0
                    ? `${seleccionadas.length} asignada${seleccionadas.length > 1 ? 's' : ''}`
                    : `${llaves.length} libres`}
            </Insignia>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5">
            {cargando ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-amber-500 gap-3">
                    <Loader2 size={28} className="animate-spin" />
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Leyendo el tablero</p>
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
                    <div className="w-14 h-14 rounded-2xl bg-amber-50 border-2 border-dashed border-amber-200 flex items-center justify-center text-amber-400">
                        <KeyRound size={22} />
                    </div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-emerald-950">Tablero vacío</p>
                    <p className="text-[10px] font-bold text-gray-500">Todas las llaves están en uso</p>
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
                                className={cx(
                                    'group relative h-[60px] xl:h-[70px] rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-200 active:scale-95',
                                    activa
                                        ? 'bg-amber-500 border-amber-600 text-white shadow-lg shadow-amber-500/25 -translate-y-0.5'
                                        : 'bg-white border-gray-200 text-emerald-950 hover:border-amber-400 hover:bg-amber-50/60 hover:-translate-y-0.5 hover:shadow-md',
                                )}
                            >
                                <div className="flex items-center gap-1">
                                    <KeyRound
                                        size={12}
                                        aria-hidden="true"
                                        className={cx(
                                            'transition-transform duration-200 group-hover:-rotate-12',
                                            activa ? 'text-amber-100' : 'text-amber-500',
                                        )}
                                    />
                                    <span className="text-lg xl:text-xl font-black tabular-nums leading-none tracking-tight">
                                        {llave.numero}
                                    </span>
                                </div>
                                <span
                                    className={cx(
                                        'inline-flex items-center justify-center rounded-full transition-all',
                                        activa
                                            ? 'w-4 h-4 bg-white/25 text-white'
                                            : 'w-4 h-0.5 bg-amber-200 group-hover:bg-amber-400',
                                    )}
                                >
                                    {activa && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    </div>
);

export default IngresoLlaves;
