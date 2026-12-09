// frontend/src/api/axios.config.ts
import axios from 'axios';
import { useAuthStore } from '../store/useAuthStore';
import { queryClient } from './queryClient';

// En producción la API vive en el mismo dominio que el frontend. Usar una
// ruta relativa evita que un .env.local de XAMPP termine incrustando
// "localhost" en el paquete que se publica para celulares y otros equipos.
//
// El valor de reserva apunta a `api/`, que es la única API del sistema. Apuntaba
// al legacy `backend/public`, retirado hace tiempo: quien clonara el repositorio
// sin crear su `.env.local` acababa hablando con el sistema anterior y viendo
// diferencias de comportamiento imposibles de explicar leyendo este código.
const apiBaseUrl = import.meta.env.PROD
    ? '/api/public'
    : import.meta.env.VITE_API_URL || 'http://localhost/sistema_s/api/public';

const api = axios.create({
    baseURL: apiBaseUrl,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 10000, // 10 segundos de timeout
});

// Interceptor para añadir el token JWT
api.interceptors.request.use((config) => {
    const token = useAuthStore.getState().token;
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        config.headers['X-Auth-Token'] = token; // Backup header for Apache/PHP environments that strip Authorization
    }
    return config;
});

// Interceptor para manejar errores globales (ej: 401)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (!error.response) {
            // Error de red (servidor caído, timeout, CORS)
            const message = import.meta.env.PROD
                ? 'No se pudo conectar con el servidor. Inténtalo nuevamente.'
                : 'No se pudo conectar con el servidor. Verifica que XAMPP esté iniciado.';
            return Promise.reject(new Error(message));
        }

        if (error.response?.status === 401) {
            /*
             * Cierre de sesión cuando el token caduca o deja de valer.
             *
             * Antes esta línea era `localStorage.removeItem('auth-token')`, y esa
             * clave NO EXISTE: el store persiste bajo `auth-storage`. Resultado:
             * te mandaba al login pero la sesión seguía intacta en el navegador,
             * así que al entrar de nuevo `ProtectedRoute` veía un token, te dejaba
             * pasar, y la siguiente petición volvía a fallar. Un bucle del que
             * solo se salía borrando los datos del sitio a mano.
             *
             * `logout()` del store limpia la memoria Y el almacenamiento, porque
             * el middleware `persist` propaga el cambio. Se llama ANTES de
             * redirigir para que la recarga arranque ya sin sesión.
             */
            useAuthStore.getState().logout();
            queryClient.clear();
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

export default api;
