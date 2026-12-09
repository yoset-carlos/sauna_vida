export interface DatosReloj {
    estado: string;
    fin_epoch_ms: number | null;
    segundos_restantes: number;
    desfase_ms: number;
}

export function segundosRestantes(timer: DatosReloj, ahora = Date.now()): number {
    if (timer.estado === 'PENDIENTE' || timer.fin_epoch_ms == null) return timer.segundos_restantes;
    return Math.max(0, Math.ceil((timer.fin_epoch_ms - (ahora + timer.desfase_ms)) / 1000));
}

export function tipoAviso(segundos: number): '10min' | '5min' | '1min' | null {
    const minutos = Math.ceil(segundos / 60);
    return minutos <= 1 && minutos > 0 ? '1min' : minutos <= 5 && minutos > 1 ? '5min' : minutos <= 10 && minutos > 5 ? '10min' : null;
}

export interface TimerAviso extends DatosReloj {
    id: number;
    producto_nombre: string;
    cliente_nombre: string;
    hora_fin_estimada: string | null;
}
export type Aviso = { key: string; tipo: '10min' | '5min' | '1min'; producto: string; cliente: string; horaFin: string; minutos: number };

export function generarAvisos(timers: TimerAviso[], ahora: number, notificados: Set<string>): Aviso[] {
    const avisos: Aviso[] = [];
    for (const timer of timers) {
        if (timer.estado === 'PENDIENTE') continue;
        const segundos = segundosRestantes(timer, ahora);
        const tipo = tipoAviso(segundos);
        if (!tipo) continue;
        const base = `${timer.id}:${timer.fin_epoch_ms}`;
        const key = `${base}:${tipo}`;
        if (notificados.has(key)) continue;
        notificados.add(key);
        if (tipo === '1min') notificados.add(`${base}:5min`);
        if (tipo !== '10min') notificados.add(`${base}:10min`);
        avisos.push({ key, tipo, producto: timer.producto_nombre, cliente: timer.cliente_nombre || 'Cliente', horaFin: timer.hora_fin_estimada?.substring(11, 16) ?? '', minutos: Math.ceil(segundos / 60) });
    }
    return avisos;
}
