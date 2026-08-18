/**
 * Utilidades para guardar y recuperar datos del caché local (localStorage)
 * con control de tiempo de expiración (para modo offline).
 */

interface CacheWrapper<T> {
    data: T;
    timestamp: number;
}

/**
 * Versión del formato del caché.
 *
 * Se subió a 2 al descubrir que el balance cacheado podía quedar inflado: el ajuste
 * optimista de los cobros offline sumaba también yape, que no entra al cajón. Ese
 * valor no se puede reparar —no se sabe qué parte era efectivo— así que se descarta
 * cambiando el prefijo: el primer refresco correcto rellena el caché limpio.
 */
const VERSION_CACHE = 2;
const PREFIJO = `saunavida_cache_v${VERSION_CACHE}_`;
/** Prefijo de las versiones anteriores, que `purgarCacheHeredado` borra. */
const PREFIJO_HEREDADO = 'saunavida_cache_';

export interface EntradaCache<T> {
    dato: T;
    guardadoEn: number;
    edadMs: number;
    caducado: boolean;
}

/**
 * Guarda un objeto de datos en el caché local con un timestamp
 */
export function cacheData<T>(key: string, data: T): void {
    try {
        const wrapper: CacheWrapper<T> = {
            data,
            timestamp: Date.now()
        };
        localStorage.setItem(`${PREFIJO}${key}`, JSON.stringify(wrapper));
    } catch (e) {
        console.error(`Error escribiendo en caché local para la clave: ${key}`, e);
    }
}

/**
 * Recupera datos del caché local si existen, sin mirar su antigüedad.
 *
 * Para datos financieros usa `leerCache`: servir un balance de hace horas como si
 * fuera de ahora fue exactamente el fallo que dejó S/74 clavado en el panel.
 */
export function getCachedData<T>(key: string): T | null {
    return leerCache<T>(key, Infinity)?.dato ?? null;
}

/**
 * Lee del caché devolviendo el dato JUNTO A su edad.
 *
 * Van juntos a propósito: quien lee necesita los dos para decidir si lo muestra y
 * cómo lo etiqueta. Sustituye a `isCacheValid`, que implementaba la caducidad pero
 * no la llamaba nadie — una comprobación escrita y nunca usada.
 */
export function leerCache<T>(key: string, maxEdadMs: number): EntradaCache<T> | null {
    try {
        const raw = localStorage.getItem(`${PREFIJO}${key}`);
        if (!raw) return null;

        const wrapper: CacheWrapper<T> = JSON.parse(raw);
        const edadMs = Date.now() - (wrapper.timestamp || 0);

        return {
            dato: wrapper.data,
            guardadoEn: wrapper.timestamp || 0,
            edadMs,
            caducado: edadMs > maxEdadMs,
        };
    } catch (e) {
        console.error(`Error leyendo del caché local para la clave: ${key}`, e);
        return null;
    }
}

/**
 * Elimina un registro específico del caché
 */
export function clearCachedData(key: string): void {
    localStorage.removeItem(`${PREFIJO}${key}`);
}

/**
 * Borra el caché de versiones anteriores. Se llama una vez al arrancar.
 *
 * Solo toca claves del caché: el respaldo de emergencia
 * (`saunavida_emergencia_backup`, que lee `public/emergencia.html` con la API caída)
 * y la cola de cobros sin sincronizar (`pending_payments`) tienen que sobrevivir.
 */
export function purgarCacheHeredado(): void {
    try {
        Object.keys(localStorage)
            .filter(clave => clave.startsWith(PREFIJO_HEREDADO) && !clave.startsWith(PREFIJO))
            .forEach(clave => localStorage.removeItem(clave));
    } catch (e) {
        console.error('No se pudo purgar el caché de versiones anteriores', e);
    }
}

/**
 * Compila y guarda un backup unificado y limpio para emergencias (Modo Contingencia)
 */
export function guardarBackupEmergencia(visitas: any[], caja: any, cajaAbierta: boolean, balance: number = 0): void {
    try {
        const timestamp = Date.now();
        const fecha = new Date();
        const fecha_formateada = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')} ${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}:${String(fecha.getSeconds()).padStart(2, '0')}`;

        // Mapear visitas a una estructura limpia
        const visitasMapeadas = (Array.isArray(visitas) ? visitas : []).map((v: any) => {
            const llavesNumeros = Array.isArray(v.llaves) ? v.llaves.map((ll: any) => ll.numero).sort((a: number, b: number) => a - b) : [];
            
            const pagosRealizados = parseFloat(v.pagos_sum_monto_total || v.pagos_sum_monto_total === 0 ? v.pagos_sum_monto_total : 0);
            const consumoTotal = parseFloat(v.consumos_sum_subtotal || 0);
            const montoPendiente = Math.max(0, consumoTotal - pagosRealizados);

            const detallesConsumos = (Array.isArray(v.consumos) ? v.consumos : []).map((c: any) => {
                const nombre = c.producto?.nombre || c.servicio?.nombre || c.descripcion || 'Consumo';
                const tipo = c.producto ? 'producto' : (c.servicio ? 'servicio' : 'otro');
                return {
                    nombre,
                    tipo,
                    cantidad: Number(c.cantidad) || 1,
                    precio_unitario: parseFloat(c.precio_unitario) || 0,
                    subtotal: parseFloat(c.subtotal) || 0
                };
            });

            return {
                visita_id: v.id,
                cliente_nombre: v.cliente?.nombre || 'Cliente Desconocido',
                cliente_dni: v.cliente?.dni || 'S/D',
                llaves: llavesNumeros,
                fecha_entrada: v.fecha_entrada,
                cantidad_adultos: Number(v.cantidad_adultos) || 0,
                cantidad_ninos: Number(v.cantidad_ninos) || 0,
                monto_pendiente: montoPendiente,
                subtotal_consumos: consumoTotal,
                pagos_realizados: pagosRealizados,
                detalles_consumos: detallesConsumos
            };
        });

        const backup = {
            timestamp,
            fecha_formateada,
            caja: caja ? {
                id: caja.id,
                estado: cajaAbierta ? 'abierta' : 'cerrada',
                monto_inicial: parseFloat(caja.monto_inicial) || 0,
                balance: balance
            } : {
                estado: cajaAbierta ? 'abierta' : 'cerrada',
                balance: balance
            },
            visitas: visitasMapeadas
        };

        localStorage.setItem('saunavida_emergencia_backup', JSON.stringify(backup));
    } catch (e) {
        console.error('Error al guardar el backup de emergencia:', e);
    }
}
