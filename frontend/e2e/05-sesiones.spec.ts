import { test, expect, request as peticiones, APIRequestContext } from '@playwright/test';
test.use({ baseURL: 'https://localhost:8443', ignoreHTTPSErrors: true });
const origen = 'https://localhost:8443';
async function csrf(api: APIRequestContext) { await api.get('/api/csrf-cookie'); const estado = await api.storageState(); return decodeURIComponent(estado.cookies.find(c => c.name === 'XSRF-TOKEN')!.value); }
async function contexto() { return peticiones.newContext({ baseURL: origen, ignoreHTTPSErrors: true, extraHTTPHeaders: { Accept: 'application/json' } }); }
async function entrar(api: APIRequestContext, usuario = 'qa_admin') { const token = await csrf(api); return api.post('/api/login', { headers: { 'X-XSRF-TOKEN': token }, data: { username: usuario, password: 'QaPrueba2026!' } }); }
test('cookies HTTPS y CSRF real; login sin Bearer', async () => {
    const api = await contexto();
    try {
        const fallo = await api.post('/api/login', { data: { username: 'qa_admin', password: 'QaPrueba2026!' } });
        expect(fallo.status()).toBe(419);
        const login = await entrar(api);
        expect(login.status()).toBe(200);
        expect((await login.json()).access_token).toBeUndefined();
        const estado = await api.storageState();
        const cookie = estado.cookies.find(c => c.name === 'saunavida_e2e_session')!;
        expect(cookie.httpOnly).toBe(true);
        expect(cookie.secure).toBe(true);
        expect(cookie.sameSite).toBe('Lax');
        expect(cookie.path).toBe('/');
        expect((await api.get('/api/user')).status()).toBe(200);
        expect((await api.post('/api/sesion/renovar', { data: { password: 'QaPrueba2026!' } })).status()).toBe(419);
    }
    finally {
        await api.dispose();
    }
});
test('sesión nueva revoca la anterior; clave incorrecta conserva sesión vigente', async () => {
    const uno = await contexto(), dos = await contexto();
    try {
        expect((await entrar(uno)).status()).toBe(200);
        expect((await entrar(dos)).status()).toBe(200);
        expect((await uno.get('/api/user')).status()).toBe(401);
        expect((await dos.get('/api/user')).status()).toBe(200);
        const token = await csrf(uno);
        expect((await uno.post('/api/login', { headers: { 'X-XSRF-TOKEN': token }, data: { username: 'qa_admin', password: 'incorrecta' } })).status()).toBe(422);
        expect((await dos.get('/api/user')).status()).toBe(200);
    }
    finally {
        await uno.dispose();
        await dos.dispose();
    }
});
test('navegador conserva sesión tras recarga, bloquea red y no persiste identidad', async ({ page, context }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page).toHaveURL(/dashboard/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('saunavida_cached_user'))).toBeNull();
    await page.reload();
    await expect(page.getByRole('button', { name: /Clientes/i }).first()).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText('Se necesita conexión al servidor', { exact: true })).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText('Se necesita conexión al servidor', { exact: true })).toBeHidden();
});
test('sin permisos no se revocan sesiones ajenas y Bearer no sustituye cookies', async () => {
    const api = await contexto(), anonimo = await contexto();
    try {
        await entrar(api, 'qa_recep');
        const token = await csrf(api);
        expect((await api.post('/api/usuarios/1/cerrar-sesion', { headers: { 'X-XSRF-TOKEN': token } })).status()).toBe(403);
        expect((await anonimo.get('/api/user', { headers: { Authorization: 'Bearer ficticio' } })).status()).toBe(401);
    }
    finally {
        await api.dispose();
        await anonimo.dispose();
    }
});
test('vencimiento conserva el formulario de cobro y no reenvía pagos', async ({ page }) => {
    const visita = { id: 987654321, cliente: { id: 987654321, nombre: 'QA-E2E Borrador ficticio', dni: '' }, llaves: [], estado: 'activo', fecha_entrada: new Date().toISOString(), cantidad_adultos: 1, cantidad_ninos: 0, consumos_sum_subtotal: 10, pagos_sum_monto_total: 0 };
    await page.route('**/api/visitas/activas', r => r.fulfill({ json: [visita] }));
    await page.route('**/api/visitas/987654321/consumos', r => r.fulfill({ json: [{ id: 1, descripcion: 'Prueba', cantidad: 1, precio_unitario: '10', subtotal: '10' }] }));
    await page.route('**/api/visitas/987654321/alquileres/activos', r => r.fulfill({ json: [] }));
    let primerLogin = true;
    let pagos = 0;
    page.on('request', r => {
        if (r.url().endsWith('/api/pagos') && r.method() === 'POST')
            pagos++;
    });
    await page.route('**/api/login', async (r) => {
        const respuesta = await r.fetch();
        const datos = await respuesta.json();
        if (primerLogin && respuesta.ok()) {
            primerLogin = false;
            datos.sesion.servidor_ahora = new Date().toISOString();
            datos.sesion.vence_en = new Date(Date.now() + 9000).toISOString();
        }
        await r.fulfill({ response: respuesta, json: datos });
    });
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page).toHaveURL(/dashboard/);
    await page.getByRole('button', { name: 'Clientes', exact: false }).first().click();
    await page.getByRole('button', { name: 'COBRAR', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Liquidar Cuenta' })).toBeVisible();
    const importe = page.getByPlaceholder('0.00').last();
    await importe.fill('25.50');
    await expect(page.getByText('Vuelve a verificar tu sesión', { exact: true })).toBeVisible({ timeout: 15000 });
    await page.getByLabel('Contraseña', { exact: true }).fill('QaPrueba2026!');
    await page.getByRole('button', { name: 'Verificar contraseña', exact: true }).click();
    await expect(page.getByText('Vuelve a verificar tu sesión', { exact: true })).toBeHidden();
    await expect(importe).toHaveValue('25.50');
    expect(pagos).toBe(0);
});
test('aviso permite continuar y renovación exige contraseña', async ({ page }) => {
    await page.route('**/api/login', async (r) => {
        const respuesta = await r.fetch();
        const datos = await respuesta.json();
        if (respuesta.ok()) {
            datos.sesion.servidor_ahora = new Date().toISOString();
            datos.sesion.vence_en = new Date(Date.now() + 5 * 60000).toISOString();
        }
        await r.fulfill({ response: respuesta, json: datos });
    });
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page).toHaveURL(/dashboard/);
    await page.getByRole('button', { name: 'Tu sesión está por vencer. Renovar', exact: true }).click();
    await page.getByLabel('Contraseña para renovar').fill('incorrecta');
    await page.getByRole('button', { name: 'Renovar sesión', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('incorrecta');
    await page.getByLabel('Contraseña para renovar').fill('QaPrueba2026!');
    await page.getByRole('button', { name: 'Renovar sesión', exact: true }).click();
    await expect(page.getByLabel('Contraseña para renovar')).toBeHidden();
});
test('cambio de trabajador entre pestañas descarta datos anteriores', async ({ page, context }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page).toHaveURL(/dashboard/);
    await page.getByRole('button', { name: 'Clientes', exact: false }).first().click();
    await page.getByPlaceholder('Buscar por nombre o N.° de llave...').fill('BORRADOR ANTERIOR');
    const otra = await context.newPage();
    await otra.goto('/dashboard');
    await otra.getByRole('button', { name: 'Cerrar sesión', exact: true }).first().click();
    await expect(otra).toHaveURL(/login/);
    await expect(otra.getByRole('heading', { name: 'Iniciar sesión', exact: true })).toBeVisible();
    await otra.getByPlaceholder('Ingrese su usuario').fill('qa_recep');
    await otra.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await otra.locator('button[type=submit]').first().click();
    await expect(otra).toHaveURL(/dashboard/);
    await expect(page).toHaveURL(/dashboard/);
    await page.getByRole('button', { name: 'Clientes', exact: false }).first().click();
    await expect(page.getByPlaceholder('Buscar por nombre o N.° de llave...')).toHaveValue('');
    await otra.close();
});
test('cierre sin respuesta bloquea y exige confirmar el servidor', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page).toHaveURL(/dashboard/);
    await page.route('**/api/logout', r => r.abort(), { times: 1 });
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).first().click();
    await expect(page.getByText('Cierre pendiente', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(page.getByText('Cierre pendiente', { exact: true })).toBeHidden();
    await expect(page.getByPlaceholder('Ingrese su usuario')).toBeEditable();
});
test('ticket elimina HTML ejecutable sin perder el texto de impresión', async ({ page }) => {
    const visita = { id: 987654321, cliente: { id: 987654321, nombre: 'QA-E2E <img src=x onerror="window.top.inyeccion=true">', dni: '' }, llaves: [], estado: 'activo', fecha_entrada: new Date().toISOString(), cantidad_adultos: 1, cantidad_ninos: 0, consumos_sum_subtotal: 10, pagos_sum_monto_total: 0 };
    await page.route('**/api/visitas/activas', r => r.fulfill({ json: [visita] }));
    await page.route('**/api/visitas/987654321/consumos', r => r.fulfill({ json: [{ id: 1, producto: { nombre: 'Producto ficticio' }, cantidad: 1, precio_unitario: '10', subtotal: '10' }] }));
    await page.route('**/api/visitas/987654321/alquileres/activos', r => r.fulfill({ json: [] }));
    await page.route('**/api/pagos', r => r.fulfill({ json: { pago: { id: 'ficticio', monto_total: 10, medio_pago: 'efectivo', created_at: new Date().toISOString() } } }));
    await page.route('**/api/visitas/987654321/finalizar', r => r.fulfill({ json: { message: 'Ficticio' } }));
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page).toHaveURL(/dashboard/);
    await page.getByRole('button', { name: 'Clientes', exact: false }).first().click();
    await page.getByRole('button', { name: 'COBRAR', exact: true }).click();
    await page.getByPlaceholder('0.00').last().fill('20');
    await page.locator('button[form="cobro-form"]').click();
    await page.getByRole('button', { name: 'Imprimir Ticket', exact: false }).click();
    const iframe = page.frameLocator('iframe').first();
    await expect(iframe.locator('body')).toContainText('Producto ficticio');
    await expect(iframe.locator('script,img,iframe')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).inyeccion)).toBeUndefined();
});
test('cierre remoto y logout conservan caja y visitas compartidas', async () => {
    const admin = await contexto(), recepcion = await contexto();
    try {
        await entrar(admin);
        await entrar(recepcion, 'qa_recep');
        const usuario = await (await recepcion.get('/api/user')).json();
        const cajaAntes = await (await recepcion.get('/api/caja/estado')).json();
        const visitasAntes = await (await recepcion.get('/api/visitas/activas')).json();
        const token = await csrf(admin);
        expect((await admin.post(`/api/usuarios/${usuario.user.id}/cerrar-sesion`, { headers: { 'X-XSRF-TOKEN': token } })).status()).toBe(200);
        expect((await recepcion.get('/api/user')).status()).toBe(401);
        expect((await entrar(recepcion, 'qa_recep')).status()).toBe(200);
        const csrfAdmin = await csrf(admin);
        expect((await admin.post('/api/logout', { headers: { 'X-XSRF-TOKEN': csrfAdmin } })).status()).toBe(200);
        const cajaDespues = await (await recepcion.get('/api/caja/estado')).json();
        const visitasDespues = await (await recepcion.get('/api/visitas/activas')).json();
        expect(cajaDespues.caja?.id).toBe(cajaAntes.caja?.id);
        expect(cajaDespues.abierta).toBe(cajaAntes.abierta);
        expect(visitasDespues.map((v: any) => v.id)).toEqual(visitasAntes.map((v: any) => v.id));
    }
    finally {
        await admin.dispose();
        await recepcion.dispose();
    }
});
test('cola antigua se conserva y no se reenvía al iniciar sesión', async ({ page }) => {
    const pendiente = { id: 'ficticio-pendiente', cliente_id: 987654321, visita_id: 987654321, monto_total: 10, medio_pago: 'efectivo', cliente_nombre: 'QA-E2E Pendiente ficticio', fecha: new Date().toISOString() };
    await page.addInitScript(p => localStorage.setItem('pending_payments', JSON.stringify([p])), pendiente);
    let pagos = 0;
    page.on('request', r => {
        if (r.url().endsWith('/api/pagos') && r.method() === 'POST')
            pagos++;
    });
    await page.goto('/login');
    await page.getByPlaceholder('Ingrese su usuario').fill('qa_admin');
    await page.getByPlaceholder('Ingrese su contraseña').fill('QaPrueba2026!');
    await page.locator('button[type=submit]').first().click();
    await expect(page.getByText('Pagos anteriores pendientes de conciliación', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pending_payments')!))).toEqual([pendiente]);
    expect(pagos).toBe(0);
});
