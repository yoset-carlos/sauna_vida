import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CajaProvider } from './context/CajaContext';
import router from './app/routes';
import { purgarCacheHeredado } from './utils/localCache';
import './index.css';

// Antes de montar nada: el caché de la versión anterior podía llevar un balance
// inflado por los cobros offline, y se descarta en vez de arrastrarlo.
purgarCacheHeredado();

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <AuthProvider>
            <CajaProvider>
                <RouterProvider router={router} />
            </CajaProvider>
        </AuthProvider>
    </React.StrictMode>,
);
