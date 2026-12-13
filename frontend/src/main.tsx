import { QueryClientProvider } from '@tanstack/react-query';
import { consultas } from './utils/consultas';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ConfirmacionOperativaProvider } from './context/ConfirmacionOperativaContext';
import { CajaProvider } from './context/CajaContext';
import router from './app/routes';
import { purgarCacheHeredado } from './utils/localCache';
import './index.css';

// Antes de montar nada: el caché de la versión anterior podía llevar un balance
// inflado por los cobros offline, y se descarta en vez de arrastrarlo.
purgarCacheHeredado();
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(registros => Promise.all(registros.filter(r => new URL(r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || location.href).pathname === '/sw.js').map(r => r.unregister())));
    caches.keys().then(nombres => Promise.all(nombres.filter(n => n.startsWith('saunavida-emergencia-')).map(n => caches.delete(n))));
}

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <QueryClientProvider client={consultas}><AuthProvider>
            <ConfirmacionOperativaProvider>
                <CajaProvider>
                    <RouterProvider router={router} />
                </CajaProvider>
            </ConfirmacionOperativaProvider>
        </AuthProvider></QueryClientProvider>
    </React.StrictMode>,
);
