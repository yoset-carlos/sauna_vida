import axios, { CanceledError } from 'axios';
import { getPendingPayments } from '../utils/syncQueue';
const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, withCredentials: true, withXSRFToken: true, timeout: 15000 });
let generacion = 0;
let autorizada = false;
const pendientes = new Set<AbortController>();
export function cambiarAmbitoSesion(activa: boolean) { generacion++; autorizada = activa; pendientes.forEach(c => c.abort()); pendientes.clear(); }
export function bloquearSesion() { autorizada = false; }
const publica = (url = '') => ['/login', '/user', '/csrf-cookie', '/logout', '/sesion/renovar'].includes(url);
api.interceptors.request.use(config => {
    const base = new URL(api.defaults.baseURL!, window.location.href);
    const destino = new URL(config.url?.replace(/^\//, '') || '', base.href.replace(/\/$/, '') + '/');
    if (config.baseURL !== api.defaults.baseURL || destino.origin !== base.origin || !destino.pathname.startsWith(base.pathname.replace(/\/$/, '') + '/'))
        throw new CanceledError('Destino de API no autorizado.');
    if (!publica(config.url) && !['get', 'head', 'options'].includes((config.method || 'get').toLowerCase()) && getPendingPayments().length)
        throw new CanceledError('Conciliar los cobros anteriores antes de registrar nuevas operaciones.');
    if (!publica(config.url) && !autorizada)
        throw new CanceledError('Verifica tu sesión antes de continuar.');
    const control = new AbortController();
    if (config.signal?.aborted)
        control.abort();
    else
        config.signal?.addEventListener?.('abort', () => control.abort(), { once: true });
    config.signal = control.signal;
    pendientes.add(control);
    (config as any).__sesion = { generacion, control };
    return config;
});
function finalizar(config: any) {
    const dato = config?.__sesion;
    if (dato)
        pendientes.delete(dato.control);
    return !dato || dato.generacion === generacion;
}
api.interceptors.response.use(res => {
    if (!finalizar(res.config))
        throw new CanceledError('Respuesta de una sesión anterior.');
    return res;
}, error => {
    if (!finalizar(error.config))
        return Promise.reject(new CanceledError('Respuesta de una sesión anterior.'));
    if (!axios.isCancel(error) && !publica(error.config?.url)) {
        const estado = error.response?.status;
        if (estado === 401 || estado === 419 || !error.response) {
            bloquearSesion();
            window.dispatchEvent(new CustomEvent('sesion-bloqueada', { detail: estado === 401 ? 'vencido' : estado === 419 ? 'vencido' : 'sin_conexion' }));
        }
    }
    return Promise.reject(error);
});
export const inicializarCsrf = () => api.get('/csrf-cookie');
export const esFalloDeRed = (error: any): boolean => !error?.response || error?.code === 'ECONNABORTED' || error?.code === 'ERR_NETWORK';
export const esCancelado = (error: any): boolean => axios.isCancel(error) || error?.code === 'ERR_CANCELED';
export default api;
