import { AlertTriangle, TrendingDown, Package, Wallet, TrendingUp, HelpCircle, Shirt } from 'lucide-react';
import type { StatsInventario } from './tipos';
import { TONOS, cx, type Tono } from '../../../ui';

export type FiltroEstado = 'todos' | 'bajo' | 'agotado';

interface Props {
    stats: StatsInventario | null;
    filtroEstado: FiltroEstado;
    onFiltrarEstado: (filtro: FiltroEstado) => void;
    /** Solo el administrador ve costos; para el resto la franja se queda como estaba. */
    puedeVerCostos?: boolean;
    onCargarCostos?: () => void;
}

const soles = (valor: string | number | undefined) =>
    `S/ ${Number(valor ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Franja de indicadores. Va arriba, antes del catalogo: antes vivia al final del
 * modulo y habia que recorrer toda la grilla para enterarse de que algo estaba
 * agotado. "Agotados" y "Bajos" ademas filtran la tabla, porque de nada sirve
 * saber que hay 3 sin stock si luego toca buscarlos a mano.
 *
 * No pide datos por su cuenta: los recibe del modulo, que recarga catalogo e
 * indicadores juntos tras cada movimiento.
 */
const InventarioKPIs = ({ stats, filtroEstado, onFiltrarEstado, puedeVerCostos = false, onCargarCostos }: Props) => {
    if (!stats) return null;

    const alternar = (filtro: FiltroEstado) =>
        onFiltrarEstado(filtroEstado === filtro ? 'todos' : filtro);

    const sinCosto = stats.productos_sin_costo ?? 0;

    // Cobertura del cálculo: una ganancia sin saber sobre cuántos productos se calculó no
    // se puede interpretar. Con 4 de 61 costeados el número real es mucho mayor, y quien
    // mira la franja tiene que enterarse sin abrir ningún reporte.
    const productosVenta = stats.productos_venta ?? 0;
    const costeados = stats.productos_venta_costeados ?? 0;
    const coberturaParcial = costeados < productosVenta;

    const prendasRopero = stats.unidades_ropero ?? 0;
    const roperoCosteado = (stats.productos_alquiler_costeados ?? 0) > 0;

    return (
        <div className="flex flex-wrap items-stretch gap-3">
            {/* El backend ya no manda las cifras de costo a quien no es administrador, asi
                que esta tarjeta mostraria S/ 0.00 en vez de nada. Se oculta entera. */}
            {puedeVerCostos && (
                <Indicador
                    icono={<Wallet size={16} />}
                    etiqueta="Invertido en stock"
                    valor={soles(stats.valor_total)}
                    ayuda="Lo que costó la mercadería que hay ahora en almacén: artículos de venta más ropero."
                />
            )}

            {puedeVerCostos && stats.ganancia_potencial !== undefined && (
                <Indicador
                    icono={<TrendingUp size={16} />}
                    etiqueta="Ganancia potencial"
                    valor={soles(stats.ganancia_potencial)}
                    nota={coberturaParcial ? `sobre ${costeados} de ${productosVenta} productos` : undefined}
                    ayuda={
                        `Lo que dejaría vender el stock de venta que ya tiene costo cargado: `
                        + `${soles(stats.valor_venta_costeado ?? 0)} de venta menos `
                        + `${soles(stats.valor_stock_venta ?? 0)} de costo. `
                        + (coberturaParcial
                            ? `Faltan ${productosVenta - costeados} productos por costear `
                              + `(${(stats.unidades_venta_sin_costo ?? 0).toLocaleString('es-PE')} unidades), `
                              + `así que la ganancia real es mayor. `
                            : '')
                        + `No incluye el ropero, que se presta y vuelve.`
                    }
                    tono="historial"
                />
            )}

            {/* El ropero no se vende: multiplicar su tarifa de préstamo por el stock daría
                una venta que nunca ocurre. Lo único que sí significa algo es cuánto
                costaría reponerlo. */}
            {puedeVerCostos && (stats.productos_alquiler ?? 0) > 0 && (
                <Indicador
                    icono={<Shirt size={16} />}
                    etiqueta="Valor del ropero"
                    valor={roperoCosteado ? soles(stats.valor_ropero) : '—'}
                    nota={`${prendasRopero.toLocaleString('es-PE')} prendas`}
                    ayuda={
                        roperoCosteado
                            ? 'Lo que costaría reponer las toallas, sandalias y shorts del ropero. No es ganancia: un alquiler se presta y vuelve.'
                            : 'Ninguna prenda del ropero tiene costo cargado todavía, así que no se puede decir cuánto costaría reponerlo.'
                    }
                    tono="stock"
                />
            )}

            {/* Mientras haya productos sin costear, la ganancia que reporta el sistema
                está incompleta. Se dice en la misma franja donde se lee el dinero, no
                escondido en un reporte. */}
            {puedeVerCostos && sinCosto > 0 && (
                <button
                    type="button"
                    onClick={onCargarCostos}
                    title="Cargar los costos que faltan: sin ellos ni la ganancia ni el valor del ropero son reales"
                    className={cx(
                        'flex items-center gap-3 px-5 py-3 rounded-2xl transition-all text-left active:scale-95',
                        TONOS.editar.suave,
                    )}
                >
                    <span className={TONOS.editar.texto}><HelpCircle size={16} /></span>
                    <div>
                        <p className={cx('text-[10px] font-black uppercase tracking-widest leading-none', TONOS.editar.texto)}>
                            Sin costo
                        </p>
                        <p className={cx('text-xl font-black tracking-tight leading-tight mt-1', TONOS.editar.texto)}>{sinCosto}</p>
                    </div>
                </button>
            )}

            <IndicadorFiltro
                icono={<AlertTriangle size={16} />}
                etiqueta="Agotados"
                valor={stats.agotados}
                activo={filtroEstado === 'agotado'}
                tono="eliminar"
                onClick={() => alternar('agotado')}
            />

            <IndicadorFiltro
                icono={<TrendingDown size={16} />}
                etiqueta="Stock bajo"
                valor={stats.stock_bajo}
                activo={filtroEstado === 'bajo'}
                tono="editar"
                onClick={() => alternar('bajo')}
            />

            <Indicador
                icono={<Package size={16} />}
                etiqueta="En alquiler"
                valor={stats.en_alquiler}
                tono="stock"
            />

            <Indicador
                icono={<TrendingDown size={16} />}
                etiqueta="Mermas del mes"
                valor={soles(stats.bajas_mes)}
                tono="eliminar"
            />
        </div>
    );
};

/**
 * Dato informativo: no es clicable, asi que no se disfraza de boton.
 *
 * `nota` es una tercera linea bajo el numero. Existe porque la salvedad de una cifra tiene
 * que viajar pegada a ella: en un `title` que hay que descubrir con el raton, nadie la lee.
 */
const Indicador = ({ icono, etiqueta, valor, ayuda, nota, tono = 'crear' }: {
    icono: React.ReactNode; etiqueta: string; valor: React.ReactNode;
    ayuda?: string; nota?: string; tono?: Tono;
}) => (
    <div className={cx('flex items-center gap-3 px-5 py-3 rounded-2xl border', TONOS[tono].superficie)} title={ayuda}>
        <span className={TONOS[tono].texto}>{icono}</span>
        <div>
            <p className={cx('text-[10px] font-black uppercase tracking-widest leading-none', TONOS[tono].texto)}>{etiqueta}</p>
            <p className="text-xl font-black text-emerald-950 tracking-tight leading-tight mt-1">{valor}</p>
            {nota && <p className="text-[9px] font-bold text-gray-400 leading-none mt-1">{nota}</p>}
        </div>
    </div>
);

const IndicadorFiltro = ({
    icono, etiqueta, valor, activo, tono, onClick,
}: {
    icono: React.ReactNode;
    etiqueta: string;
    valor: number;
    activo: boolean;
    tono: Tono;
    onClick: () => void;
}) => {
    // Sin nada que mostrar el filtro no aporta, pero el numero sigue siendo util.
    const vacio = valor === 0;

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={vacio}
            aria-pressed={activo}
            title={vacio ? `No hay items con ${etiqueta.toLowerCase()}` : `Ver solo los items con ${etiqueta.toLowerCase()}`}
            className={cx(
                'flex items-center gap-3 px-5 py-3 rounded-2xl border transition-all text-left active:scale-95',
                'disabled:active:scale-100 disabled:cursor-default',
                activo
                    ? cx(TONOS[tono].solido, 'shadow-md')
                    // En reposo el filtro ya lleva el tinte de su alerta: el color
                    // avisa antes de leer el número.
                    : vacio
                        ? 'bg-emerald-50/50 border-emerald-100'
                        : TONOS[tono].suave,
            )}
        >
            <span className={cx(activo ? 'text-white' : vacio ? 'text-emerald-500' : TONOS[tono].texto)}>{icono}</span>
            <div>
                <p className={cx(
                    'text-[10px] font-black uppercase tracking-widest leading-none',
                    activo ? 'text-white' : vacio ? 'text-emerald-700' : TONOS[tono].texto,
                )}>
                    {etiqueta}
                </p>
                <p className={cx(
                    'text-xl font-black tracking-tight leading-tight mt-1',
                    activo ? 'text-white' : vacio ? 'text-emerald-950' : TONOS[tono].texto,
                )}>
                    {valor}
                </p>
            </div>
        </button>
    );
};

export default InventarioKPIs;
