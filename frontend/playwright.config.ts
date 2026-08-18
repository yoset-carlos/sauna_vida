import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas E2E de Sauna Vida.
 *
 * Corren contra la aplicación real (Vite en :5173 hablando con Laravel en :8000) y
 * contra la base `saunavida`, no contra una copia. Todo lo que crean lleva el prefijo
 * QA-E2E para poder localizarlo y borrarlo; ver e2e/README.md.
 *
 * Un solo worker a propósito: varias pestañas cobrando a la vez sobre la misma caja
 * abierta producirían resultados que dependen del orden.
 */
export default defineConfig({
    testDir: './e2e',
    // Sin paralelismo: comparten la misma caja y las mismas llaves.
    fullyParallel: false,
    workers: 1,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    timeout: 45_000,
    expect: { timeout: 10_000 },

    use: {
        // Vite salta de puerto si 5173 está ocupado (5174, 5175, 5176…). Si el tuyo no
        // está en 5173, míralo en la salida de `npm run dev` y pásalo por E2E_BASE_URL:
        //   E2E_BASE_URL=http://localhost:5176 npm run test:e2e
        baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'off',
        locale: 'es-PE',
        timezoneId: 'America/Lima',
    },

    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ],

    /**
     * Vite se levanta solo si no está ya corriendo, salvo que ya le hayas indicado una
     * URL con E2E_BASE_URL (ahí se asume que tú lo tienes en marcha).
     *
     * Laravel NO se arranca desde aquí a propósito: `php artisan serve` necesita la base
     * y el .env correctos, y levantarlo automáticamente escondería un problema de entorno
     * detrás de un fallo de prueba.
     */
    webServer: process.env.E2E_BASE_URL
        ? undefined
        : {
            command: 'npm run dev',
            url: 'http://localhost:5173',
            reuseExistingServer: true,
            timeout: 60_000,
        },
});
