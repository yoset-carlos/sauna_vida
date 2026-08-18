import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { OfflineBanner } from './components/OfflineBanner';

function App() {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="min-h-screen bg-superficie-suave flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    // Redirigir al login si no hay usuario y no estamos en la página de login
    if (!user && location.pathname !== '/login') {
        return <Navigate to="/login" replace />;
    }

    // Redirigir al dashboard si ya hay usuario y estamos en la página de login o en la raíz
    if (user && (location.pathname === '/login' || location.pathname === '/')) {
        return <Navigate to="/dashboard" replace />;
    }

    return (
        <div className="min-h-screen bg-superficie-suave text-emerald-950 font-sans selection:bg-emerald-500/20">
            <OfflineBanner />
            <Outlet />
        </div>
    );
}

export default App;
