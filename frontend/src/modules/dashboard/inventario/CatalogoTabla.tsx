import { Permitir } from '../../../components/Permitir';
import { Package, Plus, Minus, Edit2, Trash2, History, Clock } from 'lucide-react';
import {
    estadoStock, llevaStock, costoDe, margenUnitario, margenPct,
    esDeAlquiler, unidadesEnStock, gananciaDeStock, valorReposicion,
} from './tipos';
import type { ItemInventario, TipoItem } from './tipos';
import { Boton, BotonIcono, Insignia, tonoDeTipo } from '../../../ui';

interface Props {
    items: ItemInventario[];
    confirmandoBorrado: number | null;
    onEditar: (item: ItemInventario) => void;
    onVerHistorial: (item: ItemInventario) => void;
    onPedirBorrado: (id: number | null) => void;
    onBorrar: (item: ItemInventario) => void;
    onAjustarStock: (item: ItemInventario, modo: 'increment' | 'decrement') => void;
}

const ETIQUETA_TIPO: Record<TipoItem, string> = {
    venta: 'Venta',
    alquiler: 'Alquiler',
    servicio: 'Servicio',
};

// El color de cada tipo sale de `ui/tokens`, para que un alquiler se vea igual
// aquí, en el modal de consumos y en la venta de barra.

/**
 * Catalogo en tabla. Antes era una grilla de tarjetas con cinco botones cada una:
 * con cuarenta items eran doscientos botones repartidos en tres pantallas, y
 * comparar precios o detectar faltantes obligaba a recorrerlas todas.
 */
const CatalogoTabla = ({
    items, confirmandoBorrado, onEditar, onVerHistorial, onPedirBorrado, onBorrar, onAjustarStock,
}: Props) => {
    if (items.length === 0) {
        return (
            <div className="py-20 flex flex-col items-center justify-center bg-white border border-dashed border-emerald-200 rounded-[2rem]">
                <Package className="text-emerald-300 mb-4" size={40} />
                <h3 className="text-sm font-black text-emerald-900 uppercase tracking-widest">No se encontraron ítems</h3>
                <p className="text-gray-500 text-xs font-bold mt-2">Prueba con otra búsqueda o cambia los filtros.</p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-[2rem] border border-emerald-100 overflow-hidden shadow-sm">
            <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest whitespace-nowrap bg-emerald-50/30">
                            <th className="px-6 py-5">Ítem</th>
                            <th className="px-6 py-5">Tipo</th>
                            <Permitir permiso={"inventario.ver_costos"}><th className="px-6 py-5 text-right">Costo</th></Permitir>
                            <th className="px-6 py-5 text-right">Precio</th>
                            <Permitir permiso={"inventario.ver_costos"}><th className="px-6 py-5 text-right">Ganancia del stock</th></Permitir>
                            <th className="px-6 py-5 text-center">Stock</th>
                            <th className="px-6 py-5 text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {items.map((item) => (
                            <FilaItem
                                key={`${item.tipo || 'item'}-${item.id}`}
                                item={item}
                                confirmando={confirmandoBorrado === item.id}
                                onEditar={onEditar}
                                onVerHistorial={onVerHistorial}
                                onPedirBorrado={onPedirBorrado}
                                onBorrar={onBorrar}
                                onAjustarStock={onAjustarStock}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const FilaItem = ({
    item, confirmando, onEditar, onVerHistorial, onPedirBorrado, onBorrar, onAjustarStock,
}: {
    item: ItemInventario;
    confirmando: boolean;
} & Omit<Props, 'items' | 'confirmandoBorrado'>) => {
    const tipo = item.tipo || 'venta';
    const estado = estadoStock(item);
    const ajustable = llevaStock(item);

    // La confirmacion ocupa la fila entera en vez de superponerse: asi no tapa a los
    // vecinos ni hay que adivinar cual se esta borrando.
    if (confirmando) {
        return (
            <tr className="bg-rose-50/60">
                <td colSpan={7} className="px-6 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <p className="text-sm font-black text-rose-900">
                            ¿Desactivar «{item.nombre}» conservando su historial?
                        </p>
                        <div className="flex gap-2">
                            <Boton tono="neutro" variante="suave" tamano="sm" onClick={() => onPedirBorrado(null)}>
                                Cancelar
                            </Boton>
                            <Boton tono="eliminar" tamano="sm" onClick={() => onBorrar(item)}>
                                Sí, desactivar
                            </Boton>
                        </div>
                    </div>
                </td>
            </tr>
        );
    }

    return (
        <tr className="hover:bg-emerald-50/30 transition-colors group">
            <td className="px-6 py-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                        {tipo === 'servicio' ? <Clock size={18} /> : <Package size={18} />}
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-black text-emerald-950 truncate" title={item.nombre}>{item.nombre}</p>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-0.5">
                            {tipo === 'servicio' ? 'Servicio' : item.categoria || 'General'}
                        </p>
                    </div>
                </div>
            </td>

            <td className="px-6 py-4">
                <Insignia tono={tonoDeTipo(tipo)} punto>
                    {ETIQUETA_TIPO[tipo]}
                </Insignia>
            </td>

            <Permitir permiso={"inventario.ver_costos"}><td className="px-6 py-4 text-right whitespace-nowrap">
                <CeldaCosto item={item} />
            </td></Permitir>

            <td className="px-6 py-4 text-right whitespace-nowrap">
                <span className="text-base font-black text-emerald-950">S/ {Number(item.precio ?? 0).toFixed(2)}</span>
            </td>

            <Permitir permiso={"inventario.ver_costos"}><td className="px-6 py-4 text-right whitespace-nowrap">
                <CeldaGanancia item={item} />
            </td></Permitir>

            <td className="px-6 py-4 text-center whitespace-nowrap">
                <CeldaStock item={item} estado={estado} />
            </td>

            <td className="px-6 py-4">
                <div className="flex items-center justify-end gap-2">
                    {ajustable && (
                        <div className="flex items-center gap-1 mr-2">
                            <Permitir permiso={"inventario.ajustar_stock"}><BotonIcono
                                tono="eliminar"
                                titulo="Restar stock"
                                icono={<Minus size={16} />}
                                onClick={() => onAjustarStock(item, 'decrement')}
                            /></Permitir>
                            <Permitir permiso={"inventario.ajustar_stock"}><BotonIcono
                                tono="crear"
                                titulo="Sumar stock"
                                icono={<Plus size={16} />}
                                onClick={() => onAjustarStock(item, 'increment')}
                            /></Permitir>
                        </div>
                    )}
                    <Permitir permiso={tipo === 'servicio' ? 'servicios.editar' : 'productos.editar'}><BotonIcono
                        tono="editar"
                        titulo="Editar ítem"
                        icono={<Edit2 size={16} />}
                        onClick={() => onEditar(item)}
                    /></Permitir>
                    <Permitir permiso={"inventario.ver_kardex"}><BotonIcono
                        tono="historial"
                        titulo="Historial de precios"
                        icono={<History size={16} />}
                        onClick={() => onVerHistorial(item)}
                    /></Permitir>
                    <Permitir permiso={tipo === 'servicio' ? 'servicios.desactivar' : 'productos.desactivar'}><BotonIcono
                        tono="eliminar"
                        titulo="Desactivar"
                        icono={<Trash2 size={16} />}
                        onClick={() => onPedirBorrado(item.id)}
                    /></Permitir>
                </div>
            </td>
        </tr>
    );
};

/**
 * Los servicios no tienen costo de mercaderia y los items sin costear tampoco pueden
 * mostrar uno. En ambos casos se escribe el motivo en vez de un cero, porque un cero aqui
 * se lee como "me sale gratis" y convierte todo el precio en ganancia.
 */
const CeldaCosto = ({ item }: { item: ItemInventario }) => {
    if (item.tipo === 'servicio') {
        return <span className="text-sm font-bold text-gray-300">—</span>;
    }

    const costo = costoDe(item);
    if (costo === null) {
        return (
            <span
                className="text-[10px] font-black uppercase tracking-widest text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1"
                title="Registra una compra de este producto para que el sistema calcule su costo"
            >
                Sin costo
            </span>
        );
    }

    return <span className="text-sm font-bold text-gray-500">S/ {costo.toFixed(2)}</span>;
};

/**
 * La ganancia de TODO el stock, que es la pregunta de quien mira el catalogo: no "cuanto
 * gano por unidad" sino "cuanto me deja lo que tengo guardado". El margen unitario y el
 * porcentaje siguen ahi, en la linea de abajo.
 *
 * Un articulo de ropero no lleva ganancia: se presta y vuelve, y el stock no se repone al
 * devolver, asi que precio x unidades describiria una venta que no ocurre. En su lugar se
 * muestra lo que costaria reponerlo.
 */
const CeldaGanancia = ({ item }: { item: ItemInventario }) => {
    if (item.tipo === 'servicio') {
        return <span className="text-sm font-bold text-gray-300">—</span>;
    }

    if (esDeAlquiler(item)) {
        const reposicion = valorReposicion(item);

        if (reposicion === null) {
            return (
                <span
                    className="text-[10px] font-black uppercase tracking-widest text-gray-400"
                    title="Carga el costo de esta prenda para saber cuánto costaría reponer el ropero"
                >
                    Sin costo
                </span>
            );
        }

        return (
            <div
                className="leading-tight"
                title={`Reponer las ${unidadesEnStock(item)} unidades costaría S/ ${reposicion.toFixed(2)}. Un alquiler no se vende, así que no tiene ganancia por unidad.`}
            >
                <p className="text-base font-black text-sky-700">S/ {reposicion.toFixed(2)}</p>
                <p className="text-[10px] font-black uppercase tracking-widest text-sky-700 opacity-70">
                    Reponer
                </p>
            </div>
        );
    }

    const margen = margenUnitario(item);
    const pct = margenPct(item);

    if (margen === null || pct === null) {
        return <span className="text-sm font-bold text-gray-300">—</span>;
    }

    // Vender por debajo del costo es un error caro y silencioso: se marca en rojo.
    const color = margen < 0 ? 'text-rose-600' : margen === 0 ? 'text-gray-400' : 'text-emerald-600';
    const unidades = unidadesEnStock(item);
    const total = gananciaDeStock(item);

    // Sin unidades el total seria S/ 0.00 y no informaria de nada: manda el unitario.
    if (unidades <= 0 || total === null) {
        return (
            <div className="leading-tight" title="No hay unidades en stock: solo se puede mostrar la ganancia por unidad.">
                <p className={`text-base font-black ${color}`}>
                    S/ {margen.toFixed(2)}<span className="text-[10px]"> /u</span>
                </p>
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Sin stock</p>
            </div>
        );
    }

    return (
        <div className="leading-tight" title={`${unidades} unidades × S/ ${margen.toFixed(2)} de margen`}>
            <p className={`text-base font-black ${color}`}>S/ {total.toFixed(2)}</p>
            <p className={`text-[10px] font-black uppercase tracking-widest ${color} opacity-70`}>
                S/ {margen.toFixed(2)}/u · {pct.toFixed(0)}%
            </p>
        </div>
    );
};

const CeldaStock = ({ item, estado }: { item: ItemInventario; estado: ReturnType<typeof estadoStock> }) => {
    if (item.tipo === 'servicio') {
        return (
            <span className="text-sm font-black text-violet-600">
                {item.duracion_minutos ? `${item.duracion_minutos} min` : '—'}
            </span>
        );
    }

    if (item.requiere_preparacion) {
        return (
            <span className="text-sm font-black text-gray-400" title="Insumo de preparación: no lleva control de stock">
                Sin control
            </span>
        );
    }

    const actual = Number(item.inventario?.stock_actual ?? 0);
    const estilos = {
        ok: { punto: 'bg-emerald-500', texto: 'text-emerald-950', etiqueta: '' },
        bajo: { punto: 'bg-amber-500', texto: 'text-amber-600', etiqueta: 'Bajo' },
        agotado: { punto: 'bg-rose-500', texto: 'text-rose-600', etiqueta: 'Agotado' },
        sin_control: { punto: 'bg-gray-300', texto: 'text-gray-400', etiqueta: '' },
    }[estado];

    return (
        <div className="flex items-center justify-center gap-2">
            <span className={`w-2 h-2 rounded-full shrink-0 ${estilos.punto}`} />
            <span className={`text-lg font-black tracking-tight ${estilos.texto}`}>{actual}</span>
            {estilos.etiqueta && (
                <span className={`text-[9px] font-black uppercase tracking-widest ${estilos.texto}`}>{estilos.etiqueta}</span>
            )}
        </div>
    );
};

export default CatalogoTabla;
