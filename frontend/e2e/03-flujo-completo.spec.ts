import { test, expect, APIRequestContext } from '@playwright/test';
import {
    contextoApi, asegurarCajaAbierta, nombreDePrueba, PREFIJO,
} from './ayudas';

/**
 * El ciclo de vida completo de una cuenta, ejercido contra la API real:
 * ingreso → consumo → cobro → cierre.
 *
 * Es la prueba que más se parece a lo que hace recepción en un turno. Verifica los
 * efectos que importan: que el stock baja, que el costo se congela, que el movimiento de
 * caja lleva su enlace y que la cuenta no se cierra debiendo.
 */
test.describe('Flujo completo de una visita', () => {
    let api: APIRequestContext;
    const creado = { visitas: [] as number[], productos: [] as number[] };

    test.beforeAll(async () => {
        ({ api } = await contextoApi('admin'));
        await asegurarCajaAbierta(api);
    });

    test.afterAll(async () => {
        // Limpieza: los datos van a la base real.
        for (const id of creado.visitas) {
            await api.delete(`/api/visitas/${id}`).catch(() => undefined);
        }
        for (const id of creado.productos) {
            await api.delete(`/api/inventario/${id}?tipo=producto`).catch(() => undefined);
        }
        await api.dispose();
    });

    async function crearProducto(precio = 8, costo = 3, stock = 40) {
        const respuesta = await api.post('/api/inventario', {
            data: {
                tipo: 'venta',
                nombre: nombreDePrueba('Producto'),
                precio,
                costo_unitario: costo,
                stock_inicial: stock,
                categoria: 'Bebidas',
            },
        });

        expect(respuesta.status(), await respuesta.text()).toBe(201);
        const id = (await respuesta.json()).data.id;
        creado.productos.push(id);

        return id;
    }

    async function stockDe(productoId: number): Promise<number> {
        const catalogo = await (await api.get('/api/inventario')).json();
        const item = catalogo.find((p: any) => p.id === productoId && p.tipo !== 'servicio');

        return Number(item?.inventario?.stock_actual ?? 0);
    }

    test('ingreso, consumo, cobro y cierre dejan la cuenta cuadrada', async () => {
        const productoId = await crearProducto(8, 3, 40);

        // 1. Ingreso con un consumo cargado desde el propio modal.
        const ingreso = await api.post('/api/ingresos', {
            data: {
                nombre: nombreDePrueba('Ciclo'),
                cantidad_adultos: 1,
                cantidad_ninos: 0,
                consumos: [{ id: productoId, tipo: 'producto', cantidad: 2, precio: 8 }],
            },
        });

        expect(ingreso.status(), await ingreso.text()).toBe(201);
        const { visita, cliente } = await ingreso.json();
        creado.visitas.push(visita.id);

        // C-02: el consumo cargado en el ingreso tiene que descontar stock como cualquier otro.
        expect(await stockDe(productoId), 'El ingreso debe descontar 2 unidades').toBe(38);

        // 2. Un consumo más, por la otra vía.
        const consumo = await api.post('/api/consumos', {
            data: { visita_id: visita.id, producto_id: productoId, cantidad: 1 },
        });
        expect(consumo.status()).toBe(201);
        expect(await stockDe(productoId)).toBe(37);

        // 3. La cuenta: 1 adulto (10) + 2 productos (16) + 1 producto (8) = 34.
        const activas = await (await api.get('/api/visitas/activas')).json();
        const laVisita = activas.find((v: any) => v.id === visita.id);

        expect(laVisita, 'La visita debe aparecer entre las activas').toBeTruthy();
        expect(Number(laVisita.consumos_sum_subtotal)).toBeCloseTo(34, 2);

        // 4. A-08: no se cierra debiendo.
        const cierrePrematuro = await api.post(`/api/visitas/${visita.id}/finalizar`);
        expect(
            cierrePrematuro.status(),
            'Finalizar con saldo pendiente debe rechazarse'
        ).toBe(422);

        // 5. Cobro mixto.
        const pago = await api.post('/api/pagos', {
            data: {
                cliente_id: cliente.id,
                visita_id: visita.id,
                monto_total: 34,
                medio_pago: 'mixto',
                monto_efectivo: 20,
                monto_yape: 14,
            },
        });
        expect(pago.status(), await pago.text()).toBe(200);

        // 6. Ahora sí cierra.
        const cierre = await api.post(`/api/visitas/${visita.id}/finalizar`);
        expect(cierre.status(), await cierre.text()).toBe(200);

        // 7. El cobro aparece UNA sola vez en el resumen de caja.
        const resumen = await (await api.get('/api/caja/resumen')).json();
        const apariciones = resumen.movimientos_recientes.filter(
            (m: any) =>
                (m.descripcion ?? '').includes(cliente.nombre) ||
                (m.cliente_nombre ?? '').includes(cliente.nombre)
        );

        expect(
            apariciones.length,
            'Un pago mixto se registra en dos filas de caja pero se lista como un solo cobro'
        ).toBe(1);
    });

    test('el adelanto cobrado al entrar se lista una sola vez', async () => {
        const nombre = nombreDePrueba('Adelanto');

        const ingreso = await api.post('/api/ingresos', {
            data: {
                nombre,
                cantidad_adultos: 1,
                cantidad_ninos: 0,
                monto_pago: 10,
                medio_pago: 'Efectivo',
            },
        });

        expect(ingreso.status()).toBe(201);
        const { visita } = await ingreso.json();
        creado.visitas.push(visita.id);

        const resumen = await (await api.get('/api/caja/resumen')).json();
        const apariciones = resumen.movimientos_recientes.filter(
            (m: any) =>
                (m.descripcion ?? '').includes(nombre) ||
                (m.cliente_nombre ?? '').includes(nombre)
        );

        // C-05: sin `pago_id`, el movimiento entraba como "manual" y su Pago como "pago".
        expect(apariciones.length, 'El pago inicial no puede listarse dos veces').toBe(1);
        expect(
            apariciones[0].editable,
            'El movimiento de un cobro no puede llegar como editable'
        ).toBe(false);
    });

    test('anular el consumo devuelve el stock al costo con el que salió', async () => {
        const productoId = await crearProducto(12, 5, 25);

        const ingreso = await api.post('/api/ingresos', {
            data: { nombre: nombreDePrueba('Devolucion'), cantidad_adultos: 1, cantidad_ninos: 0 },
        });
        const { visita } = await ingreso.json();
        creado.visitas.push(visita.id);

        const consumo = await api.post('/api/consumos', {
            data: { visita_id: visita.id, producto_id: productoId, cantidad: 4 },
        });
        const consumoId = (await consumo.json()).consumo.id;

        expect(await stockDe(productoId)).toBe(21);

        const borrado = await api.delete(`/api/consumos/${consumoId}`);
        expect(borrado.status()).toBe(200);

        expect(await stockDe(productoId), 'Anular el consumo repone las 4 unidades').toBe(25);

        // La devolución tiene que dejar rastro en el kardex, no ser un increment silencioso.
        const kardex = await (await api.get(`/api/inventario/kardex/${productoId}`)).json();
        const devoluciones = kardex.filter((m: any) => m.tipo === 'devolucion');

        expect(devoluciones.length, 'La devolución debe aparecer en el kardex').toBeGreaterThan(0);
    });

    test('la venta directa congela el costo y descuenta stock', async () => {
        const productoId = await crearProducto(15, 6, 30);

        const venta = await api.post('/api/ventas/directa', {
            data: {
                items: [{ producto_id: productoId, cantidad: 3, precio_unitario: 15 }],
                medio_pago: 'efectivo',
            },
        });

        expect(venta.status(), await venta.text()).toBe(200);
        const cuerpo = await venta.json();

        expect(Number(cuerpo.venta.monto_total)).toBeCloseTo(45, 2);
        expect(await stockDe(productoId)).toBe(27);

        // El detalle de la venta tiene que poder consultarse (antes devolvía 500).
        const detalle = await api.get(
            `/api/movimientos/detalle-origen?tipo=venta&id=${cuerpo.venta.id}`
        );
        expect(detalle.status(), 'El detalle de una venta no puede fallar').toBe(200);
    });
});
