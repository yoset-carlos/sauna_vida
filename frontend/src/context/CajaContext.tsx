import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/axios';
import { useAuth } from './AuthContext';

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
    visitasActivasCount: number;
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
            setLastUpdate(Date.now());
        } catch (error) {
            console.error('Error al obtener estado financiero:', error);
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
        setCaja(res.data.caja);
        setAbierta(true);
    };

    const cerrarCaja = async () => {
        const res = await api.post('/caja/cerrar');
        setCaja(res.data.caja);
        setAbierta(false);
    };

    return (
        <CajaContext.Provider value={{
            caja, abierta, loading, balance, visitasActivasCount, lastUpdate,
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
