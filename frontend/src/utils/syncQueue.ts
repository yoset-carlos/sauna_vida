export interface PendingPayment {
    id: string;
    cliente_id: number;
    monto_total: number;
    medio_pago: 'efectivo' | 'yape' | 'mixto';
    monto_efectivo?: number | null;
    monto_yape?: number | null;
    visita_id?: number | null;
    cliente_nombre?: string;
    fecha: string;
}
const oyentes = new Set<() => void>();
export function getPendingPayments(): PendingPayment[] {
    const raw = localStorage.getItem('pending_payments');
    if (!raw)
        return [];
    try {
        const datos = JSON.parse(raw);
        if (Array.isArray(datos))
            return datos;
    }
    catch { /* No borrar una cola ilegible. */ }
    throw new Error('Hay una cola antigua ilegible. Solicita una revisión antes de operar.');
}
export function queueOfflinePayment(_pago: Omit<PendingPayment, 'id' | 'fecha'>): never { throw new Error('Se requiere conexión y confirmación del servidor para registrar un cobro.'); }
/** Solo después de revisar el pago en el servidor y confirmarlo expresamente. */
export function removePendingPayment(id: string): void {
    const pendientes = getPendingPayments().filter(p => p.id !== id);
    if (pendientes.length)
        localStorage.setItem('pending_payments', JSON.stringify(pendientes));
    else
        localStorage.removeItem('pending_payments');
    oyentes.forEach(f => f());
}
export function clearPendingPayments(): never { throw new Error('Los pagos anteriores deben conciliarse individualmente.'); }
export async function syncPendingPayments(_cliente: unknown): Promise<boolean> {
    if (getPendingPayments().length)
        throw new Error('Revisa cada pago antiguo con un Administrador. No se reenviará automáticamente.');
    return true;
}
export function efectivoDe(pago: Pick<PendingPayment, 'medio_pago' | 'monto_total' | 'monto_efectivo'>): number { return pago.medio_pago === 'efectivo' ? Number(pago.monto_total) || 0 : pago.medio_pago === 'mixto' ? Number(pago.monto_efectivo) || 0 : 0; }
export function efectivoPendiente(): number { return 0; } // Solo el servidor determina el saldo.
export function suscribirColaPagos(f: () => void): () => void { oyentes.add(f); return () => { oyentes.delete(f); }; }
