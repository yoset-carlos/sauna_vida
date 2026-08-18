import { test, expect } from '@playwright/test';
import {
    iniciarSesion, abrirPestana, USUARIOS, API,
    capturarErroresDeConsola, capturarRespuestas5xx,
} from './ayudas';

/**
 * Acceso, sesión y visibilidad por rol.
 *
 * Lo que se comprueba aquí no lo ve PHPUnit: que el formulario funciona, que el
 * interceptor de axios redirige al login cuando el token deja de valer, y que la pestaña
 * Usuarios solo aparece para un administrador.
 */
test.describe('Acceso', () => {
    test('el login rechaza credenciales incorrectas sin dejar entrar', async ({ page }) => {
        await page.goto('/login');

        await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
        await page.getByPlaceholder('Ingrese su contraseña').fill('clave-que-no-es');
        await page.locator('button[type="submit"]').first().click();

        await page.waitForTimeout(1500);
        await expect(page).toHaveURL(/\/login/);
    });

    test('un administrador entra y ve el panel', async ({ page }) => {
        const errores = capturarErroresDeConsola(page);
        const fallos5xx = capturarRespuestas5xx(page);

        await iniciarSesion(page, 'admin');

        await expect(page).toHaveURL(/\/dashboard/);
        await expect(page.getByRole('button', { name: /Clientes/i }).first()).toBeVisible();

        expect(fallos5xx, 'El panel no debe recibir ningún 5xx').toEqual([]);
        expect(errores, 'La consola no debe tener errores al cargar el panel').toEqual([]);
    });

    test('el administrador ve la pestaña Usuarios', async ({ page }) => {
        await iniciarSesion(page, 'admin');

        await expect(page.getByRole('button', { name: /Usuarios/i }).first()).toBeVisible();
    });

    test('la recepcionista NO ve la pestaña Usuarios', async ({ page }) => {
        await iniciarSesion(page, 'recepcion');

        await expect(page.getByRole('button', { name: /^Usuarios$/i })).toHaveCount(0);
    });

    /**
     * A-01: ocultar la pestaña no es una restricción. Lo que importa es que el endpoint
     * responda 403, y eso se comprueba llamándolo desde el propio navegador con la sesión
     * de recepción.
     */
    test('la recepcionista tampoco alcanza el endpoint de usuarios', async ({ page }) => {
        await iniciarSesion(page, 'recepcion');

        const estado = await page.evaluate(async (api) => {
            const r = await fetch(`${api}/users`, {
                headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('token')}`,
                },
            });
            return r.status;
        }, API);

        expect(estado, 'GET /users debe responder 403 a una recepcionista').toBe(403);
    });

    test('la recepcionista no alcanza el reporte de ganancias', async ({ page }) => {
        await iniciarSesion(page, 'recepcion');

        const estado = await page.evaluate(async (api) => {
            const r = await fetch(`${api}/reportes/ganancias`, {
                headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('token')}`,
                },
            });
            return r.status;
        }, API);

        expect(estado).toBe(403);
    });

    /**
     * El interceptor de axios distingue un 401 (token inválido → fuera) de un fallo de
     * red (sin conexión → seguir con el caché). Aquí se prueba el primero.
     */
    test('un token inválido devuelve al login', async ({ page }) => {
        await iniciarSesion(page, 'admin');

        await page.evaluate(() => localStorage.setItem('token', 'token-invalido'));
        await page.reload();

        await page.waitForURL(/\/login/, { timeout: 15_000 });
        await expect(page).toHaveURL(/\/login/);
    });

    /** A-02: la ruta abierta que borraba movimientos de caja ya no existe. */
    test('no hay una ruta pública que borre movimientos de caja', async ({ request }) => {
        const respuesta = await request.get(`${API}/fix-caja`, {
            headers: { Accept: 'application/json' },
        });

        expect(
            respuesta.status(),
            'GET /fix-caja debe haber desaparecido: ejecutaba un DELETE sin autenticación'
        ).toBe(404);
    });
});
