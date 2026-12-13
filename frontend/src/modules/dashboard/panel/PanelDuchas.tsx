import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, Waves, Play, Trash2, KeyRound, AlertCircle } from 'lucide-react';
import { BotonIcono, Insignia, cx } from '../../../ui';
import type { DuchaActiva } from './tipos';

/**
 * Control de duchas y jacuzzi en vivo.
 * Usa el tono `sky` (agua / control activo) para diferenciarse de finanzas (emerald)
 * y pedidos de barra (amber), pasando a `rose` en el último minuto y `emerald` al terminar.
 */

interface Props {
    duchas: DuchaActiva[];
    onFinalizar: (id: number) => void;
    onIniciar: (id: number) => void;
    onAlertar: (ducha: DuchaActiva, restante: number) => void;
    onEliminar?: (id: number) => void;
}

const PanelDuchas = ({ duchas, onFinalizar, onIniciar, onAlertar, onEliminar }: Props) => {
    return (
        <div className="relative flex flex-col h-full min-h-0 overflow-hidden">
            <header className="px-5 py-4 border-b border-sky-100 flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-sky-50/80 via-white to-white">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600 border border-sky-200 shadow-sm transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                        <Waves size={20} />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-xs font-black text-sky-700 uppercase tracking-wider leading-none truncate">
                            Duchas y jacuzzi
                        </h3>
                        <p className="text-[11px] text-gray-500 font-semibold mt-1 truncate">
                            Control de tiempo · 15 min
                        </p>
                    </div>
                </div>
                <Insignia
                    tono={duchas.length > 0 ? 'stock' : 'neutro'}
                    punto={duchas.length > 0}
                    tamano="sm"
                    clase="shrink-0 tabular-nums"
                >
                    {duchas.length > 0 ? `${duchas.length} en cola` : 'Libre'}
                </Insignia>
            </header>

            <div className="flex-1 min-h-0 p-4 overflow-y-auto custom-scrollbar">
                {duchas.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center gap-2 px-4 animate-fade-in">
                        <div className="w-12 h-12 bg-sky-50 rounded-2xl flex items-center justify-center border border-sky-200 text-sky-500 transition-transform duration-300 group-hover:scale-105">
                            <Waves size={22} />
                        </div>
                        <p className="text-emerald-950/75 text-[11px] font-black uppercase tracking-[0.18em]">
                            Sin turnos en cola
                        </p>
                        <p className="text-[11px] font-medium text-gray-500">
                            Las duchas y sesiones de jacuzzi activas aparecerán aquí.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {duchas.map((ducha, i) => (
                            <FilaDucha
                                key={ducha.id}
                                indice={i}
                                ducha={ducha}
                                onFinalizar={() => onFinalizar(ducha.id)}
                                onIniciar={() => onIniciar(ducha.id)}
                                onAlertar={(restante) => onAlertar(ducha, restante)}
                                onEliminar={onEliminar ? () => onEliminar(ducha.id) : undefined}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

interface PropsFila {
    indice: number;
    ducha: DuchaActiva;
    onFinalizar: () => void;
    onIniciar: () => void;
    onAlertar: (restante: number) => void;
    onEliminar?: () => void;
}

const FilaDucha = ({ indice, ducha, onFinalizar, onIniciar, onAlertar, onEliminar }: PropsFila) => {
    const [timeLeft, setTimeLeft] = useState(ducha.duration);
    const notifiedThresholds = React.useRef<Set<number>>(new Set());

    useEffect(() => {
        if (!ducha.startTime) return;
        const inicio = ducha.startTime;

        const calculateTimeLeft = () => {
            const now = Date.now();
            const elapsed = Math.floor((now - inicio) / 1000);
            const remaining = Math.max(0, ducha.duration - elapsed);
            setTimeLeft(remaining);

            const thresholds = [600, 300, 60];
            thresholds.forEach(t => {
                if (remaining <= t && remaining > t - 10 && !notifiedThresholds.current.has(t)) {
                    notifiedThresholds.current.add(t);
                    onAlertar(t);
                }
            });
        };

        calculateTimeLeft();
        const interval = setInterval(calculateTimeLeft, 1000);
        return () => clearInterval(interval);
    }, [ducha, onAlertar]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const isPending = !ducha.startTime;
    const isExpiring = !isPending && timeLeft <= 60 && timeLeft > 0;
    const isFinished = !isPending && timeLeft === 0;
    const progress = isPending ? 0 : isFinished ? 100 : (timeLeft / Math.max(1, ducha.duration)) * 100;

    return (
        <div
            style={{ animationDelay: `${Math.min(indice, 8) * 35}ms`, animationFillMode: 'backwards' }}
            className={cx(
                'p-3.5 rounded-2xl border transition-all duration-300 relative overflow-hidden animate-slide-up',
                isPending
                    ? 'bg-amber-50/40 border-amber-200 hover:bg-amber-50/70'
                    : isFinished
                        ? 'bg-emerald-50/70 border-emerald-300 shadow-sm'
                        : isExpiring
                            ? 'bg-rose-50/80 border-rose-300 shadow-sm'
                            : 'bg-sky-50/30 border-sky-200 hover:border-sky-300 shadow-sm',
            )}
        >
            <div className="flex justify-between items-center gap-3 mb-2.5 relative z-10">
                <div className="flex items-center gap-3 min-w-0">
                    <div
                        className={cx(
                            'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border',
                            isPending
                                ? 'bg-amber-50 text-amber-600 border-amber-200'
                                : isFinished
                                    ? 'bg-emerald-100 text-emerald-600 border-emerald-200'
                                    : isExpiring
                                        ? 'bg-rose-100 text-rose-600 border-rose-200 animate-pulse'
                                        : 'bg-sky-50 text-sky-600 border-sky-200',
                        )}
                    >
                        {isFinished ? (
                            <CheckCircle2 size={19} />
                        ) : isExpiring ? (
                            <AlertCircle size={19} />
                        ) : isPending ? (
                            <Clock size={19} />
                        ) : (
                            <Waves size={19} />
                        )}
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-black text-emerald-950 tracking-tight truncate max-w-[160px]">
                                {ducha.clienteNombre}
                            </p>
                            {ducha.llave && `${ducha.llave}` !== 'S/N' && (
                                <Insignia
                                    tono="editar"
                                    tamano="sm"
                                    icono={<KeyRound size={10} aria-hidden="true" />}
                                    clase="normal-case tracking-normal"
                                >
                                    #{ducha.llave}
                                </Insignia>
                            )}
                        </div>
                        <p className={cx(
                            'text-[10px] font-bold uppercase tracking-wider mt-0.5',
                            isPending
                                ? 'text-amber-700'
                                : isFinished
                                    ? 'text-emerald-700'
                                    : isExpiring
                                        ? 'text-rose-600'
                                        : 'text-sky-700',
                        )}>
                            {isPending ? 'Esperando inicio' : isFinished ? 'Tiempo cumplido' : isExpiring ? '¡Último minuto!' : 'En progreso'}
                        </p>
                    </div>
                </div>

                <div className="shrink-0">
                    {isPending ? (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={onIniciar}
                                className="h-9 px-3.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 flex items-center gap-1.5 shadow-sm"
                            >
                                <Play size={13} fill="currentColor" />
                                Iniciar
                            </button>
                            {onEliminar && (
                                <BotonIcono
                                    tono="eliminar"
                                    titulo="Retirar servicio por error"
                                    icono={<Trash2 size={15} />}
                                    onClick={onEliminar}
                                />
                            )}
                        </div>
                    ) : (
                        <div className="flex items-center gap-2.5">
                            <p
                                className={cx(
                                    'text-2xl font-black tracking-tight leading-none tabular-nums',
                                    isFinished
                                        ? 'text-emerald-700'
                                        : isExpiring
                                            ? 'text-rose-600'
                                            : 'text-emerald-950',
                                )}
                            >
                                {formatTime(timeLeft)}
                            </p>
                            <div className="flex items-center gap-1.5 border-l pl-2.5 border-gray-200">
                                <BotonIcono
                                    tono="crear"
                                    titulo="Marcar ducha finalizada"
                                    icono={<CheckCircle2 size={16} />}
                                    onClick={onFinalizar}
                                />
                                {onEliminar && (
                                    <BotonIcono
                                        tono="eliminar"
                                        titulo="Retirar servicio por error"
                                        icono={<Trash2 size={15} />}
                                        onClick={onEliminar}
                                    />
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Barra de progreso del temporizador */}
            <div className="h-1.5 w-full bg-gray-200/80 rounded-full overflow-hidden relative z-10">
                <div
                    className={cx(
                        'h-full transition-all duration-1000 rounded-full',
                        isPending
                            ? 'bg-transparent'
                            : isFinished
                                ? 'bg-emerald-500'
                                : isExpiring
                                    ? 'bg-rose-500'
                                    : 'bg-sky-500',
                    )}
                    style={{ width: `${progress}%` }}
                />
            </div>
        </div>
    );
};

export default PanelDuchas;
