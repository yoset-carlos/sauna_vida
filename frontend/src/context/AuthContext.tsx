import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/axios';

interface User {
    id: number;
    name: string;
    username: string;
    rol: string;
}

interface AuthContextType {
    user: User | null;
    login: (username: string, password: string) => Promise<any>;
    logout: () => Promise<void>;
    loading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const token = localStorage.getItem('token');
        const cachedUser = localStorage.getItem('saunavida_cached_user');
        
        if (token) {
            api.get('/user')
                .then(res => {
                    setUser(res.data);
                    localStorage.setItem('saunavida_cached_user', JSON.stringify(res.data));
                })
                .catch((err) => {
                    // Solo eliminar el token si el servidor devuelve un error de autenticación explícito (ej. 401)
                    if (err.response && err.response.status === 401) {
                        localStorage.removeItem('token');
                        localStorage.removeItem('saunavida_cached_user');
                        setUser(null);
                    } else if (cachedUser) {
                        // Si es error de red o servidor caído, recuperar del caché local
                        setUser(JSON.parse(cachedUser));
                    }
                })
                .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, []);

    const login = async (username: string, password: string) => {
        const res = await api.post('/login', { username, password });
        localStorage.setItem('token', res.data.access_token);
        localStorage.setItem('saunavida_cached_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        return res.data;
    };

    const logout = async () => {
        try {
            await api.post('/logout');
        } catch (e) {
            console.warn('No se pudo cerrar sesión en el servidor (posiblemente offline)', e);
        } finally {
            localStorage.removeItem('token');
            localStorage.removeItem('saunavida_cached_user');
            setUser(null);
        }
    };

    return (
        <AuthContext.Provider value={{ user, login, logout, loading }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
