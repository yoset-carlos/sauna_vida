/**
 * Tipos del Panel de Control.
 *
 * `GET /dashboard/stats` devuelve bastante más de lo que el panel dibuja
 * (actividad_reciente, grafico_categorias, alquileres_resumen, servicios_hoy…).
 * Aquí sólo se declara lo que se consume: si mañana el panel muestra algo más,
 * se añade aquí y TypeScript señala dónde falta el `?? []`.
 */

export interface ServicioResumen {
    nombre: string;
    cantidad: number;
}

export interface VentaProducto {
    nombre: string;
    /** Laravel puede serializar un SUM sobre DECIMAL como cadena; normalizar con Number(). */
    total: number | string;
    clientes?: string[];
}

export interface AlertaStock {
    id: number;
    nombre: string;
    stock_actual: number;
    stock_minimo?: number;
}

export interface LlaveVisita {
    numero: string | number;
}

export interface PedidoPendiente {
    id: number;
    cantidad: number;
    producto?: { nombre: string } | null;
    servicio?: { nombre: string } | null;
    visita?: {
        cliente?: { nombre: string } | null;
        llaves?: LlaveVisita[];
    } | null;
}

export interface DuchaActiva {
    id: number;
    visitaId: number;
    clienteNombre: string;
    llave: number | string;
    /** null mientras el servicio no se ha iniciado (DashboardController::stats). */
    startTime: number | null;
    /** En segundos. */
    duration: number;
}

export interface PuntoIngresos {
    name: string;
    ingresos: number;
    gastos: number;
    fecha: string;
}

export interface EstadisticasPanel {
    ingresos_caja_actual?: number;
    llaves_pendientes?: number;
    /** Serie de 7 días; el panel sólo lee [5], que es ayer ([6] es hoy). */
    grafico_ingresos?: PuntoIngresos[];
    servicios_breakdown?: ServicioResumen[];
    ventas_productos_top?: VentaProducto[];
    ventas_productos_all?: VentaProducto[];
    ventas_productos_total?: number;
    alertas_stock_detalle?: AlertaStock[];
    pedidos_pendientes?: PedidoPendiente[];
    duchas_activas?: DuchaActiva[];
    /** El endpoint manda más claves que hoy nadie dibuja. */
    [clave: string]: unknown;
}

/**
 * Estado inicial. `setStats` reemplaza el objeto entero, así que una clave que el
 * backend deje de mandar pasa a `undefined` en vez de conservar su valor anterior;
 * por eso todo el panel normaliza con `?? []` antes de recorrer.
 */
export const ESTADISTICAS_VACIAS: EstadisticasPanel = {
    alertas_stock_detalle: [],
    grafico_ingresos: [],
    servicios_breakdown: [],
    ventas_productos_top: [],
    ventas_productos_all: [],
    ventas_productos_total: 0,
    pedidos_pendientes: [],
};
