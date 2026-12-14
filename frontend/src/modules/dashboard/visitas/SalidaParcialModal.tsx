import { useRef, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { LogOut, Plus, Minus, KeyRound, Check, AlertCircle, ArrowRight } from 'lucide-react';
import api from '../../../api/axios';
import { Boton, Modal, cx } from '../../../ui';

export interface LlaveVisita {
    id: number;
    numero: number;
    estado: string;
}

interface Props {
    visitaId: number;
    titular: string;
    adultosPresentes: number;
    ninosPresentes: number;
    adultosSalidos?: number;
    ninosSalidos?: number;
    totalIngresados?: number;
    saldoPendiente?: number;
    llaves: LlaveVisita[];
    llavesDevueltasPrevias?: LlaveVisita[];
    puedeAsignarLlaves?: boolean;
    puedeReportarPerdida?: boolean;
    onCerrar: () => void;
    onExito: () => void;
    onIrACobrar?: () => void;
    onCambioVisita?: () => void;
}

export default function SalidaParcialModal({
    visitaId,
    titular,
    adultosPresentes,
    ninosPresentes,
    llaves,
    puedeAsignarLlaves = true,
    onCerrar,
    onExito,
    onIrACobrar,
}: Props) {
    const presentesTotales = adultosPresentes + ninosPresentes;

    // Caso más frecuente: sale 1 persona
    const [adultos, setAdultos] = useState<number>(() =>
        presentesTotales > 1 && adultosPresentes > 0 ? 1 : 0
    );
    const [ninos, setNinos] = useState<number>(() =>
        presentesTotales > 1 && adultosPresentes === 0 && ninosPresentes > 0 ? 1 : 0
    );
    const [devueltas, setDevueltas] = useState<number[]>([]);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    const operacion = useRef<string>();
    const enviando = useRef(false);

    const totalSalen = adultos + ninos;
    const quedan = presentesTotales - totalSalen;
    const salenTodos = totalSalen > 0 && quedan === 0;
    const valido =
        adultos >= 0 &&
        adultos <= adultosPresentes &&
        ninos >= 0 &&
        ninos <= ninosPresentes &&
        totalSalen > 0 &&
        quedan > 0;

    const hayAmbosTipos = adultosPresentes > 0 && ninosPresentes > 0;
    const llavesEnUso = llaves.filter((l) => l.estado === 'en uso');

    const ajustarAdultos = (delta: number) => {
        setError('');
        operacion.current = undefined;
        setAdultos((prev) => Math.max(0, Math.min(adultosPresentes, prev + delta)));
    };

    const ajustarNinos = (delta: number) => {
        setError('');
        operacion.current = undefined;
        setNinos((prev) => Math.max(0, Math.min(ninosPresentes, prev + delta)));
    };

    const alternarLlave = (llaveId: number) => {
        setError('');
        operacion.current = undefined;
        setDevueltas((prev) =>
            prev.includes(llaveId) ? prev.filter((id) => id !== llaveId) : [...prev, llaveId]
        );
    };

    const extraerMensajeError = (fallo: unknown): string => {
        if (isAxiosError(fallo)) {
            const errores = fallo.response?.data?.errors;
            if (errores && typeof errores === 'object') {
                const primero = Object.values(errores).flat()[0];
                if (typeof primero === 'string' && primero.trim()) return primero;
            }
            if (fallo.response?.data?.message) return fallo.response.data.message;
        }
        return 'No se pudo registrar la salida. Inténtalo de nuevo.';
    };

    const guardar = async (evento: FormEvent<HTMLFormElement>) => {
        evento.preventDefault();
        if (salenTodos && onIrACobrar) {
            onIrACobrar();
            return;
        }
        if (!valido || enviando.current) return;

        enviando.current = true;
        setGuardando(true);
        setError('');
        try {
            operacion.current ??= crypto.randomUUID();
            await api.post(`/visitas/${visitaId}/salidas-parciales`, {
                operacion_id: operacion.current,
                adultos,
                ninos,
                llaves_ids: puedeAsignarLlaves ? devueltas : [],
            });
            onExito();
        } catch (fallo) {
            setError(extraerMensajeError(fallo));
        } finally {
            enviando.current = false;
            setGuardando(false);
        }
    };

    const renderContador = (
        etiqueta: string,
        disponibles: number,
        valor: number,
        onRestar: () => void,
        onSumar: () => void
    ) => (
        <div className="flex flex-col items-center rounded-2xl border border-emerald-100 bg-emerald-50/40 px-4 py-3.5">
            {hayAmbosTipos && (
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-800 mb-2">
                    {etiqueta} <span className="text-gray-400 font-bold">({disponibles})</span>
                </span>
            )}
            <div className="flex items-center gap-4">
                <button
                    type="button"
                    aria-label={`Restar ${etiqueta.toLowerCase()}`}
                    disabled={guardando || valor <= 0}
                    onClick={onRestar}
                    className="w-11 h-11 rounded-xl bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 hover:border-emerald-300 flex items-center justify-center transition-all active:scale-90 disabled:opacity-30 disabled:pointer-events-none shadow-sm"
                >
                    <Minus size={18} strokeWidth={2.5} />
                </button>

                <span className="w-10 text-center text-3xl font-black text-emerald-950 tabular-nums leading-none">
                    {valor}
                </span>

                <button
                    type="button"
                    aria-label={`Sumar ${etiqueta.toLowerCase()}`}
                    disabled={guardando || valor >= disponibles}
                    onClick={onSumar}
                    className="w-11 h-11 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 flex items-center justify-center transition-all active:scale-90 disabled:opacity-30 disabled:pointer-events-none shadow-sm"
                >
                    <Plus size={18} strokeWidth={2.5} />
                </button>
            </div>
        </div>
    );

    return (
        <Modal
            ancho="sm"
            tono="crear"
            onCerrar={onCerrar}
            bloqueado={guardando}
        >
            <form onSubmit={guardar} className="space-y-6 text-center pt-1">
                {/* Encabezado centrado y limpio */}
                <div className="space-y-1.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
                        <LogOut size={22} />
                    </div>
                    <h2 className="text-xl font-black text-emerald-950 tracking-tight pt-1">
                        Salida parcial
                    </h2>
                    <p className="text-xs font-bold text-gray-500 truncate px-2">
                        {titular} · {presentesTotales} en sala
                    </p>
                </div>

                {/* 1. ¿Cuántas personas salen? */}
                <div className="space-y-2.5">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
                        {hayAmbosTipos
                            ? '¿Cuántas personas salen?'
                            : ninosPresentes > 0
                              ? '¿Cuántos niños salen?'
                              : '¿Cuántos adultos salen?'}
                    </label>

                    <div className={cx('grid gap-2.5', hayAmbosTipos ? 'grid-cols-2' : 'grid-cols-1')}>
                        {adultosPresentes > 0 &&
                            renderContador(
                                'Adultos',
                                adultosPresentes,
                                adultos,
                                () => ajustarAdultos(-1),
                                () => ajustarAdultos(1)
                            )}
                        {ninosPresentes > 0 &&
                            renderContador(
                                'Niños',
                                ninosPresentes,
                                ninos,
                                () => ajustarNinos(-1),
                                () => ajustarNinos(1)
                            )}
                    </div>

                    {/* Estado resumido en una sola línea tranquila */}
                    <p
                        aria-live="polite"
                        className={cx(
                            'text-xs font-bold pt-0.5',
                            salenTodos ? 'text-amber-700' : 'text-gray-500'
                        )}
                    >
                        {salenTodos
                            ? 'Salen todos los presentes · corresponde cobrar la cuenta'
                            : totalSalen > 0
                              ? `Quedarán ${quedan} en sala · la cuenta no cambia`
                              : 'Selecciona cuántas personas se retiran'}
                    </p>
                </div>

                {/* 2. ¿Entregó llave? (solo si hay llaves en uso y todavía queda gente en sala) */}
                {puedeAsignarLlaves && llavesEnUso.length > 0 && !salenTodos && (
                    <div className="space-y-2.5 pt-4 border-t border-emerald-100">
                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
                                ¿Entregó llave? <span className="font-bold text-gray-400">(opcional)</span>
                            </label>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {llavesEnUso.map((llave) => {
                                const marcada = devueltas.includes(llave.id);
                                return (
                                    <button
                                        key={llave.id}
                                        type="button"
                                        disabled={guardando}
                                        aria-pressed={marcada}
                                        onClick={() => alternarLlave(llave.id)}
                                        className={cx(
                                            'h-11 min-w-[76px] px-3.5 rounded-xl border font-black text-sm tabular-nums inline-flex items-center justify-center gap-1.5 transition-all active:scale-95',
                                            marcada
                                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                : 'bg-white text-emerald-950 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                                        )}
                                    >
                                        {marcada ? (
                                            <Check size={14} strokeWidth={3} />
                                        ) : (
                                            <KeyRound size={13} className="text-emerald-600" />
                                        )}
                                        <span>{llave.numero}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <p className="text-[11px] font-semibold text-gray-400">
                            {devueltas.length > 0
                                ? `Se liberará ${devueltas.length === 1 ? 'la llave marcada' : 'las llaves marcadas'}`
                                : 'Si no entregó llave, déjalo sin marcar'}
                        </p>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="flex items-center justify-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 animate-fade-in"
                    >
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {/* Acciones principales centradas */}
                <div className="space-y-2 pt-1">
                    {salenTodos && onIrACobrar ? (
                        <Boton
                            type="button"
                            tono="crear"
                            tamano="lg"
                            ancho
                            onClick={onIrACobrar}
                            icono={<ArrowRight size={17} />}
                        >
                            Ir a Cobrar cuenta
                        </Boton>
                    ) : (
                        <Boton
                            type="submit"
                            tono="crear"
                            tamano="lg"
                            ancho
                            disabled={!valido}
                            cargando={guardando}
                        >
                            Confirmar salida
                        </Boton>
                    )}

                    <button
                        type="button"
                        onClick={onCerrar}
                        disabled={guardando}
                        className="w-full py-2 text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-emerald-900 transition-colors"
                    >
                        Cancelar
                    </button>
                </div>
            </form>
        </Modal>
    );
}
