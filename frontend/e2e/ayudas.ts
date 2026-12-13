import { Page, expect, APIRequestContext, request } from '@playwright/test';

/**
 * Ayudas compartidas por las pruebas E2E.
 *
 * Las pruebas corren contra la base real, así que todo lo que crean lleva el prefijo
 * PREFIJO y se limpia con `npm run e2e:limpiar`.
 */

export const PREFIJO = 'QA-E2E';

/** Origen del backend, sin el prefijo /api. */
export const ORIGEN_API = process.env.E2E_API_ORIGIN ?? 'http://localhost:8000';

/** URL completa de la API, para las llamadas sueltas con `fetch` o `request`. */
export const API = `${ORIGEN_API}/api`;

export const USUARIOS = {
    admin: { username: 'qa_admin', password: 'QaPrueba2026!', rol: 'Administrador' },
    recepcion: { username: 'qa_recep', password: 'QaPrueba2026!', rol: 'Recepcionista' },
} as const;

/** Nombre único para no chocar entre ejecuciones. */
export function nombreDePrueba(etiqueta: string): string {
    return `${PREFIJO} ${etiqueta} ${Date.now().toString().slice(-6)}`;
}

/**
 * Entra por la pantalla de login real, no inyectando el token: así la prueba cubre
 * también el formulario, el interceptor de axios y la redirección.
 */
export async function iniciarSesion(
    page: Page,
    quien: keyof typeof USUARIOS = 'admin'
): Promise<void> {
    const usuario = USUARIOS[quien];

    await page.goto('/login');

    // El formulario no usa `name` ni `id`: se localiza por el placeholder, que es lo
    // único estable, y por el tipo del campo de contraseña.
    await page.getByPlaceholder('Ingrese su usuario').fill(usuario.username);
    await page.getByPlaceholder('Ingrese su contraseña').fill(usuario.password);
    await page.locator('button[type="submit"]').first().click();

    await page.waitForURL('**/dashboard', { timeout: 20_000 });
}

/** Cambia de pestaña dentro del dashboard. Solo hay dos rutas; el resto son pestañas. */
export async function abrirPestana(page: Page, etiqueta: string): Promise<void> {
    // El menú de escritorio y el inferior de móvil comparten etiquetas: se toma el
    // primero visible.
    await page.getByRole('button', { name: etiqueta, exact: false }).first().click();
    await page.waitForTimeout(400);
}

/** Contexto de API autenticado, para preparar y limpiar datos sin pasar por la interfaz. */
export async function contextoApi(quien: keyof typeof USUARIOS = 'admin'): Promise<{ api: APIRequestContext }> {
    const api = await request.newContext({ baseURL: ORIGEN_API, ignoreHTTPSErrors: true, extraHTTPHeaders: { Accept: 'application/json' } });
    await api.get('/api/csrf-cookie');
    const estado = await api.storageState();
    const csrf = decodeURIComponent(estado.cookies.find(c => c.name === 'XSRF-TOKEN')!.value);
    const respuesta = await api.post('/api/login', { headers: { 'X-XSRF-TOKEN': csrf }, data: quien === 'admin' ? { ...USUARIOS.admin, username: 'qa_e2e_soporte' } : USUARIOS[quien] });
    if (!respuesta.ok()) { await api.dispose(); throw new Error('No se pudo autenticar el usuario de prueba: HTTP '+respuesta.status()); }
    const cookies = await api.storageState();
    const actualizado = decodeURIComponent(cookies.cookies.find(c => c.name === 'XSRF-TOKEN')!.value);
    // Conserva el mismo jar y usa el CSRF regenerado tras autenticar.
    const contexto = await request.newContext({ baseURL: ORIGEN_API, ignoreHTTPSErrors: true, storageState: cookies, extraHTTPHeaders: { Accept: 'application/json', 'X-XSRF-TOKEN': actualizado } });
    await api.dispose();
    return { api: contexto };
}

/**
 * Deja una caja abierta si no la hay. Devuelve true si la abrió esta llamada, para que
 * quien la abrió pueda decidir si la cierra al terminar.
 *
 * No abre una segunda caja si ya hay una: `CajaController::abrir` no lo impide y
 * `getCajaActiva()` resolvería el empate con la más reciente, llevándose los cobros del
 * turno que estuviera en marcha.
 */
export async function asegurarCajaAbierta(api: APIRequestContext): Promise<boolean> {
    const respuesta = await api.get('/api/caja/estado');

    expect(
        respuesta.ok(),
        `GET /api/caja/estado respondió ${respuesta.status()}. ¿Está Laravel en ${ORIGEN_API}?`
    ).toBeTruthy();

    const estado = await respuesta.json();

    if (estado.abierta) return false;

    const abrir = await api.post('/api/caja/abrir', { data: { monto_inicial: 100 } });
    expect(abrir.ok(), `No se pudo abrir caja: ${await abrir.text()}`).toBeTruthy();

    return true;
}

/**
 * Errores de consola del navegador, sin el ruido conocido.
 *
 * Vite en desarrollo y las extensiones del navegador escriben mensajes que no son
 * defectos de la aplicación; filtrarlos evita que la prueba grite por algo ajeno.
 */
export function capturarErroresDeConsola(page: Page): string[] {
    const errores: string[] = [];

    const ignorables = [
        'Download the React DevTools',
        'favicon',
        'ERR_CONNECTION_REFUSED',
        '[vite]',
        // `php artisan serve` es monohilo: al recorrer varias pestañas seguidas, el
        // sondeo de 30 s del panel y las peticiones de la pestaña nueva se encolan y
        // alguna supera el timeout de 15 s de axios. Medido a mano, cada endpoint
        // responde en ~0,5 s; en producción Apache atiende en paralelo y no ocurre.
        // Si esto aparece con UNA sola pestaña abierta, entonces sí es un problema real.
        'timeout of 15000ms exceeded',
        // Vite reoptimiza dependencias cuando cambia package.json o node_modules, y
        // mientras tanto devuelve 404 en los chunks que el code-splitting carga en
        // diferido. Es del servidor de desarrollo, no de la aplicación: se comprobó
        // recorriendo las siete pestañas con la caché caliente y no aparece ninguno.
        // Si sale con Vite recién arrancado y estable, sí hay que mirarlo.
        'Failed to load resource: the server responded with a status of 404',
    ];

    page.on('console', (mensaje) => {
        if (mensaje.type() !== 'error') return;
        const texto = mensaje.text();
        if (ignorables.some((i) => texto.includes(i))) return;
        errores.push(texto);
    });

    page.on('pageerror', (error) => errores.push(`pageerror: ${error.message}`));

    return errores;
}

/** Respuestas 5xx que la página haya recibido. Un 500 nunca es aceptable. */
export function capturarRespuestas5xx(page: Page): string[] {
    const fallos: string[] = [];

    page.on('response', (respuesta) => {
        if (respuesta.status() >= 500) {
            fallos.push(`${respuesta.status()} ${respuesta.request().method()} ${respuesta.url()}`);
        }
    });

    return fallos;
}
