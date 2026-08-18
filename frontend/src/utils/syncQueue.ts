import { getCachedData, cacheData } from './localCache';

export interface PendingPayment {
    id: string; // ID temporal autogenerado
    cliente_id: number;
    monto_total: number;
    medio_pago: 'efectivo' | 'yape' | 'mixto';
    monto_efectivo?: number | null;
    monto_yape?: number | null;
    visita_id?: number | null;
    cliente_nombre?: string; // Para visualización amigable en la UI
    fecha: string;
}

const QUEUE_KEY = 'pending_payments';

const oyentes = new Set<() => void>();

const notificar = () => oyentes.forEach(escucha => escucha());

/**
 * Obtiene la lista de pagos pendientes de sincronizar
 */
export function getPendingPayments(): PendingPayment[] {
    try {
        const raw = localStorage.getItem(QUEUE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        console.error('Error al leer la cola de pagos pendientes:', e);
        return [];
    }
}

/**
 * Agrega un pago a la cola offline y ajusta la caja de forma local
 */
export function queueOfflinePayment(payment: Omit<PendingPayment, 'id' | 'fecha'>): void {
    const queue = getPendingPayments();
    const newPayment: PendingPayment = {
        ...payment,
        id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).substring(2),
        fecha: new Date().toISOString()
    };
    
    queue.push(newPayment);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));

    /*
     * El balance cacheado NO se toca.
     *
     * Antes se le sumaba el cobro aquí y no se restaba en ninguna parte, así que la
     * cifra derivaba con cada cobro offline. Ahora el ajuste se deriva de la cola
     * (`efectivoPendiente()`): cuando el pago se sincroniza sale de la cola y el
     * sumando desaparece solo, sin código de reversión que pueda olvidarse.
     */
    if (payment.visita_id) {
        removeVisitaFromLocalCache(payment.visita_id);
    }

    notificar();
}

/**
 * Elimina un pago específico de la cola por su ID temporal
 */
export function removePendingPayment(id: string): void {
    const queue = getPendingPayments();
    const filtered = queue.filter(p => p.id !== id);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(filtered));
    notificar();
}

/**
 * Limpia la cola por completo
 */
export function clearPendingPayments(): void {
    localStorage.removeItem(QUEUE_KEY);
    notificar();
}

/**
 * Sincroniza todos los pagos pendientes con la API
 * Retorna true si todos se sincronizaron con éxito, false en caso contrario
 */
export async function syncPendingPayments(apiClient: any): Promise<boolean> {
    const queue = getPendingPayments();
    if (queue.length === 0) return true;

    console.log(`Iniciando sincronización de ${queue.length} pagos pendientes...`);
    const successfulIds: string[] = [];

    for (const payment of queue) {
        try {
            await apiClient.post('/pagos', {
                cliente_id: payment.cliente_id,
                monto_total: payment.monto_total,
                medio_pago: payment.medio_pago,
                monto_efectivo: payment.monto_efectivo,
                monto_yape: payment.monto_yape,
                visita_id: payment.visita_id,
            });
            successfulIds.push(payment.id);
        } catch (error) {
            console.error(`Fallo al sincronizar el pago offline con ID temporal ${payment.id}:`, error);
            // Detenemos la sincronización si hay error de red o servidor para conservar el orden
            break;
        }
    }

    const remaining = queue.filter(p => !successfulIds.includes(p.id));
    
    if (remaining.length > 0) {
        localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
        notificar();
        return false;
    }

    localStorage.removeItem(QUEUE_KEY);
    notificar();
    return true;
}

/**
 * Efectivo REAL que entra al cajón con un cobro.
 *
 * El backend (`CajaService::calcularBalance`) solo cuenta el efectivo y la parte en
 * efectivo de los mixtos: un yape no toca el cajón. Ignorar esto es lo que infló el
 * balance local hasta S/74 cuando el servidor decía 25.
 */
export function efectivoDe(
    pago: Pick<PendingPayment, 'medio_pago' | 'monto_total' | 'monto_efectivo'>,
): number {
    if (pago.medio_pago === 'efectivo') return Number(pago.monto_total) || 0;
    if (pago.medio_pago === 'mixto') return Number(pago.monto_efectivo) || 0;
    return 0;   // yape / digital
}

/** Suma del efectivo de todos los cobros que aún no llegaron al servidor. */
export function efectivoPendiente(): number {
    return getPendingPayments().reduce((suma, pago) => suma + efectivoDe(pago), 0);
}

/**
 * Avisa cuando la cola cambia. Devuelve la función para darse de baja.
 *
 * El balance mostrado es `servidor + efectivoPendiente()`, así que la UI necesita
 * enterarse de cada alta y de cada sincronización.
 */
export function suscribirColaPagos(escucha: () => void): () => void {
    oyentes.add(escucha);
    return () => { oyentes.delete(escucha); };
}

/**
 * Elimina temporalmente la visita cobrada del caché local de visitas activas
 * para que no aparezca como pendiente de cobro en el dashboard
 */
function removeVisitaFromLocalCache(visitaId: number): void {
    const cachedVisitas = getCachedData<any[]>('visitas_activas');
    if (cachedVisitas) {
        const filtered = cachedVisitas.filter(v => v.id !== visitaId);
        cacheData('visitas_activas', filtered);
    }
}
