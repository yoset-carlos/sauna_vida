import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api',
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
    timeout: 15000, // 15 segundos timeout
});

// Interceptor para incluir el token en las peticiones
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Interceptor para manejar errores 401 (token expirado/inválido)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('token');
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

/**
 * No hubo respuesta del servidor: sin red, DNS, timeout o backend caído.
 *
 * Distinguirlo importa porque solo en este caso tiene sentido recurrir al caché de
 * contingencia. Si el servidor SÍ contestó (un 500, un 422), el caché no es más
 * fiable que el último valor bueno que ya se tenía en memoria.
 */
export const esFalloDeRed = (error: any): boolean =>
    !error?.response || error?.code === 'ECONNABORTED' || error?.code === 'ERR_NETWORK';

/** La petición la cancelamos nosotros con AbortController: no es un fallo. */
export const esCancelado = (error: any): boolean =>
    axios.isCancel(error) || error?.code === 'ERR_CANCELED';

export default api;

