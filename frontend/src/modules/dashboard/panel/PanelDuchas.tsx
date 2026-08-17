import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, Waves, User, Plus, Trash2 } from 'lucide-react';
import type { DuchaActiva } from './tipos';

/**
 * Control de duchas y jacuzzi: el bloque más "vivo" del panel, con un contador
 * por servicio que corre cada segundo y avisa a los 10, 5 y 1 minutos.
 *
 * No lleva marco propio (fondo, borde ni sombra): lo aporta el contenedor del
 * panel. Cuando lo tenía se veían dos bordes emerald concéntricos con el mismo
 * radio y se leía como un aro verde de 2px.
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
            <div className="px-5 py-4 border-b border-emerald-100 flex items-center justify-between shrink-0 bg-emerald-50/50">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 border border-emerald-200 shadow-sm">
                        <Waves size={20} />
                    </div>
                    <div>
                        <h3 className="text-sm font-black text-emerald-800 uppercase tracking-widest leading-none">Duchas y jacuzzi</h3>
                        <p className="text-[8px] text-emerald-600 font-black uppercase tracking-[0.3em] mt-1.5">Monitoreo 15 min</p>
                    </div>
                </div>
                <div className="px-3 py-1 bg-emerald-100 rounded-lg border border-emerald-200 shrink-0">
                    <span className="text-[10px] font-black text-emerald-800 tracking-widest uppercase">{duchas.length} en cola</span>
                </div>
            </div>

            <div className="flex-1 min-h-0 p-4 overflow-y-auto custom-scrollbar">
                {duchas.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                        <div className="w-14 h-14 bg-gray-50 rounded-full flex items-center justify-center mb-3 border border-gray-100">
                            <Clock size={28} strokeWidth={1.5} className="text-gray-300" />
                        </div>
                        <p className="text-gray-400 text-[10px] font-black uppercase tracking-[0.3em]">Cero pendientes</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {duchas.map((ducha) => (
                            <FilaDucha
                                key={ducha.id}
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
    ducha: DuchaActiva;
    onFinalizar: () => void;
    onIniciar: () => void;
    onAlertar: (restante: number) => void;
    onEliminar?: () => void;
}

const FilaDucha = ({ ducha, onFinalizar, onIniciar, onAlertar, onEliminar }: PropsFila) => {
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
    const progress = isPending ? 100 : (timeLeft / ducha.duration) * 100;

    return (
        <div className={`p-3 rounded-2xl border transition-colors duration-300 relative overflow-hidden group/item
            ${isPending ? 'bg-gray-50 border-gray-200 hover:bg-gray-100' :
                isFinished ? 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100' :
                    isExpiring ? 'bg-rose-50 border-rose-200 hover:bg-rose-100' :
                        'bg-white border-emerald-100 shadow-sm hover:shadow-md'}`}
        >
            <div className="flex justify-between items-center mb-3 relative z-10">
                <div className="flex items-center gap-3 overflow-hidden">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border
                        ${isFinished ? 'bg-emerald-100 text-emerald-600 border-emerald-200' :
                            isExpiring ? 'bg-rose-100 text-rose-600 border-rose-200' :
                                'bg-gray-100 text-gray-500 border-gray-200'}`}>
                        {isFinished ? <CheckCircle2 size={20} /> : <User size={20} />}
                    </div>
                    <div className="overflow-hidden">
                        <p className="text-sm font-black text-gray-900 tracking-tighter truncate max-w-[140px]">{ducha.clienteNombre}</p>
                        <p className="text-[10px] text-gray-500 font-black uppercase tracking-[0.2em] mt-1">Llave {ducha.llave}</p>
                    </div>
                </div>
                <div className="text-right shrink-0">
                    {isPending ? (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={onIniciar}
                                className="h-9 px-3 bg-emerald-100 hover:bg-emerald-500 hover:text-white text-emerald-700 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-colors active:scale-95 flex items-center gap-2 border border-emerald-200"
                            >
                                <Plus size={14} />
                                Iniciar
                            </button>
                            {onEliminar && (
                                <button
                                    onClick={onEliminar}
                                    className="h-9 px-2.5 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors rounded-xl border border-rose-200 flex items-center justify-center"
                                    title="Borrar (Equivocación)"
                                >
                                    <Trash2 size={16} />
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <div className="flex flex-col items-end">
                                <p className={`text-2xl font-black tracking-tighter leading-none
                                    ${isFinished ? 'text-emerald-700' :
                                        isExpiring ? 'text-rose-600' :
                                            'text-gray-900'}`}>
                                    {formatTime(timeLeft)}
                                </p>
                                <p className={`text-[8px] font-black uppercase tracking-[0.3em] mt-1.5
                                    ${isFinished ? 'text-emerald-600' :
                                        isExpiring ? 'text-rose-500' :
                                            'text-gray-500'}`}>
                                    {isFinished ? 'Finalizado' : isExpiring ? '¡Límite!' : 'En progreso'}
                                </p>
                            </div>
                            <div className="flex flex-col gap-1.5 border-l pl-3 border-gray-200">
                                <button
                                    onClick={onFinalizar}
                                    className={`p-1.5 transition-colors rounded-lg border flex items-center justify-center
                                        ${isFinished ? 'bg-emerald-100 text-emerald-600 border-emerald-200 hover:bg-emerald-500 hover:text-white' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-emerald-100 hover:text-emerald-600 hover:border-emerald-200'}`}
                                    title="Marcar Finalizado"
                                >
                                    <CheckCircle2 size={14} />
                                </button>
                                {onEliminar && (
                                    <button
                                        onClick={onEliminar}
                                        className="p-1.5 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors rounded-lg border border-rose-200 flex items-center justify-center"
                                        title="Borrar (Equivocación)"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Barra de progreso del temporizador */}
            <div className="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden relative z-10">
                <div
                    className={`h-full transition-all duration-1000 rounded-full
                        ${isPending ? 'bg-transparent' :
                            isFinished ? 'bg-emerald-500' :
                                isExpiring ? 'bg-rose-500' :
                                    'bg-emerald-400'}`}
                    style={{ width: `${progress}%` }}
                ></div>
            </div>
        </div>
    );
};

export default PanelDuchas;
