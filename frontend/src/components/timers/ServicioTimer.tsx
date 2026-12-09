// frontend/src/components/timers/ServicioTimer.tsx
import { useState, useEffect, useRef } from 'react';
import { Timer, AlertTriangle, AlertCircle, Play } from 'lucide-react';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { segundosRestantes, useTimers } from '../../context/TimerContext';

interface Props {
    consumoId: number;
    showLabel?: boolean;
    onExpire?: () => void;
    onClick?: () => void;
    className?: string;
}

export function ServicioTimer({ consumoId, showLabel = true, onExpire, onClick, className = '' }: Props) {
    const { timers, refreshTimers } = useTimers();
    const status = timers.find(timer => timer.consumo_id === consumoId);
    const [ahora, setAhora] = useState(Date.now());
    const expiredRef = useRef(false);
    const [isStarting, setIsStarting] = useState(false);
    const timeLeft = status ? segundosRestantes(status, ahora) : 0;

    const handleStart = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isStarting || !status || status.estado !== 'PENDIENTE') return;

        setIsStarting(true);
        try {
            await api.post('/consumos/iniciar-servicio', { consumo_id: consumoId });
            toast.success('Servicio iniciado');
            await refreshTimers();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Error al iniciar servicio');
        } finally {
            setIsStarting(false);
        }
    };

    useEffect(() => {
        const tick = () => setAhora(Date.now());
        tick();
        const interval = window.setInterval(tick, 1000);
        document.addEventListener('visibilitychange', tick);
        return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
    }, []);
    useEffect(() => {
        const expired = !!status && status.estado !== 'PENDIENTE' && timeLeft <= 0;
        if (expired && !expiredRef.current) onExpire?.();
        expiredRef.current = expired;
    }, [status, timeLeft, onExpire]);

    if (!status) return null;

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const isPending = status.estado === 'PENDIENTE';
    const isUrgent = !isPending && timeLeft <= 300; // 5 min
    const isWarning = !isPending && timeLeft <= 600 && timeLeft > 300; // 10 min
    const isExpired = !isPending && timeLeft <= 0;

    let containerClass = "flex items-center gap-2 px-2 py-1 rounded-control transition-all duration-500 cursor-pointer ";
    if (isPending) containerClass += "bg-sauna-control text-sauna-ink-secondary border border-sauna-border hover:bg-sauna-green-soft hover:text-sauna-green hover:border-sauna-green/20 group";
    else if (isExpired) containerClass += "bg-sauna-danger-soft text-sauna-danger animate-pulse border border-sauna-danger/20";
    else if (isUrgent) containerClass += "bg-sauna-warning-soft text-sauna-warning border border-sauna-warning/20";
    else if (isWarning) containerClass += "bg-sauna-warning-soft text-sauna-warning border border-sauna-warning/20";
    else containerClass += "bg-sauna-green-soft text-sauna-green";

    return (
        <div
            className={`${containerClass} ${className}`}
            onClick={isPending ? handleStart : onClick}
            title={isPending ? "Click para iniciar servicio" : "Click para extender tiempo"}
        >
            {isPending ? (
                isStarting ? <Spinner size="sm" /> : <Play className="w-3.5 h-3.5 fill-current" />
            ) : isExpired ? (
                <AlertCircle className="w-3.5 h-3.5" />
            ) : isUrgent ? (
                <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
                <Timer className="w-3.5 h-3.5" />
            )}

            <div className="flex flex-col">
                {showLabel && (
                    <span className="text-xs font-bold uppercase tracking-wider opacity-70">
                        {status.producto_nombre}
                    </span>
                )}
                <span className="text-sm font-black font-mono tracking-tighter">
                    {isPending ? "INICIAR" : formatTime(timeLeft)}
                </span>
            </div>
        </div>
    );
}

// Simple internal spinner component if not imported
function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
    const sizeMap = {
        sm: 'w-3 h-3',
        md: 'w-5 h-5',
        lg: 'w-8 h-8'
    };
    return (
        <div className={`${sizeMap[size]} border-2 border-sauna-border-strong border-t-stone-600 rounded-full animate-spin`} />
    );
}
