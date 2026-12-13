/**
 * Tipos del Panel de Control.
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

export interface PuntoAfluenciaHora {
    hora: string;
    etiqueta: string;
    hoy: number;
    historico: number;
}

export interface HoraPicoInfo {
    hora: string;
    rango: string;
    personas_hoy: number;
    personas_30d: number;
    fuente: '30d' | 'hoy';
}

export interface CategoriaResumen {
    name: string;
    value: number;
}

export interface AlquilerResumen {
    nombre: string;
    alquilados: number;
    stock_total: number;
}

export interface ActividadItem {
    id: string;
    tipo: 'ingreso' | 'salida' | 'pago' | 'gasto';
    descripcion: string;
    cliente: string;
    fecha: string;
    monto: number | string | null;
}

export interface EstadisticasPanel {
    balance?: number | null;
    ingresos_caja_actual?: number;
    efectivo_caja_actual?: number;
    yape_caja_actual?: number;
    egresos_caja_actual?: number;
    operaciones_hoy?: number;
    ticket_promedio_hoy?: number;
    promedio_diario_7d?: number;
    visitas_hoy?: number;
    personas_hoy?: number;
    afluencia_horaria?: PuntoAfluenciaHora[];
    hora_pico?: HoraPicoInfo | null;
    servicios_hoy?: number;
    alertas_stock?: number;
    clientes_activos?: number;
    llaves_pendientes?: number;
    /** Serie de 7 días; [5] es ayer y [6] es hoy. */
    grafico_ingresos?: PuntoIngresos[];
    grafico_categorias?: CategoriaResumen[];
    servicios_breakdown?: ServicioResumen[];
    alquileres_resumen?: AlquilerResumen[];
    ventas_productos_top?: VentaProducto[];
    ventas_productos_all?: VentaProducto[];
    ventas_productos_total?: number;
    alertas_stock_detalle?: AlertaStock[];
    actividad_reciente?: ActividadItem[];
    pedidos_pendientes?: PedidoPendiente[];
    duchas_activas?: DuchaActiva[];
    [clave: string]: unknown;
}

export const ESTADISTICAS_VACIAS: EstadisticasPanel = {
    alertas_stock_detalle: [],
    grafico_ingresos: [],
    grafico_categorias: [],
    servicios_breakdown: [],
    alquileres_resumen: [],
    ventas_productos_top: [],
    ventas_productos_all: [],
    ventas_productos_total: 0,
    actividad_reciente: [],
    afluencia_horaria: [],
    pedidos_pendientes: [],
};
