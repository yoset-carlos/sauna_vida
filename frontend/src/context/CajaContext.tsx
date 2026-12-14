import { usePermissions } from '../hooks/usePermissions';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import api, { esCancelado, esFalloDeRed } from '../api/axios';
import { useAuth } from './AuthContext';
import { cacheData, getCachedData, leerCache, guardarBackupEmergencia } from '../utils/localCache';
import { efectivoPendiente, suscribirColaPagos } from '../utils/syncQueue';

interface Caja {
    id: number;
    monto_inicial: number;
    monto_final: number | null;
    estado: 'abierta' | 'cerrada';
    fecha_apertura: string;
    fecha_cierre: string | null;
}

/** De dónde sale la cifra que se está mostrando. */
export type OrigenDato = 'fresco' | 'desactualizado' | 'cacheado' | 'vacio' | 'restringido';

interface CajaContextType {
    caja: Caja | null;
    abierta: boolean;
    loading: boolean;
    /** Lo que se muestra: lo confirmado por el servidor + lo que falta sincronizar. */
    balance: number;
    /** Solo lo confirmado por el servidor. Para cuadres y reportes. */
    balanceServidor: number;
    /** Instante del último /caja/balance respondido con éxito. null = nunca. */
    balanceActualizadoEn: number | null;
    origenBalance: OrigenDato;
    /** Efectivo de cobros offline que el servidor todavía no conoce. */
    efectivoPendienteSync: number;
    /** Personas presentes en las visitas activas después de las salidas parciales. */
    visitasActivasCount: number;
    /** Cuentas abiertas: numero de visitas activas (una por tarjeta en Clientes). */
    cuentasActivasCount: number;
    abrirCaja: (montoInicial: number) => Promise<void>;
    refrescarEstado: (opciones?: { notificar?: boolean }) => Promise<void>;
    lastUpdate: number;
}

const CajaContext = createContext<CajaContextType | null>(null);

/** Mismo ritmo que los otros sondeos del panel; no introduce una cadencia nueva. */
const INTERVALO_REFRESCO = 30_000;
/** Un poco más que el sondeo: si se pasa, es que un ciclo falló. */
const TTL_FRESCO = 45_000;
/**
 * Más allá de esto el caché ni siquiera sirve de contingencia: un turno no dura doce
 * horas, así que ese balance es de otro turno y vale más un guion que una cifra falsa.
 */
const TTL_CACHE_BALANCE = 12 * 60 * 60 * 1000;
const THROTTLE_FOCO = 5_000;

export const CajaProvider = ({ children }: { children: ReactNode }) => {
    const [caja, setCaja] = useState<Caja | null>(null);
    const [abierta, setAbierta] = useState(false);
    const [loading, setLoading] = useState(true);
    const [balanceServidor, setBalanceServidor] = useState(0);
    const [balanceActualizadoEn, setBalanceActualizadoEn] = useState<number | null>(null);
    const [origenBalance, setOrigenBalance] = useState<OrigenDato>('vacio');
    const [efectivoPendienteSync, setEfectivoPendienteSync] = useState(() => efectivoPendiente());
    const [visitasActivasCount, setVisitasActivasCount] = useState(0);
    const [cuentasActivasCount, setCuentasActivasCount] = useState(0);
    const [lastUpdate, setLastUpdate] = useState(Date.now());
    const { can } = usePermissions();
    const puedeBalance = can('caja.ver_balance');
    const { user } = useAuth(); // Escuchamos cambios en la autenticación

    // Para cortar el refresco anterior y descartar respuestas que llegan tarde.
    const refAborto = useRef<AbortController | null>(null);
    const refSecuencia = useRef(0);
    const refUltimoFoco = useRef(0);

    /*
     * El estado que consulta la política de fallback se lee de refs, no del closure.
     *
     * Los oyentes (intervalo, focus, online) se registran una vez y capturarían para
     * siempre la primera versión de `refrescarEstado`. Con el closure, `balanceActualizadoEn`
     * seguía valiendo null ahí dentro y un fallo posterior caía al caché aunque ya
     * hubiera un dato bueno en pantalla: exactamente el fallo que este trabajo corrige.
     */
    const refCaja = useRef<Caja | null>(null);
    const refAbierta = useRef(false);
    const refBalanceServidor = useRef(0);
    const refBalanceActualizadoEn = useRef<number | null>(null);

    refCaja.current = caja;
    refAbierta.current = abierta;
    refBalanceServidor.current = balanceServidor;
    refBalanceActualizadoEn.current = balanceActualizadoEn;

    /**
     * Refresca caja, balance y visitas activas.
     *
     * Los tres endpoints se resuelven por SEPARADO (`allSettled`). Antes iban en un
     * `Promise.all`: si fallaba uno solo —un timeout de /visitas/activas, que va
     * cargado de relaciones— se descartaba también el balance correcto que sí había
     * llegado y se pintaba el del caché. De ahí venía el S/74 clavado en el panel
     * mientras el servidor decía 25.
     *
     * `notificar: false` para el sondeo periódico: `lastUpdate` significa "ha pasado
     * algo, recarguen", y VisitasActivas tiene un efecto colgado de él que se
     * reinstalaría en cada tic.
     */
    const refrescarEstado = useCallback(async ({ notificar = true }: { notificar?: boolean } = {}) => {
        const token = user;
        if (!token) {
            setLoading(false);
            return;
        }

        refAborto.current?.abort();
        const control = new AbortController();
        refAborto.current = control;
        const miTurno = ++refSecuencia.current;

        const [rEstado, rBalance, rVisitas] = await Promise.allSettled([
            api.get('/caja/estado', { signal: control.signal }),
            puedeBalance ? api.get('/caja/balance', { signal: control.signal }) : Promise.resolve({ data: { restringido: true } }),
            api.get('/visitas/activas', { signal: control.signal }),
        ]);

        // Llegó tarde: otro refresco más reciente ya escribió el estado.
        if (miTurno !== refSecuencia.current) return;

        let cajaVigente: Caja | null = refCaja.current;

        if (rEstado.status === 'fulfilled') {
            cajaVigente = rEstado.value.data.caja;
            setCaja(cajaVigente);
            setAbierta(rEstado.value.data.abierta);
            cacheData('caja_estado', rEstado.value.data);
        } else if (esFalloDeRed(rEstado.reason)) {
            const cacheado = getCachedData<any>('caja_estado');
            if (cacheado && refBalanceActualizadoEn.current === null) {
                cajaVigente = cacheado.caja;
                setCaja(cacheado.caja);
                setAbierta(cacheado.abierta);
            }
        }

        aplicarBalance(rBalance, cajaVigente);

        if (rVisitas.status === 'fulfilled') {
            const visitas = rVisitas.value.data || [];
            setVisitasActivasCount(visitas.reduce((acc: number, v: any) => acc + (v.personas_presentes ?? v.total_personas ?? 0), 0));
            setCuentasActivasCount(visitas.length);
            cacheData('visitas_activas', visitas);
        } else if (esFalloDeRed(rVisitas.reason)) {
            const cacheadas = getCachedData<any[]>('visitas_activas');
            if (cacheadas) {
                setVisitasActivasCount(cacheadas.reduce((acc: number, v: any) => acc + (v.personas_presentes ?? v.total_personas ?? 0), 0));
                setCuentasActivasCount(cacheadas.length);
            }
        }

        setEfectivoPendienteSync(efectivoPendiente());
        setLoading(false);
        if (notificar) setLastUpdate(Date.now());

        // El respaldo de emergencia se arma con lo mejor que haya, nunca con ceros.
        const visitasParaBackup = rVisitas.status === 'fulfilled'
            ? rVisitas.value.data || []
            : getCachedData<any[]>('visitas_activas') || [];
        guardarBackupEmergencia(
            visitasParaBackup,
            cajaVigente,
            rEstado.status === 'fulfilled' ? rEstado.value.data.abierta : refAbierta.current,
            rBalance.status === 'fulfilled' ? (rBalance.value.data.balance ?? 0) : refBalanceServidor.current,
        );
        // Estable a propósito: todo lo que consulta viene de refs, así que los oyentes
        // registrados una sola vez nunca trabajan con un closure viejo.
    }, [user?.id, puedeBalance]);

    /**
     * Política del balance, que es el dato delicado.
     *
     * - Respondió el servidor: se guarda y se cachea junto al id de la caja.
     * - Cancelado por nosotros: no se toca nada.
     * - Sin respuesta (red o servidor caído): se conserva el último valor bueno y se
     *   marca 'desactualizado'; solo si nunca hubo uno se recurre al caché.
     * - Error HTTP: el servidor contestó, así que el caché no es más fiable que lo que
     *   ya se tenía. Se marca desactualizado, pero no se lee del caché.
     */
    function aplicarBalance(resultado: PromiseSettledResult<any>, cajaVigente: Caja | null) {
        if (resultado.status === 'fulfilled') {
            const datos = resultado.value.data;
            if (datos?.restringido) {
                setBalanceServidor(0); setBalanceActualizadoEn(null); setOrigenBalance('restringido');
                return;
            }
            if (typeof datos?.balance === 'number') {
                setBalanceServidor(datos.balance);
                setBalanceActualizadoEn(Date.now());
                setOrigenBalance('fresco');
                // Con el id del turno: un balance de otra caja es el dinero de otro turno.
                cacheData('caja_balance', { balance: datos.balance, caja_id: datos.caja_id ?? cajaVigente?.id ?? null });
            }
            return;
        }

        if (esCancelado(resultado.reason)) return;

        // Ya hay un dato bueno en pantalla: se conserva y solo se etiqueta. El caché
        // no puede pisar algo que el servidor confirmó.
        if (refBalanceActualizadoEn.current !== null) {
            setOrigenBalance('desactualizado');
            return;
        }

        if (!esFalloDeRed(resultado.reason)) {
            setOrigenBalance('vacio');
            return;
        }

        const entrada = leerCache<{ balance: number; caja_id: number | null }>('caja_balance', TTL_CACHE_BALANCE);
        const mismaCaja = entrada?.dato?.caja_id != null && entrada.dato.caja_id === (cajaVigente?.id ?? null);

        if (entrada && !entrada.caducado && mismaCaja && typeof entrada.dato.balance === 'number') {
            setBalanceServidor(entrada.dato.balance);
            setOrigenBalance('cacheado');
        } else {
            setOrigenBalance('vacio');
        }
    }

    useEffect(() => {
        if (!user) {
            // Si cierra sesión, limpiamos el estado de caja
            setAbierta(false);
            setCaja(null);
            setBalanceServidor(0);
            setBalanceActualizadoEn(null);
            setOrigenBalance('vacio');
            return;
        }

        refrescarEstado();

        /*
         * Sondeo pasivo: antes el balance solo se pedía al montar, así que un cambio
         * hecho desde otra terminal no llegaba nunca. Se pausa con la pestaña oculta
         * porque no tiene sentido insistir contra una conexión mala en segundo plano.
         */
        let intervalo: number | undefined;

        const arrancarIntervalo = () => {
            if (intervalo) window.clearInterval(intervalo);
            intervalo = window.setInterval(() => {
                if (document.visibilityState === 'visible') refrescarEstado({ notificar: false });
            }, INTERVALO_REFRESCO);
        };

        const alCambiarVisibilidad = () => {
            if (document.visibilityState !== 'visible') return;
            refrescarEstado({ notificar: false });
            arrancarIntervalo();
        };

        const alEnfocar = () => {
            const ahora = Date.now();
            if (ahora - refUltimoFoco.current < THROTTLE_FOCO) return;
            refUltimoFoco.current = ahora;
            refrescarEstado({ notificar: false });
        };

        const alVolverLaRed = () => refrescarEstado({ notificar: false });

        arrancarIntervalo();
        document.addEventListener('visibilitychange', alCambiarVisibilidad);
        window.addEventListener('focus', alEnfocar);
        window.addEventListener('online', alVolverLaRed);
        const bajaCola = suscribirColaPagos(() => setEfectivoPendienteSync(efectivoPendiente()));

        return () => {
            if (intervalo) window.clearInterval(intervalo);
            document.removeEventListener('visibilitychange', alCambiarVisibilidad);
            window.removeEventListener('focus', alEnfocar);
            window.removeEventListener('online', alVolverLaRed);
            bajaCola();
            refAborto.current?.abort();
        };
        // `refrescarEstado` es estable (lee todo de refs), así que los oyentes se
        // instalan una vez por sesión y no hay closures que caduquen.
    }, [user, refrescarEstado]);

    const abrirCaja = async (montoInicial: number) => {
        await api.post('/caja/abrir', { monto_inicial: montoInicial });
        // El balance del turno nuevo lo dice el servidor, no se deduce aquí.
        await refrescarEstado();
    };

    /*
     * Aquí vivía `cerrarCaja()`, que hacía POST /caja/cerrar sin `saldo_fisico`.
     * No la llamaba nadie —CierreCajaModal hace su propia petición con el arqueo— y
     * hoy el backend la rechazaría con un 422.
     */

    // Lo que se muestra incluye los cobros que aún no llegaron al servidor.
    const balance = balanceServidor + efectivoPendienteSync;

    /*
     * Un dato "fresco" deja de serlo por el mero paso del tiempo: si el sondeo dejó de
     * correr (pestaña dormida, equipo suspendido), la cifra sigue en pantalla pero ya
     * no la respalda nada reciente. Se degrada sola en vez de mentir.
     */
    const caducadoPorTiempo = balanceActualizadoEn !== null && Date.now() - balanceActualizadoEn > TTL_FRESCO;
    const origenEfectivo: OrigenDato =
        origenBalance === 'fresco' && caducadoPorTiempo ? 'desactualizado' : origenBalance;

    return (
        <CajaContext.Provider value={{
            caja, abierta, loading, balance, balanceServidor, balanceActualizadoEn,
            origenBalance: origenEfectivo,
            efectivoPendienteSync, visitasActivasCount, cuentasActivasCount, lastUpdate,
            abrirCaja, refrescarEstado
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
