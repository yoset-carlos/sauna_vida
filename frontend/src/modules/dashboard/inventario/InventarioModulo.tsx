import { usePermissions } from '../../../hooks/usePermissions';
import { Permitir } from '../../../components/Permitir';
import { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Layers, History, Loader2, ShoppingCart, ArrowLeftRight } from 'lucide-react';
import api from '../../../api/axios';
import useDebounce from '../../../hooks/useDebounce';
import useLocalStorageState from '../../../hooks/useLocalStorageState';
import { useAuth } from '../../../context/AuthContext';
import InventarioKPIs from './InventarioKPIs';
import type { FiltroEstado } from './InventarioKPIs';
import CatalogoTabla from './CatalogoTabla';
import MovimientosHistorial from './MovimientosHistorial';
import KardexHistorial from './KardexHistorial';
import ProductoModal from './ProductoModal';
import { Boton, TONOS, tonoDeTipo, cx, type Tono } from '../../../ui';
import AjusteStockModal from './AjusteStockModal';
import HistorialPreciosModal from './HistorialPreciosModal';
import ComprasModulo from '../compras/ComprasModulo';
import CostosPendientesModal from '../compras/CostosPendientesModal';
import { estadoStock } from './tipos';
import type { ItemInventario, StatsInventario, TipoItem } from './tipos';

type FiltroTipo = 'todos' | TipoItem;
type Pestana = 'catalogo' | 'compras' | 'kardex' | 'precios';

// Cada filtro lleva el color de su categoría —el mismo que la insignia de la
// tabla y el de la grilla del modal de consumos—, así el filtro y lo filtrado
// se reconocen por el color y no solo por el texto.
const FILTROS_TIPO: { id: FiltroTipo; etiqueta: string; tono: Tono }[] = [
    { id: 'todos', etiqueta: 'Todo', tono: 'crear' },
    { id: 'venta', etiqueta: 'Venta', tono: tonoDeTipo('venta') },
    { id: 'alquiler', etiqueta: 'Alquiler', tono: tonoDeTipo('alquiler') },
    { id: 'servicio', etiqueta: 'Servicio', tono: tonoDeTipo('servicio') },
];

const InventarioModulo = () => {
    const { user } = useAuth();
    // Compras y costos son datos del dueño. La interfaz los oculta y el backend los
    // rechaza con 403, así que esconderlos aquí no es la única defensa.
    const { can } = usePermissions();
    const esAdmin = can('inventario.ver_costos');

    const [items, setItems] = useState<ItemInventario[]>([]);
    const [stats, setStats] = useState<StatsInventario | null>(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');

    const [busqueda, setBusqueda] = useState('');
    const busquedaDiferida = useDebounce(busqueda, 300);
    const [pestana, setPestana] = useState<Pestana>('catalogo');
    const [cargandoCostos, setCargandoCostos] = useState(false);
    const [filtroTipo, setFiltroTipo] = useLocalStorageState<FiltroTipo>('saunavida_pref_tipo_inventario', 'todos');
    const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todos');

    const [editando, setEditando] = useState<ItemInventario | null>(null);
    const [creando, setCreando] = useState(false);
    const [verHistorial, setVerHistorial] = useState<ItemInventario | null>(null);
    const [ajuste, setAjuste] = useState<{ item: ItemInventario; modo: 'increment' | 'decrement' } | null>(null);
    const [confirmandoBorrado, setConfirmandoBorrado] = useState<number | null>(null);

    const cargarItems = async () => {
        const res = await api.get('/inventario');
        setItems(res.data);
    };

    const cargarStats = async () => {
        const res = await api.get('/inventario/stats');
        setStats(res.data);
    };

    /**
     * Catalogo e indicadores se recargan juntos. Antes cada uno pedia sus datos por
     * su cuenta y los indicadores solo se cargaban al montar, asi que tras ajustar
     * stock la tabla cambiaba y los numeros de arriba se quedaban en el valor viejo.
     */
    const recargar = async () => {
        setError('');
        try {
            await Promise.all([cargarItems(), cargarStats()]);
        } catch (e) {
            setError('No se pudo cargar el inventario. Revisa la conexión.');
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        recargar();
    }, []);

    const itemsVisibles = useMemo(() => {
        const texto = busquedaDiferida.trim().toLowerCase();

        return items.filter((item) => {
            if (filtroTipo !== 'todos' && (item.tipo || 'venta') !== filtroTipo) return false;
            if (filtroEstado !== 'todos' && estadoStock(item) !== filtroEstado) return false;
            if (!texto) return true;
            return item.nombre?.toLowerCase().includes(texto) || item.categoria?.toLowerCase().includes(texto);
        });
    }, [items, busquedaDiferida, filtroTipo, filtroEstado]);

    const borrar = async (item: ItemInventario) => {
        const tipoBackend = item.tipo === 'servicio' ? 'servicio' : 'producto';
        try {
            await api.delete(`/inventario/${item.id}?tipo=${tipoBackend}`);
            setConfirmandoBorrado(null);
            await recargar();
        } catch (e: any) {
            setError(e.response?.data?.message || `No se pudo eliminar «${item.nombre}».`);
            setConfirmandoBorrado(null);
        }
    };

    const cerrarFormulario = () => { setCreando(false); setEditando(null); };

    return (
        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Cabecera compacta, igual que en Clientes: titulo a la izquierda y las
                acciones en la misma linea, para que la tabla entre sin scroll. */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-emerald-200">
                <h1 className="text-3xl lg:text-4xl font-black text-emerald-950 tracking-tight leading-none">
                    Inventario & <span className="text-emerald-500 italic">Almacén.</span>
                </h1>

                <div className="flex flex-col sm:flex-row gap-3 items-center w-full lg:w-auto">
                    <div className="relative group w-full sm:w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-400 group-focus-within:text-emerald-600 transition-all" size={18} />
                        <input
                            type="text"
                            placeholder="Buscar por nombre o categoría..."
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            className="w-full h-12 bg-white border border-emerald-200 rounded-2xl pl-12 pr-6 text-emerald-900 text-sm font-bold focus:outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 transition-all placeholder:text-gray-400"
                        />
                    </div>
                    <Permitir permiso={['productos.crear', 'servicios.crear']}><Boton
                        tono="crear"
                        onClick={() => setCreando(true)}
                        icono={<Plus size={16} />}
                        clase="w-full sm:w-auto px-8 whitespace-nowrap"
                    >
                        Nuevo ítem
                    </Boton></Permitir>
                </div>
            </div>

            {/* Los indicadores van arriba: son lo primero que hay que saber al abrir. */}
            {pestana === 'catalogo' && (
                <InventarioKPIs
                    stats={stats}
                    filtroEstado={filtroEstado}
                    onFiltrarEstado={setFiltroEstado}
                    puedeVerCostos={esAdmin}
                    onCargarCostos={() => setCargandoCostos(true)}
                />
            )}

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex overflow-x-auto custom-scrollbar bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100 max-w-full md:w-max gap-1.5 shrink-0">
                    {[
                        { id: 'catalogo', etiqueta: 'Catálogo', icono: <Layers size={20} /> },
                        ...(esAdmin ? [{ id: 'compras', etiqueta: 'Compras', icono: <ShoppingCart size={20} /> }] : []),
                        ...(can('inventario.ver_kardex') ? [{ id: 'kardex', etiqueta: 'Movimientos', icono: <ArrowLeftRight size={20} /> }] : []),
                        ...(can('inventario.ver_kardex') ? [{ id: 'precios', etiqueta: 'Precios', icono: <History size={20} /> }] : []),
                    ].map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setPestana(t.id as Pestana)}
                            className={`flex items-center gap-3 px-6 sm:px-8 py-3 rounded-2xl text-sm font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
                                pestana === t.id
                                    ? 'bg-emerald-600 text-white shadow-md'
                                    : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100'
                            }`}
                        >
                            {t.icono}
                            {t.etiqueta}
                        </button>
                    ))}
                </div>

                {pestana === 'catalogo' && (
                    <div className="flex items-center gap-1.5 bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100 shrink-0">
                        {FILTROS_TIPO.map((f) => (
                            <button
                                key={f.id}
                                onClick={() => setFiltroTipo(f.id)}
                                aria-pressed={filtroTipo === f.id}
                                className={cx(
                                    'px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap active:scale-95',
                                    filtroTipo === f.id
                                        ? cx(TONOS[f.tono].solido, 'shadow-md')
                                        : cx(TONOS[f.tono].texto, 'hover:bg-emerald-100'),
                                )}
                            >
                                {f.etiqueta}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {error && (
                <p className="text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-5 py-4">
                    {error}
                </p>
            )}

            <div className="min-h-[400px]">
                {cargando ? (
                    <div className="flex flex-col items-center justify-center py-24 gap-4">
                        <Loader2 className="animate-spin text-emerald-500" size={32} />
                        <p className="text-emerald-700 font-black text-[10px] tracking-widest uppercase">Cargando inventario…</p>
                    </div>
                ) : pestana === 'catalogo' ? (
                    <CatalogoTabla
                        items={itemsVisibles}
                        confirmandoBorrado={confirmandoBorrado}
                        onEditar={setEditando}
                        onVerHistorial={setVerHistorial}
                        onPedirBorrado={setConfirmandoBorrado}
                        onBorrar={borrar}
                        onAjustarStock={(item, modo) => setAjuste({ item, modo })}
                    />
                ) : pestana === 'compras' ? (
                    <ComprasModulo />
                ) : pestana === 'kardex' ? (
                    <KardexHistorial puedeVerCostos={esAdmin} />
                ) : (
                    <MovimientosHistorial />
                )}
            </div>

            {(creando || editando) && (
                <ProductoModal
                    item={editando}
                    onCerrar={cerrarFormulario}
                    onExito={async () => { await recargar(); cerrarFormulario(); }}
                    onAjustarStock={(item) => { cerrarFormulario(); setAjuste({ item, modo: 'increment' }); }}
                />
            )}

            {verHistorial && (
                <HistorialPreciosModal item={verHistorial} onCerrar={() => setVerHistorial(null)} />
            )}

            {ajuste && (
                <AjusteStockModal
                    item={ajuste.item}
                    modo={ajuste.modo}
                    onCerrar={() => setAjuste(null)}
                    onExito={async () => { await recargar(); setAjuste(null); }}
                />
            )}

            {cargandoCostos && (
                <CostosPendientesModal
                    onCerrar={() => setCargandoCostos(false)}
                    onExito={async () => { await recargar(); setCargandoCostos(false); }}
                />
            )}
        </div>
    );
};

export default InventarioModulo;
