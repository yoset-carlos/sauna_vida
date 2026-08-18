import { test, expect } from '@playwright/test';
import {
    iniciarSesion, abrirPestana, capturarErroresDeConsola, capturarRespuestas5xx,
} from './ayudas';

/**
 * Recorrido por todas las pestañas del dashboard.
 *
 * El objetivo no es comprobar el contenido —eso es trabajo de las pruebas de flujo— sino
 * que ninguna pantalla revienta al abrirse. Es la red que habría cazado los ocho
 * endpoints que devolvían 500.
 */
test.describe('Navegación', () => {
    const PESTANAS = ['Dashboard', 'Clientes', 'Inventario', 'Reportes', 'Cajas', 'Usuarios', 'Ajustes'];

    for (const pestana of PESTANAS) {
        test(`la pestaña ${pestana} abre sin errores`, async ({ page }) => {
            const errores = capturarErroresDeConsola(page);
            const fallos5xx = capturarRespuestas5xx(page);

            await iniciarSesion(page, 'admin');
            await abrirPestana(page, pestana);

            // Margen para que terminen las peticiones que dispara la pestaña.
            await page.waitForTimeout(2500);

            expect(fallos5xx, `${pestana} recibió respuestas 5xx`).toEqual([]);
            expect(errores, `${pestana} dejó errores en consola`).toEqual([]);
        });
    }

    /**
     * Recorrido completo en una sola sesión: cambiar de pestaña ida y vuelta destapa
     * fugas y peticiones duplicadas que no aparecen al abrir cada una por separado.
     */
    test('el recorrido completo no acumula errores', async ({ page }) => {
        const errores = capturarErroresDeConsola(page);
        const fallos5xx = capturarRespuestas5xx(page);

        await iniciarSesion(page, 'admin');

        for (const pestana of PESTANAS) {
            await abrirPestana(page, pestana);
            await page.waitForTimeout(1200);
        }

        // Y de vuelta al principio.
        await abrirPestana(page, 'Dashboard');
        await page.waitForTimeout(1500);

        expect(fallos5xx).toEqual([]);
        expect(errores).toEqual([]);
    });

    /*
     * Aquí había una prueba dedicada a la pestaña Cajas. Se retiró por dos razones:
     *
     *  · Era redundante: «la pestaña Cajas abre sin errores», de la tabla de arriba, ya
     *    comprueba lo mismo (que carga y no devuelve 5xx ni errores de consola).
     *  · Resultaba intermitente. Al ir la última, arrastraba la cola de peticiones de
     *    todo el barrido anterior, y `php artisan serve` es monohilo: pasaba aislada en
     *    10 s y se agotaba a los 60 s dentro de la suite. Una prueba que falla por el
     *    servidor de desarrollo y no por el código enseña a ignorar los fallos.
     *
     * El rendimiento de `/caja/historial` —reescrito con agregados para no disparar
     * ~2700 consultas— lo cubre CajaTest::test_el_historial_responde_con_pocas_consultas,
     * que puede contar consultas y aquí no.
     */
});
