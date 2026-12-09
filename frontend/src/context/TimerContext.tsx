import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/axios.config';
import { NotificacionReservaModal } from '../components/timers/NotificacionReservaModal';

export interface TimerActivo {
    id: number;
    ingreso_id: number;
    consumo_id: number;
    producto_nombre: string;
    cliente_nombre: string;
    hora_inicio: string | null;
    hora_fin_estimada: string | null;
    segundos_restantes: number;
    minutos_restantes: number;
    vencido: boolean;
    alerta_amarilla: boolean;
    alerta_roja: boolean;
    estado: string;
    servidor_epoch_ms: number;
    creado_epoch_ms: number | null;
    fin_epoch_ms: number | null;
    desfase_ms: number;
}

export const TIMER_QUERY_KEY = ['timers', 'operativos'] as const;
export function segundosRestantes(timer: TimerActivo, ahora = Date.now()): number {
    if (timer.estado === 'PENDIENTE' || timer.fin_epoch_ms == null) return timer.segundos_restantes;
    return Math.max(0, Math.ceil((timer.fin_epoch_ms - (ahora + timer.desfase_ms)) / 1000));
}

interface TimerContextType {
    timers: TimerActivo[];
    timersPorIngreso: Map<number, TimerActivo[]>;
    loading: boolean;
    refreshTimers: () => Promise<void>;
}
const TimerContext = createContext<TimerContextType | undefined>(undefined);

type Aviso = { key: string; tipo: '10min' | '5min' | '1min'; producto: string; cliente: string; horaFin: string; minutos: number };

function AvisosTimers({ timers }: { timers: TimerActivo[] }) {
    const [ahora, setAhora] = useState(Date.now());
    const [cola, setCola] = useState<Aviso[]>([]);
    const notificados = useRef(new Set<string>());

    useEffect(() => {
        const id = window.setInterval(() => setAhora(Date.now()), 1000);
        const alVolver = () => setAhora(Date.now());
        document.addEventListener('visibilitychange', alVolver);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
    }, []);

    useEffect(() => {
        const nuevos: Aviso[] = [];
        for (const timer of timers) {
            if (timer.estado === 'PENDIENTE') continue;
            const minutos = Math.ceil(segundosRestantes(timer, ahora) / 60);
            const tipo = minutos <= 1 && minutos > 0 ? '1min' : minutos <= 5 && minutos > 1 ? '5min' : minutos <= 10 && minutos > 5 ? '10min' : null;
            if (!tipo) continue;
            const base = `${timer.id}:${timer.fin_epoch_ms}`;
            const key = `${base}:${tipo}`;
            if (notificados.current.has(key)) continue;
            notificados.current.add(key);
            if (tipo === '1min') notificados.current.add(`${base}:5min`);
            if (tipo !== '10min') notificados.current.add(`${base}:10min`);
            nuevos.push({ key, tipo, producto: timer.producto_nombre, cliente: timer.cliente_nombre || 'Cliente', horaFin: timer.hora_fin_estimada?.substring(11, 16) ?? '', minutos });
        }
        if (nuevos.length) setCola(actual => [...actual, ...nuevos]);
    }, [timers, ahora]);

    const aviso = cola[0];
    return <NotificacionReservaModal isOpen={!!aviso} onClose={() => setCola(actual => actual.slice(1))}
        tipoAlerta={aviso?.tipo ?? '10min'} productoNombre={aviso?.producto ?? ''} clienteNombre={aviso?.cliente ?? ''}
        horaFinEstimada={aviso?.horaFin ?? ''} minutosRestantes={aviso?.minutos ?? 0} />;
}

export function TimerProvider({ children }: { children: ReactNode }) {
    const queryClient = useQueryClient();
    const { data, isLoading } = useQuery({
        queryKey: TIMER_QUERY_KEY,
        queryFn: async ({ signal }) => {
            const inicio = Date.now();
            const res = await api.get('/timers/operativos', { signal });
            const recibido = Date.now();
            return (res.data.data as TimerActivo[]).map(timer => ({ ...timer, desfase_ms: timer.servidor_epoch_ms - (inicio + recibido) / 2 }));
        },
        refetchInterval: 5000,
        refetchIntervalInBackground: true,
        refetchOnWindowFocus: true,
        retry: 1,
    });
    const timers = useMemo(() => [...(data ?? [])].sort((a, b) => a.segundos_restantes - b.segundos_restantes), [data]);
    const timersPorIngreso = useMemo(() => {
        const grupos = new Map<number, TimerActivo[]>();
        for (const timer of timers) {
            const id = Number(timer.ingreso_id);
            grupos.set(id, [...(grupos.get(id) ?? []), timer]);
        }
        return grupos;
    }, [timers]);
    const value = useMemo(() => ({ timers, timersPorIngreso, loading: isLoading,
        refreshTimers: async () => { await queryClient.invalidateQueries({ queryKey: TIMER_QUERY_KEY }); },
    }), [timers, timersPorIngreso, isLoading, queryClient]);
    return <TimerContext.Provider value={value}>{children}<AvisosTimers timers={timers} /></TimerContext.Provider>;
}

export function useTimers() {
    const context = useContext(TimerContext);
    if (!context) throw new Error('useTimers must be used within a TimerProvider');
    return context;
}
