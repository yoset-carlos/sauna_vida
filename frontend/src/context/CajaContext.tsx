import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/axios';
import { useAuth } from './AuthContext';
import { cacheData, getCachedData, guardarBackupEmergencia } from '../utils/localCache';

interface Caja {
    id: number;
    monto_inicial: number;
    monto_final: number | null;
    estado: 'abierta' | 'cerrada';
    fecha_apertura: string;
    fecha_cierre: string | null;
}

interface CajaContextType {
    caja: Caja | null;
    abierta: boolean;
    loading: boolean;
    balance: number;
    /** Personas en sala: suma de adultos + ninos de las visitas activas. */
    visitasActivasCount: number;
    /** Cuentas abiertas: numero de visitas activas (una por tarjeta en Clientes). */
    cuentasActivasCount: number;
    abrirCaja: (montoInicial: number) => Promise<void>;
    cerrarCaja: () => Promise<void>;
    refrescarEstado: () => Promise<void>;
    lastUpdate: number;
}

const CajaContext = createContext<CajaContextType | null>(null);

export const CajaProvider = ({ children }: { children: ReactNode }) => {
    const [caja, setCaja] = useState<Caja | null>(null);
    const [abierta, setAbierta] = useState(false);
    const [loading, setLoading] = useState(true);
    const [balance, setBalance] = useState(0);
    const [visitasActivasCount, setVisitasActivasCount] = useState(0);
    const [cuentasActivasCount, setCuentasActivasCount] = useState(0);
    const [lastUpdate, setLastUpdate] = useState(Date.now());
    const { user } = useAuth(); // Escuchamos cambios en la autenticación

    const refrescarEstado = async () => {
        const token = localStorage.getItem('token');
        if (!token) {
            setLoading(false);
            return;
        }
        try {
            const [estadoRes, balanceRes, visitasRes] = await Promise.all([
                api.get('/caja/estado'),
                api.get('/caja/balance'),
                api.get('/visitas/activas')
            ]);

            setCaja(estadoRes.data.caja);
            setAbierta(estadoRes.data.abierta);
            setBalance(balanceRes.data.balance || 0);
            
            const total = visitasRes.data.reduce((acc: number, v: any) => acc + (v.total_personas || 0), 0);
            setVisitasActivasCount(total);
            setCuentasActivasCount(visitasRes.data.length);
            setLastUpdate(Date.now());

            // Almacenar en caché para contingencia offline
            cacheData('caja_estado', estadoRes.data);
            cacheData('caja_balance', balanceRes.data);
            cacheData('visitas_activas', visitasRes.data);

            // Generar backup de emergencia
            guardarBackupEmergencia(visitasRes.data, estadoRes.data.caja, estadoRes.data.abierta, balanceRes.data.balance || 0);
        } catch (error) {
            console.warn('Error al obtener estado financiero en la red, intentando recuperar del caché local:', error);
            
            // Cargar datos cached
            const cachedEstado = getCachedData<any>('caja_estado');
            const cachedBalance = getCachedData<any>('caja_balance');
            const cachedVisitas = getCachedData<any[]>('visitas_activas');

            if (cachedEstado) {
                setCaja(cachedEstado.caja);
                setAbierta(cachedEstado.abierta);
            }
            if (cachedBalance) {
                setBalance(cachedBalance.balance || 0);
            }
            if (cachedVisitas) {
                const total = cachedVisitas.reduce((acc: number, v: any) => acc + (v.total_personas || 0), 0);
                setVisitasActivasCount(total);
                setCuentasActivasCount(cachedVisitas.length);
            }
            setLastUpdate(Date.now());
        } finally {
            setLoading(false);
        }
    };

    // Actualizamos el estado siempre que el usuario inicie sesión o el componente se monte
    useEffect(() => {
        if (user) {
            refrescarEstado();
        } else {
            // Si cierra sesión, limpiamos el estado de caja
            setAbierta(false);
            setCaja(null);
            setBalance(0);
        }
    }, [user]);

    const abrirCaja = async (montoInicial: number) => {
        const res = await api.post('/caja/abrir', { monto_inicial: montoInicial });
        const nuevaCaja = res.data.caja;
        setCaja(nuevaCaja);
        setAbierta(true);

        const cachedVisitas = getCachedData<any[]>('visitas_activas') || [];
        guardarBackupEmergencia(cachedVisitas, nuevaCaja, true, balance);
    };

    const cerrarCaja = async () => {
        const res = await api.post('/caja/cerrar');
        const nuevaCaja = res.data.caja;
        setCaja(nuevaCaja);
        setAbierta(false);

        const cachedVisitas = getCachedData<any[]>('visitas_activas') || [];
        guardarBackupEmergencia(cachedVisitas, nuevaCaja, false, balance);
    };

    return (
        <CajaContext.Provider value={{
            caja, abierta, loading, balance, visitasActivasCount, cuentasActivasCount, lastUpdate,
            abrirCaja, cerrarCaja, refrescarEstado
        }}>
            {children}
        </CajaContext.Provider>
    );
};

export const useCaja = () => {
    const context = useContext(CajaContext);
    if (!context) {
        throw new Error('useCaja must be used within a CajaProvider');
    }
    return context;
};
