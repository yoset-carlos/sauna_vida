import type { PermissionCode, Rol } from '../types/permisos';
import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import api, { inicializarCsrf, cambiarAmbitoSesion, bloquearSesion } from '../api/axios';
import { Modal, Boton, Campo } from '../ui';
import { limpiarMemoria } from '../utils/localCache';
import { ConciliacionPendientes } from '../components/ConciliacionPendientes';
interface User {
    id: number;
    name: string;
    username: string;
    rol: Rol;
    permissions: PermissionCode[];
}
interface Sesion {
    vence_en: string;
    servidor_ahora: string;
    aviso_minutos: number;
}
type Estado = 'verificando' | 'autenticado' | 'vencido' | 'sin_conexion' | 'sin_sesion' | 'cierre_pendiente';
interface AuthContextType {
    user: User | null;
    login: (username: string, password: string) => Promise<any>;
    logout: () => Promise<void>;
    loading: boolean;
}
const AuthContext = createContext<AuthContextType | null>(null);
export const AuthProvider = ({ children }: {
    children: ReactNode;
}) => {
    const [user, setUser] = useState<User | null>(null);
    const [estado, setEstado] = useState<Estado>('verificando');
    const [clave, setClave] = useState('');
    const [error, setError] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const [aviso, setAviso] = useState(false);
    const [renovando, setRenovando] = useState(false);
    const [epoca, setEpoca] = useState(0);
    const version = useRef(0);
    const identidad = useRef<User | null>(null);
    const tiempo = useRef({ limite: 0, aviso: 0 });
    const canal = useRef<BroadcastChannel | null>(null);
    const ultimaAccion = useRef(0);
    const cerrando = useRef(false);
    const aplicar = useCallback((datos: {
        user: User;
        sesion: Sesion;
    }, reiniciar = false) => {
        if (reiniciar || identidad.current?.id !== datos.user.id) {
            limpiarMemoria();
            setEpoca(x => x + 1);
        }
        cambiarAmbitoSesion(true);
        identidad.current = datos.user;
        tiempo.current = { limite: Date.now() + Date.parse(datos.sesion.vence_en) - Date.parse(datos.sesion.servidor_ahora), aviso: datos.sesion.aviso_minutos * 60000 };
        setUser(datos.user);
        setEstado('autenticado');
        setAviso(false);
        setRenovando(false);
        setError('');
        setClave('');
    }, []);
    const verificar = useCallback(async (reiniciar = false) => {
        const actual = ++version.current;
        bloquearSesion();
        try {
            const res = await api.get('/user');
            if (version.current === actual)
                aplicar(res.data, reiniciar);
        }
        catch (e: any) {
            if (version.current === actual)
                setEstado(e.response?.status === 401 ? (identidad.current ? 'vencido' : 'sin_sesion') : 'sin_conexion');
        }
    }, [aplicar]);
    useEffect(() => {
        verificar();
        const bloquear = (evento: Event) => setEstado((evento as CustomEvent).detail);
        const offline = () => { bloquearSesion(); setEstado('sin_conexion'); };
        const online = () => verificar();
        window.addEventListener('sesion-bloqueada', bloquear);
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        if ('BroadcastChannel' in window) {
            canal.current = new BroadcastChannel('saunavida_sesion');
            canal.current.onmessage = evento => {
                if (!evento.data || typeof evento.data.instante !== 'number' || evento.data.instante < ultimaAccion.current || cerrando.current)
                    return;
                ++version.current;
                identidad.current = null;
                setUser(null);
                limpiarMemoria();
                cambiarAmbitoSesion(false);
                setEpoca(x => x + 1);
                verificar(true);
            };
        }
        const intervalo = window.setInterval(() => {
            if (!identidad.current || !tiempo.current.limite)
                return;
            const restante = tiempo.current.limite - Date.now();
            setAviso(restante > 0 && restante <= tiempo.current.aviso);
            if (restante <= 0) {
                bloquearSesion();
                setEstado('vencido');
            }
        }, 1000);
        return () => { ++version.current; window.clearInterval(intervalo); canal.current?.close(); window.removeEventListener('sesion-bloqueada', bloquear); window.removeEventListener('offline', offline); window.removeEventListener('online', online); };
    }, [verificar]);
    const login = async (username: string, password: string) => {
        if (cerrando.current)
            throw new Error('Espera la confirmación del cierre anterior.');
        const instante = Date.now();
        ultimaAccion.current = instante;
        const actual = ++version.current;
        await inicializarCsrf();
        const res = await api.post('/login', { username, password });
        if (version.current !== actual)
            throw new Error('La sesión cambió en otra pestaña. Vuelve a verificarla.');
        aplicar(res.data);
        canal.current?.postMessage({ instante });
        return res.data;
    };
    const logout = async () => {
        if (cerrando.current)
            return;
        cerrando.current = true;
        setOcupado(true);
        const instante = Date.now();
        ultimaAccion.current = instante;
        setClave('');
        setError('');
        setRenovando(false);
        ++version.current;
        cambiarAmbitoSesion(false);
        limpiarMemoria();
        identidad.current = null;
        tiempo.current.limite = 0;
        setUser(null);
        setEpoca(x => x + 1);
        setEstado('cierre_pendiente');
        try {
            await inicializarCsrf();
            await api.post('/logout');
            setEstado('sin_sesion');
            canal.current?.postMessage({ instante });
        }
        catch {
            setError('No se confirmó el cierre en el servidor. Reintenta antes de cambiar de trabajador.');
        }
        finally {
            cerrando.current = false;
            setOcupado(false);
        }
    };
    const reautenticar = async () => {
        if (!user || ocupado)
            return;
        setOcupado(true);
        setError('');
        try {
            if (estado === 'autenticado') {
                const instante = Date.now();
                ultimaAccion.current = instante;
                const res = await api.post('/sesion/renovar', { password: clave });
                aplicar(res.data);
                canal.current?.postMessage({ instante });
            }
            else
                await login(user.username, clave);
        }
        catch (e: any) {
            setError(e.response?.data?.errors?.password?.[0] || e.response?.data?.message || 'No se pudo verificar la sesión.');
        }
        finally {
            setOcupado(false);
            setClave('');
        }
    };
    const bloqueado = estado !== 'autenticado' && estado !== 'sin_sesion';
    return <AuthContext.Provider value={{ user, login, logout, loading: estado === 'verificando' }}>
        <div key={epoca} {...(bloqueado ? { inert: '' } : {})} aria-hidden={bloqueado ? true : undefined}>{children}</div>
        {((user && bloqueado) || estado === 'cierre_pendiente' || (!user && estado === 'sin_conexion')) && <Modal prioritario titulo={estado === 'sin_conexion' ? 'Se necesita conexión al servidor' : estado === 'cierre_pendiente' ? 'Cierre pendiente' : 'Vuelve a verificar tu sesión'} bloqueado nivel="alerta" onCerrar={() => { }}>
            <p className="mb-4">{user ? `Trabajador: ${user.name}. Tu formulario se conserva. Revisa el estado de la operación antes de volver a enviarla.` : 'Verifica la conexión para continuar.'}</p>
            {estado === 'vencido' && <Campo etiqueta="Contraseña" type="password" value={clave} onChange={e => setClave(e.target.value)} autoComplete="current-password"/>}
            {error && <p role="alert">{error}</p>}
            <div className="flex gap-3 mt-4">{estado === 'vencido' ? <Boton onClick={reautenticar} disabled={ocupado || !clave}>Verificar contraseña</Boton> : <Boton disabled={ocupado} onClick={() => estado === 'cierre_pendiente' ? logout() : verificar()}>Reintentar</Boton>}{user && <Boton tono="neutro" disabled={ocupado} onClick={logout}>Descartar formulario y cerrar sesión</Boton>}</div>
        </Modal>}
        {user && estado === 'autenticado' && aviso && <div role="status" className="fixed bottom-4 right-4 z-panel"><Boton onClick={() => setRenovando(true)}>Tu sesión está por vencer. Renovar</Boton></div>}
        {user && estado === 'autenticado' && renovando && <Modal prioritario titulo="Renovar sesión" onCerrar={() => setRenovando(false)} nivel="alerta"><Campo etiqueta="Contraseña para renovar" type="password" value={clave} onChange={e => setClave(e.target.value)} autoComplete="current-password"/>{error && <p role="alert">{error}</p>}<Boton onClick={reautenticar} disabled={ocupado || !clave}>Renovar sesión</Boton></Modal>}
        {user && estado === 'autenticado' && <ConciliacionPendientes administrador={['administrador', 'admin'].includes(user.rol.toLowerCase())} cerrar={logout}/>}
    </AuthContext.Provider>;
};
export const useAuth = () => {
    const valor = useContext(AuthContext);
    if (!valor)
        throw new Error('Falta el contexto de autenticación');
    return valor;
};
