interface CacheWrapper<T> {
    data: T;
    timestamp: number;
}
import { consultas } from './consultas';
const clave = (key: string) => ['sesion', 'cache', key] as const;
export interface EntradaCache<T> {
    dato: T;
    guardadoEn: number;
    edadMs: number;
    caducado: boolean;
}
export function cacheData<T>(key: string, data: T): void { consultas.setQueryData(clave(key), { data, timestamp: Date.now() }); }
export function getCachedData<T>(key: string): T | null { return leerCache<T>(key, Infinity)?.dato ?? null; }
export function leerCache<T>(key: string, maxEdadMs: number): EntradaCache<T> | null {
    const dato = consultas.getQueryData<CacheWrapper<T>>(clave(key));
    if (!dato)
        return null;
    const edadMs = Date.now() - dato.timestamp;
    return { dato: dato.data as T, guardadoEn: dato.timestamp, edadMs, caducado: edadMs > maxEdadMs };
}
export function clearCachedData(key: string): void { consultas.removeQueries({ queryKey: clave(key), exact: true }); }
export function limpiarMemoria(): void { void consultas.cancelQueries(); consultas.clear(); }
export function purgarCacheHeredado(): void {
    // Se conservan cola y respaldo antiguos hasta la conciliación individual.
    localStorage.removeItem('token');
    localStorage.removeItem('saunavida_cached_user');
    const cola = localStorage.getItem('pending_payments');
    if (cola) {
        try {
            const pendiente = JSON.parse(cola);
            if (!Array.isArray(pendiente) || pendiente.length)
                return;
        }
        catch {
            return;
        }
    }
    Object.keys(localStorage).filter(k => k.startsWith('saunavida_cache_') || k === 'saunavida_emergencia_backup').forEach(k => localStorage.removeItem(k));
}
/** Compatibilidad temporal con los consumidores: no se persiste información. */
export function guardarBackupEmergencia(..._datos: unknown[]): void { }
