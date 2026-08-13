/**
 * Utilidades para guardar y recuperar datos del caché local (localStorage)
 * con control de tiempo de expiración (para modo offline).
 */

interface CacheWrapper<T> {
    data: T;
    timestamp: number;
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
        localStorage.setItem(`saunavida_cache_${key}`, JSON.stringify(wrapper));
    } catch (e) {
        console.error(`Error escribiendo en caché local para la clave: ${key}`, e);
    }
}

/**
 * Recupera datos del caché local si existen
 */
export function getCachedData<T>(key: string): T | null {
    try {
        const raw = localStorage.getItem(`saunavida_cache_${key}`);
        if (!raw) return null;

        const wrapper: CacheWrapper<T> = JSON.parse(raw);
        return wrapper.data;
    } catch (e) {
        console.error(`Error leyendo del caché local para la clave: ${key}`, e);
        return null;
    }
}

/**
 * Verifica si el caché existe y si es más reciente que el tiempo especificado (en milisegundos)
 */
export function isCacheValid(key: string, maxAgeMs: number = 24 * 60 * 60 * 1000): boolean {
    try {
        const raw = localStorage.getItem(`saunavida_cache_${key}`);
        if (!raw) return false;

        const wrapper = JSON.parse(raw);
        const age = Date.now() - wrapper.timestamp;
        return age < maxAgeMs;
    } catch (e) {
        return false;
    }
}

/**
 * Elimina un registro específico del caché
 */
export function clearCachedData(key: string): void {
    localStorage.removeItem(`saunavida_cache_${key}`);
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
