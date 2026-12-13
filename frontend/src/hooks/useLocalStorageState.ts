import { useState, useEffect } from 'react';

/**
 * Estado que se recuerda entre sesiones en localStorage.
 * Pensado para preferencias de interfaz (cuántas columnas, qué pestaña, etc.),
 * no para datos de negocio: si la escritura falla (modo incógnito, cuota llena),
 * el estado sigue funcionando solo en memoria.
 */
function useLocalStorageState<T>(key: string, valorInicial: T): [T, (valor: T) => void] {
    if (!key.startsWith('saunavida_pref_')) throw new Error('Solo se pueden conservar preferencias de interfaz.');
    const [valor, setValor] = useState<T>(() => {
        try {
            const guardado = localStorage.getItem(key);
            return guardado !== null ? (JSON.parse(guardado) as T) : valorInicial;
        } catch (e) {
            console.warn(`No se pudo leer la preferencia "${key}" del almacenamiento local:`, e);
            return valorInicial;
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(key, JSON.stringify(valor));
        } catch (e) {
            console.warn(`No se pudo guardar la preferencia "${key}" en el almacenamiento local:`, e);
        }
    }, [key, valor]);

    return [valor, setValor];
}

export default useLocalStorageState;
