import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, Waves, User, Plus, Trash2 } from 'lucide-react';

interface Ducha {
    id: number;
    visitaId: number;
    clienteNombre: string;
    llave: number | string;
    startTime: number;
    duration: number; // en segundos
}

interface DuchasActivasPanelProps {
    duchas: Ducha[];
    onFinalizar: (id: number) => void;
    onIniciar: (id: number) => void;
    onAlert: (ducha: any, timeLeft: number) => void;
    onEliminar?: (id: number) => void;
}

const DuchasActivasPanel = ({ duchas, onFinalizar, onIniciar, onAlert, onEliminar }: DuchasActivasPanelProps) => {
    return (
        <div className="relative bg-white rounded-[2.5rem] overflow-hidden flex flex-col shadow-sm border border-emerald-200 h-full">
            <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between relative z-10 bg-emerald-50/50">
                <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 border border-emerald-200 shadow-sm">
                        <Waves size={20} />
                    </div>
                    <div>
                        <h3 className="text-sm font-black text-emerald-800 uppercase tracking-widest italic leading-none">Control de Duchas</h3>
                        <p className="text-[8px] text-emerald-600 font-black uppercase tracking-[0.3em] mt-1.5">Monitoreo 15 min</p>
                    </div>
                </div>
                <div className="px-4 py-1.5 bg-emerald-100 rounded-full border border-emerald-200">
                    <span className="text-[10px] font-black text-emerald-800 tracking-widest uppercase">{duchas.length} EN COLA</span>
                </div>
            </div>

            <div className="flex-1 p-6 overflow-y-auto custom-scrollbar relative z-10">
                {duchas.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
                            <Clock size={32} className="text-gray-300" />
                        </div>
                        <p className="text-gray-400 text-[10px] font-black uppercase tracking-[0.3em]">Cero pendientes</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {duchas.map((ducha) => (
                            <ShowerTimerItem
                                key={ducha.id}
                                ducha={ducha}
                                onRemove={() => onFinalizar(ducha.id)}
                                onStart={() => onIniciar(ducha.id)}
                                onAlert={(tl) => onAlert(ducha, tl)}
                                onDelete={onEliminar ? () => onEliminar(ducha.id) : undefined}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

const ShowerTimerItem = ({ ducha, onRemove, onStart, onAlert, onDelete }: { ducha: Ducha, onRemove: () => void, onStart: () => void, onAlert: (tl: number) => void, onDelete?: () => void }) => {
    const [timeLeft, setTimeLeft] = useState(ducha.duration);
    const notifiedThresholds = React.useRef<Set<number>>(new Set());

    useEffect(() => {
        if (!ducha.startTime) return;

        const calculateTimeLeft = () => {
            const now = Date.now();
            const elapsed = Math.floor((now - ducha.startTime) / 1000);
            const remaining = Math.max(0, ducha.duration - elapsed);
            setTimeLeft(remaining);

            const thresholds = [600, 300, 60];
            thresholds.forEach(t => {
                if (remaining <= t && remaining > t - 10 && !notifiedThresholds.current.has(t)) {
                    notifiedThresholds.current.add(t);
                    onAlert(t);
                }
            });
        };

        calculateTimeLeft();
        const interval = setInterval(calculateTimeLeft, 1000);
        return () => clearInterval(interval);
    }, [ducha, onAlert]);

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
        <div className={`p-4 rounded-2xl border transition-all duration-300 relative overflow-hidden group/item
            ${isPending ? 'bg-gray-50 border-gray-200 hover:bg-gray-100' :
                isFinished ? 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100' :
                    isExpiring ? 'bg-rose-50 border-rose-200 hover:bg-rose-100' :
                        'bg-white border-emerald-100 shadow-sm hover:shadow-md'}`}
        >
            <div className="flex justify-between items-center mb-4 relative z-10">
                <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all border 
                        ${isFinished ? 'bg-emerald-100 text-emerald-600 border-emerald-200' :
                            isExpiring ? 'bg-rose-100 text-rose-600 border-rose-200' :
                                'bg-gray-100 text-gray-500 border-gray-200'}`}>
                        {isFinished ? <CheckCircle2 size={24} /> : <User size={24} />}
                    </div>
                    <div>
                        <p className="text-sm font-black text-gray-900 tracking-tighter truncate max-w-[140px] italic">{ducha.clienteNombre}</p>
                        <p className="text-[10px] text-gray-500 font-black uppercase tracking-[0.2em] mt-1">Llave {ducha.llave}</p>
                    </div>
                </div>
                <div className="text-right">
                    {isPending ? (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={onStart}
                                className="h-10 px-4 bg-emerald-100 hover:bg-emerald-500 hover:text-white text-emerald-700 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all active:scale-95 flex items-center gap-2 border border-emerald-200"
                            >
                                <Plus size={14} />
                                INICIAR
                            </button>
                            {onDelete && (
                                <button
                                    onClick={onDelete}
                                    className="h-10 px-3 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white transition-all rounded-xl border border-rose-200 flex items-center justify-center"
                                    title="Borrar (EquivocaciÃ³n)"
                                >
                                    <Trash2 size={16} />
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <div className="flex flex-col items-end">
                                <p className={`text-2xl font-black tracking-tighter leading-none italic
                                    ${isFinished ? 'text-emerald-700' :
                                        isExpiring ? 'text-rose-600' :
                                            'text-gray-900'}`}>
                                    {formatTime(timeLeft)}
                                </p>
                                <p className={`text-[8px] font-black uppercase tracking-[0.3em] mt-1.5
                                    ${isFinished ? 'text-emerald-600' :
                                        isExpiring ? 'text-rose-500' :
                                            'text-gray-500'}`}>
                                    {isFinished ? 'FINALIZADO' : isExpiring ? 'Â¡LÃ MITE!' : 'EN PROGRESO'}
                                </p>
                            </div>
                            <div className="flex flex-col gap-1.5 border-l pl-3 border-gray-200">
                                <button
                                    onClick={onRemove}
                                    className={`p-1.5 transition-all rounded-lg border flex items-center justify-center 
                                        ${isFinished ? 'bg-emerald-100 text-emerald-600 border-emerald-200 hover:bg-emerald-500 hover:text-white' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-emerald-100 hover:text-emerald-600 hover:border-emerald-200'}`}
                                    title="Marcar Finalizado"
                                >
                                    <CheckCircle2 size={14} />
                                </button>
                                {onDelete && (
                                    <button
                                        onClick={onDelete}
                                        className="p-1.5 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white transition-all rounded-lg border border-rose-200 flex items-center justify-center"
                                        title="Borrar (EquivocaciÃ³n)"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Progress Bar */}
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

export default DuchasActivasPanel;

