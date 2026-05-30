import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CajaProvider } from './context/CajaContext';
import router from './app/routes';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <AuthProvider>
            <CajaProvider>
                <RouterProvider router={router} />
            </CajaProvider>
        </AuthProvider>
    </React.StrictMode>,
);
