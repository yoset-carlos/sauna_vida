/**
 * Borra los datos que dejan las pruebas E2E.
 *
 * Corren contra la base real `saunavida`, así que todo lo que crean lleva el prefijo
 * QA-E2E en el nombre. Este script los localiza por ese prefijo y los retira usando la
 * propia API: nada de SQL a mano, para que el borrado pase por las mismas reglas que
 * cualquier otra anulación (devolver stock por el kardex, liberar llaves).
 *
 * Uso:  npm run e2e:limpiar
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:8000/api';
const PREFIJO = 'QA-E2E';

const CREDENCIALES = { username: 'qa_admin', password: 'QaPrueba2026!' };

let contexto;
async function entrar() {
    const url = new URL(API);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('La limpieza QA solo está permitida contra el servidor local.');
    const { request } = await import('@playwright/test');
    contexto = await request.newContext({ extraHTTPHeaders: { Accept: 'application/json' } });
    await contexto.get(`${API}/csrf-cookie`);
    const csrf = () => contexto.storageState().then(estado => decodeURIComponent(estado.cookies.find(c => c.name === 'XSRF-TOKEN').value));
    const respuesta = await contexto.post(`${API}/login`, { headers: { 'X-XSRF-TOKEN': await csrf() }, data: CREDENCIALES });
    if (!respuesta.ok()) throw new Error('No se pudo autenticar la limpieza QA: HTTP '+respuesta.status());
    return { contexto, csrf };
}

function cliente({ contexto, csrf }) {
    return {
        get: async ruta => { const r = await contexto.get(`${API}${ruta}`); if (!r.ok()) throw new Error('Consulta QA falló: HTTP '+r.status()); return r.json(); },
        borrar: async ruta => { const r = await contexto.delete(`${API}${ruta}`, { headers: { 'X-XSRF-TOKEN': await csrf() } }); return { ok: r.ok() }; },
    };
}

const esDePrueba = (texto) => (texto ?? '').startsWith(PREFIJO);

async function main() {
    const api = cliente(await entrar());
    let visitas = 0;
    let productos = 0;

    // 1. Visitas activas de clientes de prueba. Borrarlas devuelve stock y libera llaves.
    for (const visita of await api.get('/visitas/activas')) {
        if (!esDePrueba(visita.cliente?.nombre)) continue;
        await api.borrar(`/visitas/${visita.id}`);
        visitas++;
    }

    // 2. Visitas ya finalizadas (las últimas 50 que devuelve el endpoint).
    for (const visita of await api.get('/visitas/finalizadas')) {
        if (!esDePrueba(visita.cliente?.nombre)) continue;
        await api.borrar(`/visitas/${visita.id}`);
        visitas++;
    }

    // 3. Productos y servicios de prueba, ya sin consumos que los referencien.
    //    Borrarlos arrastra sus venta_detalles, dejando huérfanas las ventas de prueba.
    for (const item of await api.get('/inventario')) {
        if (!esDePrueba(item.nombre)) continue;
        const tipo = item.tipo === 'servicio' ? 'servicio' : 'producto';
        await api.borrar(`/inventario/${item.id}?tipo=${tipo}`);
        productos++;
    }

    // 4. Clientes de prueba que quedaron sin visitas.
    //    Un ingreso sin DNI crea un cliente nuevo cada vez, así que se acumulan.
    let clientes = 0;
    const listado = await api.get('/clientes');
    const filas = Array.isArray(listado) ? listado : (listado.data ?? []);

    for (const cliente of filas) {
        if (!esDePrueba(cliente.nombre)) continue;
        if ((cliente.visitas_count ?? 0) > 0) continue;
        const r = await api.borrar(`/clientes/${cliente.id}`);
        if (r.ok) clientes++;
    }

    console.log(
        `Limpieza terminada: ${visitas} visita(s), ${productos} ítem(s) de catálogo, ` +
        `${clientes} cliente(s).`
    );
    console.log('');
    console.log('Lo que este script NO puede resolver por la API, revísalo a mano:');
    console.log('  · ventas de prueba que quedaron sin detalles al borrar sus productos:');
    console.log('      revisar exclusivamente IDs identificados de esta ejecución; no borrar por ausencia de detalles.');

    console.log('  · conservar movimientos históricos; cualquier reparación requiere revisión específica.');
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
}).finally(() => contexto?.dispose());
