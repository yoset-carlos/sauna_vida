import React from 'react';
import { Clock, Bell, User, Waves } from 'lucide-react';

interface DuchaAlertModalProps {
    ducha: {
        clienteNombre: string;
        llave: string | number;
        timeLeft: number;
    };
    onClose: () => void;
}

const DuchaAlertModal = ({ ducha, onClose }: DuchaAlertModalProps) => {
    const isLastMinute = ducha.timeLeft <= 60;
    const minutesLeft = Math.ceil(ducha.timeLeft / 60);

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-fade-in">
            {/* Ambient Animated Background - Very subtle */}
            <div className={`absolute inset-0 transition-colors duration-1000 bg-emerald-950/40`} onClick={onClose} />

            {/* Content Container - Compact Small Size */}
            <div className={`relative z-[210] max-w-[340px] w-full animate-slide-up`}>
                <div className={`rounded-[2.5rem] border-2 shadow-2xl overflow-hidden transition-colors duration-500
                    ${isLastMinute ? 'bg-rose-600 border-rose-400' : 'bg-sky-600 border-sky-400'}`}>
                    
                    <div className="p-6 flex flex-col items-center text-center">
                        {/* Status Icon - Smaller */}
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 shadow-xl transition-all duration-700
                            ${isLastMinute ? 'bg-white text-rose-600 animate-bounce' : 'bg-white text-sky-600 animate-pulse'}`}>
                            <Bell size={28} strokeWidth={2.5} />
                        </div>

                        {/* Heading - Smaller */}
                        <h2 className="text-white text-xl font-black uppercase tracking-tighter mb-1 drop-shadow-lg">
                            {isLastMinute ? '¡Tiempo Crítico!' : 'Aviso de Tiempo'}
                        </h2>

                        <div className="flex items-center gap-2 bg-black/20 px-4 py-2 rounded-xl border border-white/10 mb-6">
                            <Clock className="text-white/70" size={18} />
                            <p className="text-white text-lg font-black italic">
                                Faltan {minutesLeft} {minutesLeft === 1 ? 'minuto' : 'minutos'}
                            </p>
                        </div>

                        {/* Client Info Card - Very Compact */}
                        <div className="w-full bg-white/10 rounded-2xl p-4 border border-white/10 mb-6 flex items-center justify-around shadow-inner">
                            <div className="flex flex-col items-center flex-1 min-w-0">
                                <div className="w-9 h-9 bg-white/20 rounded-lg flex items-center justify-center text-white mb-1.5">
                                    <User size={18} />
                                </div>
                                <p className="text-white/60 text-[7px] font-black uppercase tracking-[0.2em] mb-0.5">Cliente</p>
                                <p className="text-white text-[13px] font-black tracking-tight truncate w-full">{ducha.clienteNombre}</p>
                            </div>

                            <div className="w-px h-8 bg-white/10 mx-2"></div>

                            <div className="flex flex-col items-center w-20">
                                <div className="w-9 h-9 bg-white/20 rounded-lg flex items-center justify-center text-white mb-1.5">
                                    <Waves size={18} />
                                </div>
                                <p className="text-white/60 text-[7px] font-black uppercase tracking-[0.2em] mb-0.5">Llave</p>
                                <p className="text-white text-[13px] font-black tracking-tight">{ducha.llave}</p>
                            </div>
                        </div>

                        {/* Accept Button - Slimmer */}
                        <button
                            onClick={onClose}
                            className={`w-full h-12 rounded-xl text-sm font-black uppercase tracking-[0.3em] transition-all active:scale-95 shadow-lg border-b-4 bg-white
                                ${isLastMinute ? 'text-rose-600 border-rose-200' : 'text-sky-600 border-sky-200'}`}
                        >
                            Aceptar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DuchaAlertModal;
