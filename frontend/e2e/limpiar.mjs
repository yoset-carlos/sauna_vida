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

async function entrar() {
    const respuesta = await fetch(`${API}/login`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(CREDENCIALES),
    });

    if (!respuesta.ok) {
        throw new Error(
            `No se pudo autenticar (HTTP ${respuesta.status}). ` +
            '¿Está Laravel en :8000 y existe el usuario qa_admin?'
        );
    }

    return (await respuesta.json()).access_token;
}

function cliente(token) {
    const cabeceras = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
    };

    return {
        get: (ruta) => fetch(`${API}${ruta}`, { headers: cabeceras }).then((r) => r.json()),
        borrar: (ruta) => fetch(`${API}${ruta}`, { method: 'DELETE', headers: cabeceras }),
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
    console.log('      SELECT v.* FROM ventas v LEFT JOIN venta_detalles d ON d.venta_id = v.id');
    console.log('      WHERE d.id IS NULL;');
    console.log('  · sus movimientos de caja:  WHERE venta_id IN (esos ids)');
}

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
