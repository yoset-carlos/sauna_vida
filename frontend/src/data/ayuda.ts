/**
 * Contenido del centro de ayuda.
 *
 * Estatico y versionado en git por la misma razon que las novedades: tiene que poder
 * leerse con el internet caido, que es justo cuando mas falta hace la seccion de
 * contingencia.
 *
 * Se escribe para quien esta parado en el mostrador con un cliente esperando: pasos
 * cortos, en el orden en que se hacen, sin explicar como funciona por dentro.
 */

export interface GuiaAyuda {
    id: string;
    titulo: string;
    /** Frases por las que alguien buscaria esta guia sin conocer su titulo exacto. */
    busqueda?: string[];
    pasos: string[];
    nota?: string;
    imagen?: string;
    soloAdmin?: boolean;
}

export interface SeccionAyuda {
    id: string;
    titulo: string;
    guias: GuiaAyuda[];
}

export const SECCIONES_AYUDA: SeccionAyuda[] = [
    {
        id: 'caja',
        titulo: 'Caja del día',
        guias: [
            {
                id: 'abrir-caja',
                titulo: 'Abrir la caja al empezar el turno',
                busqueda: ['apertura', 'empezar el dia', 'monto inicial', 'sencillo'],
                pasos: [
                    'Al entrar, si la caja está cerrada el sistema no deja hacer nada más hasta abrirla.',
                    'Cuenta el dinero con el que arrancas el turno.',
                    'Escribe ese monto en el recuadro y confirma.',
                    'Desde ese momento todo lo que cobres y todo lo que gastes queda dentro de este turno.',
                ],
                nota: 'Si el monto inicial está mal, al cerrar va a salir una diferencia que no existe. Cuenta antes de escribir.',
            },
            {
                id: 'registrar-gasto',
                titulo: 'Registrar un gasto',
                busqueda: ['egreso', 'salida de dinero', 'pagar', 'compra chica'],
                pasos: [
                    'Pulsa el botón de gasto (o la tecla F4).',
                    'Escribe el monto y una descripción clara: quien lea el reporte mañana no estuvo aquí hoy.',
                    'Elige si salió en efectivo o por Yape.',
                    'Confirma. El gasto se descuenta del saldo del turno al instante.',
                ],
                nota: 'Si el gasto fue mercadería para vender, no lo anotes aquí: regístralo en Inventario → Compras marcando "pagado con dinero de caja". Así el sistema sabe que ese dinero se convirtió en stock.',
            },
            {
                id: 'cerrar-caja',
                titulo: 'Cerrar la caja y entender la diferencia',
                busqueda: ['cierre', 'arqueo', 'cuadrar', 'sobra', 'falta'],
                pasos: [
                    'Cuenta el efectivo que hay físicamente en la caja.',
                    'Abre el cierre de caja y escribe ese monto contado.',
                    'El sistema compara lo contado con lo que debería haber y muestra la diferencia.',
                    'Si hay diferencia, escríbela en las observaciones antes de confirmar.',
                ],
                nota: 'La diferencia solo mira el efectivo. Lo cobrado por Yape no está en la caja física, así que no debe sumarse al conteo.',
            },
        ],
    },
    {
        id: 'clientes',
        titulo: 'Clientes y visitas',
        guias: [
            {
                id: 'nuevo-ingreso',
                titulo: 'Registrar el ingreso de un cliente',
                busqueda: ['entrada', 'llave', 'casillero', 'adulto', 'niño', 'dni'],
                pasos: [
                    'Pulsa Nuevo ingreso (o la tecla F3).',
                    'Escribe el DNI. Si el cliente ya vino antes, sus datos aparecen solos; si no, el sistema los busca.',
                    'Indica cuántos adultos y cuántos niños entran.',
                    'Asigna las llaves de casillero que se lleva.',
                    'Confirma: se abre su cuenta y ya puedes cargarle consumos.',
                ],
            },
            {
                id: 'cargar-consumo',
                titulo: 'Cargar un consumo a la cuenta',
                busqueda: ['agregar producto', 'bebida', 'comanda', 'cuenta'],
                pasos: [
                    'Busca la visita activa del cliente y entra a sus consumos.',
                    'Elige el producto o el servicio y la cantidad.',
                    'Si el producto se prepara en cocina, queda como pendiente hasta que se marque como entregado.',
                    'El stock se descuenta solo al cargarlo.',
                ],
                nota: 'Si te equivocaste, elimina el consumo: el sistema devuelve las unidades al stock automáticamente.',
            },
            {
                id: 'cobrar',
                titulo: 'Cobrar la cuenta y cerrar la visita',
                busqueda: ['pago', 'yape', 'efectivo', 'mixto', 'salida'],
                pasos: [
                    'Abre el cobro de la visita. Verás el total con todo lo consumido.',
                    'Antes de cobrar hay que devolver todas las llaves y las prendas alquiladas.',
                    'Elige el medio de pago. Si es mixto, el efectivo y el Yape deben sumar exactamente el total.',
                    'Confirma y entrega el ticket.',
                ],
            },
            {
                id: 'llave-perdida',
                titulo: 'Cuando se pierde una llave o una toalla',
                busqueda: ['multa', 'perdida', 'rotura', 'cobro extra'],
                pasos: [
                    'En la devolución, marca el artículo como perdido en lugar de devuelto.',
                    'Escribe el monto de la multa y el motivo.',
                    'La multa se agrega a la cuenta del cliente y se cobra junto con el resto.',
                ],
            },
        ],
    },
    {
        id: 'inventario',
        titulo: 'Inventario y ganancia',
        guias: [
            {
                id: 'registrar-compra',
                titulo: 'Registrar una compra al proveedor',
                busqueda: ['caja de gaseosas', 'paquete', 'proveedor', 'mercaderia', 'costo'],
                soloAdmin: true,
                pasos: [
                    'Entra a Inventario → Compras y pulsa Nueva compra.',
                    'Elige el proveedor (o créalo en el momento escribiendo su nombre) y la fecha.',
                    'Por cada producto: elige la presentación (caja, paquete o unidad), cuántas unidades trae cada una, cuántas compraste y el precio de cada paquete.',
                    'Mientras escribes, el sistema te muestra el total de unidades y cuánto te sale cada una.',
                    'Si el dinero salió de la caja, marca la casilla y elige el medio de pago.',
                    'Registra la compra: el stock sube y el costo de cada producto se actualiza solo.',
                ],
                nota: 'Ejemplo: 2 cajas de 24 gaseosas a S/60 la caja son 48 unidades a S/2.50 cada una.',
                imagen: '/ayuda/compras-nueva.jpg',
            },
            {
                id: 'entender-margen',
                titulo: 'Entender el costo y la ganancia',
                busqueda: ['margen', 'utilidad', 'promedio', 'cuanto gano'],
                soloAdmin: true,
                pasos: [
                    'El costo que ves en el catálogo es un promedio: si compraste 24 unidades a S/2.50 y después 24 a S/3.00, el costo pasa a ser S/2.75.',
                    'La ganancia por unidad es el precio de venta menos ese costo.',
                    'Cuando vendes, el sistema guarda el costo de ese momento. Por eso la ganancia de un mes ya cerrado no cambia aunque después suba el proveedor.',
                    'Si un producto dice "Sin costo", su ganancia todavía no se puede calcular.',
                ],
                nota: 'Pulsa el indicador ámbar "Sin costo" en Inventario para cargar de una sola vez los costos que falten.',
                imagen: '/ayuda/inventario-margen.jpg',
            },
            {
                id: 'ajustar-stock',
                titulo: 'Corregir el stock o registrar una pérdida',
                busqueda: ['merma', 'rotura', 'vencido', 'conteo', 'descuadre'],
                pasos: [
                    'En el catálogo, usa los botones + y − de la fila del producto.',
                    'Escribe la cantidad y elige el motivo: rotura, pérdida, vencido o corrección de conteo.',
                    'Rotura, pérdida y vencido se registran como mercadería perdida y su costo se descuenta de la ganancia del mes.',
                    'Una corrección de conteo no descuenta ganancia: solo alinea el sistema con lo que hay en el estante.',
                ],
                nota: 'Para ingresar mercadería comprada usa Compras, no este ajuste: aquí no se puede saber cuánto costó.',
            },
            {
                id: 'ver-movimientos',
                titulo: 'Averiguar por qué no cuadra el stock',
                busqueda: ['kardex', 'historial', 'movimientos', 'quien saco'],
                pasos: [
                    'Entra a Inventario → Movimientos.',
                    'Filtra por tipo (compras, ventas, mermas, ajustes) o busca el producto.',
                    'Cada línea dice qué pasó, cuántas unidades, con qué stock quedó, el motivo y quién lo hizo.',
                ],
                imagen: '/ayuda/kardex.jpg',
            },
            {
                id: 'leer-ganancias',
                titulo: 'Leer el reporte de ganancias',
                busqueda: ['utilidad neta', 'reporte', 'cuanto gane este mes'],
                soloAdmin: true,
                pasos: [
                    'Entra a Reportes, elige el período y pulsa el botón Ganancias.',
                    'Arriba ves cuánto vendiste en productos, cuánto te costó y cuánto te quedó.',
                    'Debajo, el desglose baja desde esa ganancia hasta la ganancia final, restando mermas y gastos.',
                    'La tabla ordena los productos por lo que dejan, no por lo que venden: el que más se vende no siempre es el que más deja.',
                ],
                nota: 'Las compras de mercadería no aparecen como gasto: ese dinero se volvió stock y cuenta como costo recién cuando el producto se vende.',
                imagen: '/ayuda/reporte-ganancias.jpg',
            },
        ],
    },
    {
        id: 'contingencia',
        titulo: 'Si se cae el internet',
        guias: [
            {
                id: 'sin-conexion',
                titulo: 'Seguir cobrando sin conexión',
                busqueda: ['offline', 'no hay internet', 'se cayo', 'emergencia'],
                pasos: [
                    'Cuando se pierde la conexión aparece un aviso arriba. No cierres el navegador ni recargues la página.',
                    'Puedes seguir cobrando: los pagos quedan guardados en el equipo.',
                    'Al volver el internet se envían solos, en el mismo orden en que los tomaste.',
                    'Recién cuando el aviso desaparece, los cobros están guardados en el servidor.',
                ],
                nota: 'Recargar la página con cobros pendientes es seguro, pero cerrar el navegador y borrar los datos del sitio los pierde.',
            },
            {
                id: 'pagina-emergencia',
                titulo: 'Si el sistema no carga del todo',
                busqueda: ['no abre', 'pantalla blanca', 'servidor caido'],
                pasos: [
                    'Abre la página de emergencia del mismo sitio (emergencia.html).',
                    'Ahí puedes seguir anotando los cobros a mano para no perder la información.',
                    'Cuando el sistema vuelva, pásalos y verifica la caja antes de cerrar el turno.',
                ],
            },
        ],
    },
];

/** Busca en titulo, pasos, nota y palabras de busqueda. */
export function filtrarGuias(secciones: SeccionAyuda[], texto: string, esAdmin: boolean): SeccionAyuda[] {
    const t = texto.trim().toLowerCase();

    return secciones
        .map((s) => ({
            ...s,
            guias: s.guias.filter((g) => {
                if (g.soloAdmin && !esAdmin) return false;
                if (!t) return true;
                const heno = [
                    g.titulo,
                    g.nota || '',
                    ...(g.busqueda || []),
                    ...g.pasos,
                ].join(' ').toLowerCase();
                return heno.includes(t);
            }),
        }))
        .filter((s) => s.guias.length > 0);
}
