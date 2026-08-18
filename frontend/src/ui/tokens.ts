/**
 * Fuente única del código de color del sistema.
 *
 * La regla es semántica, no estética: el color comunica la INTENCIÓN de la
 * acción, y es el mismo en toda la app. Un botón ámbar edita, aquí y en
 * cualquier otra pantalla. Así el color enseña a leer la interfaz en vez de
 * ser decoración.
 *
 * Antes de esto cada archivo elegía sus colores a mano y convivían cuatro
 * paletas distintas (emerald, sky, slate y un cyan sobre azul-noche exclusivo
 * del modal de consumos). Todo lo visual debe salir de aquí.
 */

export type Tono =
    | 'crear'      // crear, confirmar, cobrar, sumar
    | 'editar'     // editar, modificar
    | 'stock'      // stock, ajustes, movimientos
    | 'historial'  // historial, precios, control de tiempo
    | 'eliminar'   // eliminar, restar, cancelar
    | 'neutro';    // secundario, sin carga semántica

interface EstilosTono {
    /** Botón de acción principal: fondo saturado, texto blanco. */
    solido: string;
    /** Botón secundario: fondo tintado suave. Muestra color EN REPOSO. */
    suave: string;
    /** Sin fondo hasta el hover. Para acciones terciarias. */
    fantasma: string;
    /** Insignias y etiquetas de estado. */
    insignia: string;
    /** Solo el color del texto/ícono. */
    texto: string;
    /**
     * Fondo sólido para puntos e indicadores.
     *
     * Existe como token propio porque Tailwind analiza el código en busca de
     * clases literales: construirlas en tiempo de ejecución (por ejemplo
     * `texto.replace('text-','bg-')`) las deja fuera del CSS generado y el
     * elemento aparece sin color.
     */
    punto: string;
    /** Superficie de acento muy tenue (cabeceras, filas destacadas). */
    superficie: string;
    /** Anillo de foco accesible. */
    foco: string;
}

export const TONOS: Record<Tono, EstilosTono> = {
    crear: {
        solido: 'bg-emerald-600 text-white border border-emerald-600 hover:bg-emerald-700 hover:border-emerald-700',
        suave: 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300',
        fantasma: 'bg-transparent text-emerald-600 border border-transparent hover:bg-emerald-50 hover:text-emerald-700',
        insignia: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        texto: 'text-emerald-600',
        punto: 'bg-emerald-500',
        superficie: 'bg-emerald-50/60 border-emerald-100',
        foco: 'focus-visible:ring-emerald-500/30',
    },
    editar: {
        solido: 'bg-amber-500 text-white border border-amber-500 hover:bg-amber-600 hover:border-amber-600',
        suave: 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 hover:border-amber-300',
        fantasma: 'bg-transparent text-amber-600 border border-transparent hover:bg-amber-50 hover:text-amber-700',
        insignia: 'bg-amber-50 text-amber-700 border border-amber-200',
        texto: 'text-amber-600',
        punto: 'bg-amber-500',
        superficie: 'bg-amber-50/60 border-amber-100',
        foco: 'focus-visible:ring-amber-500/30',
    },
    stock: {
        solido: 'bg-sky-600 text-white border border-sky-600 hover:bg-sky-700 hover:border-sky-700',
        suave: 'bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 hover:border-sky-300',
        fantasma: 'bg-transparent text-sky-600 border border-transparent hover:bg-sky-50 hover:text-sky-700',
        insignia: 'bg-sky-50 text-sky-700 border border-sky-200',
        texto: 'text-sky-600',
        punto: 'bg-sky-500',
        superficie: 'bg-sky-50/60 border-sky-100',
        foco: 'focus-visible:ring-sky-500/30',
    },
    historial: {
        solido: 'bg-violet-600 text-white border border-violet-600 hover:bg-violet-700 hover:border-violet-700',
        suave: 'bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 hover:border-violet-300',
        fantasma: 'bg-transparent text-violet-600 border border-transparent hover:bg-violet-50 hover:text-violet-700',
        insignia: 'bg-violet-50 text-violet-700 border border-violet-200',
        texto: 'text-violet-600',
        punto: 'bg-violet-500',
        superficie: 'bg-violet-50/60 border-violet-100',
        foco: 'focus-visible:ring-violet-500/30',
    },
    eliminar: {
        solido: 'bg-rose-600 text-white border border-rose-600 hover:bg-rose-700 hover:border-rose-700',
        suave: 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 hover:border-rose-300',
        fantasma: 'bg-transparent text-rose-600 border border-transparent hover:bg-rose-50 hover:text-rose-700',
        insignia: 'bg-rose-50 text-rose-700 border border-rose-200',
        texto: 'text-rose-600',
        punto: 'bg-rose-500',
        superficie: 'bg-rose-50/60 border-rose-100',
        foco: 'focus-visible:ring-rose-500/30',
    },
    neutro: {
        solido: 'bg-emerald-900 text-white border border-emerald-900 hover:bg-emerald-950 hover:border-emerald-950',
        suave: 'bg-white text-gray-600 border border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300',
        fantasma: 'bg-transparent text-gray-500 border border-transparent hover:bg-emerald-50 hover:text-emerald-700',
        insignia: 'bg-gray-50 text-gray-600 border border-gray-200',
        texto: 'text-gray-500',
        punto: 'bg-gray-300',
        superficie: 'bg-emerald-50/40 border-emerald-100',
        foco: 'focus-visible:ring-emerald-500/30',
    },
};

/**
 * Tono por tipo de ítem del catálogo. Se usa igual en la tabla de inventario,
 * en el modal de consumos y en la venta de barra, para que un "alquiler" se
 * vea idéntico en las tres pantallas.
 */
export const TONO_POR_TIPO: Record<string, Tono> = {
    venta: 'editar',        // productos de barra -> ámbar
    producto: 'editar',
    alquiler: 'stock',      // alquileres -> azul
    servicio: 'historial',  // servicios -> violeta
};

export const tonoDeTipo = (tipo?: string | null): Tono =>
    (tipo && TONO_POR_TIPO[tipo]) || 'neutro';

/**
 * Paleta de series para los gráficos de recharts. Vivía como hex sueltos
 * (#00C49A repetido 27 veces) dentro de ReportesModulo.
 */
export const COLORES_GRAFICO = [
    '#10b981', // emerald-500
    '#0ea5e9', // sky-500
    '#f59e0b', // amber-500
    '#8b5cf6', // violet-500
    '#f43f5e', // rose-500
    '#14b8a6', // teal-500
];

/** Une clases ignorando los valores vacíos o condicionales en falso. */
export const cx = (...clases: Array<string | false | null | undefined>): string =>
    clases.filter(Boolean).join(' ');
