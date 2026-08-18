import { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { Loader2, Plus, Trash2, ShoppingCart, Wallet } from 'lucide-react';
import api from '../../../api/axios';
import { PRESENTACIONES, calcularLinea, totalCompra, soles } from './tipos';
import type { LineaCompra, Presentacion, Proveedor } from './tipos';
import type { ItemInventario } from '../inventario/tipos';

interface Props {
    onCerrar: () => void;
    onExito: () => void;
}

const lineaVacia = (): LineaCompra => ({
    clave: `l${Date.now()}${Math.random().toString(16).slice(2, 6)}`,
    producto_id: '',
    producto_nombre: '',
    presentacion: 'caja',
    unidades_por_paquete: '',
    cantidad_paquetes: '1',
    precio_paquete: '',
});

const hoy = () => new Date().toISOString().slice(0, 10);

/**
 * Registro de una compra a proveedor.
 *
 * Se captura como la factura el proveedor, en paquetes, y el modal muestra en vivo el
 * equivalente en unidades y el costo unitario resultante. Esa conversion es justamente lo
 * que antes se hacia a mano con calculadora y no quedaba registrado en ningun lado.
 */
const NuevaCompraModal = ({ onCerrar, onExito }: Props) => {
    const [productos, setProductos] = useState<ItemInventario[]>([]);
    const [proveedores, setProveedores] = useState<Proveedor[]>([]);
    const [cargando, setCargando] = useState(true);

    const [proveedorId, setProveedorId] = useState<number | ''>('');
    const [nuevoProveedor, setNuevoProveedor] = useState('');
    const [fecha, setFecha] = useState(hoy());
    const [documento, setDocumento] = useState('');
    const [observacion, setObservacion] = useState('');
    const [lineas, setLineas] = useState<LineaCompra[]>([lineaVacia()]);

    const [pagadoDeCaja, setPagadoDeCaja] = useState(false);
    const [medioPago, setMedioPago] = useState<'efectivo' | 'yape' | 'mixto'>('efectivo');
    const [montoEfectivo, setMontoEfectivo] = useState('');
    const [montoYape, setMontoYape] = useState('');

    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const cargar = async () => {
            try {
                const [invRes, provRes] = await Promise.all([
                    api.get('/inventario'),
                    api.get('/proveedores'),
                ]);
                // Solo entra al almacen lo que lleva existencias: los servicios y los
                // insumos de preparacion no se compran por unidad.
                setProductos(
                    (invRes.data || []).filter(
                        (i: ItemInventario) => i.tipo !== 'servicio' && !i.requiere_preparacion
                    )
                );
                setProveedores(provRes.data || []);
            } catch (e: any) {
                setError(e.response?.data?.message || 'No se pudo cargar el catálogo.');
            } finally {
                setCargando(false);
            }
        };
        cargar();
    }, []);

    const total = useMemo(() => totalCompra(lineas), [lineas]);
    const lineasValidas = lineas.filter((l) => calcularLinea(l).valida);

    const actualizarLinea = (clave: string, cambios: Partial<LineaCompra>) => {
        setLineas((prev) => prev.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
        setError('');
    };

    const elegirProducto = (clave: string, id: string) => {
        const producto = productos.find((p) => String(p.id) === id);
        actualizarLinea(clave, {
            producto_id: producto ? producto.id : '',
            producto_nombre: producto?.nombre || '',
            // Se propone la presentacion con la que se compro la vez anterior.
            unidades_por_paquete: producto?.unidades_por_paquete && producto.unidades_por_paquete > 1
                ? String(producto.unidades_por_paquete)
                : '',
        });
    };

    const crearProveedor = async () => {
        if (!nuevoProveedor.trim()) return;
        try {
            const res = await api.post('/proveedores', { nombre: nuevoProveedor.trim() });
            setProveedores((prev) => [...prev, res.data]);
            setProveedorId(res.data.id);
            setNuevoProveedor('');
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo crear el proveedor.');
        }
    };

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault();

        if (lineasValidas.length === 0) {
            setError('Agrega al menos un producto con cantidad y precio.');
            return;
        }

        if (pagadoDeCaja && medioPago === 'mixto') {
            const suma = (parseFloat(montoEfectivo) || 0) + (parseFloat(montoYape) || 0);
            if (Math.abs(suma - total) > 0.01) {
                setError(`Efectivo más Yape debe sumar ${soles(total)}.`);
                return;
            }
        }

        setGuardando(true);
        setError('');
        try {
            await api.post('/compras', {
                proveedor_id: proveedorId || null,
                fecha,
                documento: documento.trim() || null,
                observacion: observacion.trim() || null,
                pagado_de_caja: pagadoDeCaja,
                medio_pago: pagadoDeCaja ? medioPago : null,
                monto_efectivo: pagadoDeCaja && medioPago === 'mixto' ? parseFloat(montoEfectivo) || 0 : null,
                monto_yape: pagadoDeCaja && medioPago === 'mixto' ? parseFloat(montoYape) || 0 : null,
                items: lineasValidas.map((l) => ({
                    producto_id: l.producto_id,
                    presentacion: l.presentacion,
                    unidades_por_paquete: l.presentacion === 'unidad' ? 1 : parseInt(l.unidades_por_paquete, 10),
                    cantidad_paquetes: parseInt(l.cantidad_paquetes, 10),
                    precio_paquete: parseFloat(l.precio_paquete),
                })),
            });
            onExito();
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo registrar la compra.');
        } finally {
            setGuardando(false);
        }
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-4xl bg-white border border-emerald-100 rounded-[2rem] animate-in zoom-in-95 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
                <div className="px-8 pt-8 pb-5 border-b border-emerald-100">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                            <ShoppingCart size={22} />
                        </div>
                        <div>
                            <h3 className="text-2xl font-black text-emerald-950 tracking-tight">
                                Nueva <span className="text-emerald-500 italic">compra.</span>
                            </h3>
                            <p className="text-gray-500 text-xs font-bold mt-0.5">
                                Registra la mercadería como la facturó el proveedor; el sistema calcula el costo por unidad.
                            </p>
                        </div>
                    </div>
                </div>

                <form onSubmit={enviar} className="flex-1 overflow-y-auto custom-scrollbar px-8 py-6 space-y-6">
                    {cargando ? (
                        <div className="py-16 flex justify-center">
                            <Loader2 className="animate-spin text-emerald-500" size={28} />
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Campo etiqueta="Proveedor">
                                    <select
                                        value={proveedorId}
                                        onChange={(e) => setProveedorId(e.target.value ? Number(e.target.value) : '')}
                                        className={inputClase}
                                    >
                                        <option value="">Sin especificar</option>
                                        {proveedores.map((p) => (
                                            <option key={p.id} value={p.id}>{p.nombre}</option>
                                        ))}
                                    </select>
                                </Campo>

                                <Campo etiqueta="Fecha">
                                    <input type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputClase} />
                                </Campo>

                                <Campo etiqueta="Factura o boleta">
                                    <input
                                        type="text" value={documento} maxLength={255}
                                        onChange={(e) => setDocumento(e.target.value)}
                                        placeholder="Opcional" className={inputClase}
                                    />
                                </Campo>
                            </div>

                            <div className="flex gap-2">
                                <input
                                    type="text" value={nuevoProveedor}
                                    onChange={(e) => setNuevoProveedor(e.target.value)}
                                    placeholder="¿Proveedor nuevo? Escribe su nombre"
                                    className={`${inputClase} flex-1`}
                                />
                                <button
                                    type="button" onClick={crearProveedor} disabled={!nuevoProveedor.trim()}
                                    className="h-12 px-5 rounded-2xl bg-white border border-emerald-200 text-emerald-700 font-black text-[10px] uppercase tracking-widest hover:bg-emerald-50 disabled:opacity-40 transition-all active:scale-95"
                                >
                                    Agregar
                                </button>
                            </div>

                            <div className="space-y-3">
                                <p className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Productos comprados</p>

                                {lineas.map((linea) => (
                                    <FilaCompra
                                        key={linea.clave}
                                        linea={linea}
                                        productos={productos}
                                        puedeBorrar={lineas.length > 1}
                                        onCambiar={(cambios) => actualizarLinea(linea.clave, cambios)}
                                        onElegirProducto={(id) => elegirProducto(linea.clave, id)}
                                        onBorrar={() => setLineas((prev) => prev.filter((l) => l.clave !== linea.clave))}
                                    />
                                ))}

                                <button
                                    type="button"
                                    onClick={() => setLineas((prev) => [...prev, lineaVacia()])}
                                    className="w-full h-12 rounded-2xl border border-dashed border-emerald-300 text-emerald-700 font-black text-[10px] uppercase tracking-widest hover:bg-emerald-50 transition-all flex items-center justify-center gap-2"
                                >
                                    <Plus size={16} /> Agregar otro producto
                                </button>
                            </div>

                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-4">
                                <label className="flex items-start gap-3 cursor-pointer">
                                    <input
                                        type="checkbox" checked={pagadoDeCaja}
                                        onChange={(e) => setPagadoDeCaja(e.target.checked)}
                                        className="mt-1 w-5 h-5 rounded accent-emerald-600"
                                    />
                                    <span>
                                        <span className="text-sm font-black text-emerald-950 flex items-center gap-2">
                                            <Wallet size={15} /> Pagado con dinero de caja
                                        </span>
                                        <span className="block text-[11px] font-bold text-gray-500 mt-1">
                                            Marca esto solo si el dinero salió de la caja del turno. Se registrará el egreso
                                            automáticamente, así que no vuelvas a anotarlo como gasto.
                                        </span>
                                    </span>
                                </label>

                                {pagadoDeCaja && (
                                    <div className="space-y-3 pl-8">
                                        <div className="flex flex-wrap gap-2">
                                            {(['efectivo', 'yape', 'mixto'] as const).map((m) => (
                                                <button
                                                    key={m} type="button" onClick={() => setMedioPago(m)}
                                                    className={`px-4 h-10 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all ${
                                                        medioPago === m
                                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                                            : 'bg-white text-gray-500 border-emerald-200 hover:border-emerald-400'
                                                    }`}
                                                >
                                                    {m}
                                                </button>
                                            ))}
                                        </div>

                                        {medioPago === 'mixto' && (
                                            <div className="grid grid-cols-2 gap-3">
                                                <Campo etiqueta="Efectivo">
                                                    <input
                                                        type="number" step="0.10" min="0" value={montoEfectivo}
                                                        onChange={(e) => setMontoEfectivo(e.target.value)}
                                                        className={inputClase} placeholder="0.00"
                                                    />
                                                </Campo>
                                                <Campo etiqueta="Yape">
                                                    <input
                                                        type="number" step="0.10" min="0" value={montoYape}
                                                        onChange={(e) => setMontoYape(e.target.value)}
                                                        className={inputClase} placeholder="0.00"
                                                    />
                                                </Campo>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <Campo etiqueta="Observación">
                                <input
                                    type="text" value={observacion} onChange={(e) => setObservacion(e.target.value)}
                                    placeholder="Opcional" className={inputClase}
                                />
                            </Campo>

                            {error && (
                                <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                                    {error}
                                </p>
                            )}
                        </>
                    )}
                </form>

                <div className="px-8 py-5 border-t border-emerald-100 bg-emerald-50/30 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Total de la compra</p>
                        <p className="text-3xl font-black text-emerald-950 tracking-tight leading-tight">{soles(total)}</p>
                        <p className="text-[10px] font-bold text-gray-400 mt-0.5">
                            {lineasValidas.length} {lineasValidas.length === 1 ? 'producto' : 'productos'}
                        </p>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            type="button" onClick={onCerrar}
                            className="h-12 px-6 text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-emerald-900 transition-all"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit" onClick={enviar} disabled={guardando || cargando || lineasValidas.length === 0}
                            className="h-14 px-8 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] uppercase tracking-widest rounded-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {guardando ? <Loader2 className="animate-spin" size={18} /> : 'Registrar compra'}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

const inputClase =
    'w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-sm font-bold text-emerald-950 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all';

const Campo = ({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) => (
    <div className="space-y-1.5">
        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest block">{etiqueta}</label>
        {children}
    </div>
);

const FilaCompra = ({
    linea, productos, puedeBorrar, onCambiar, onElegirProducto, onBorrar,
}: {
    linea: LineaCompra;
    productos: ItemInventario[];
    puedeBorrar: boolean;
    onCambiar: (cambios: Partial<LineaCompra>) => void;
    onElegirProducto: (id: string) => void;
    onBorrar: () => void;
}) => {
    const calculo = calcularLinea(linea);
    const porUnidad = linea.presentacion === 'unidad';

    return (
        <div className="rounded-2xl border border-emerald-100 bg-white p-4 space-y-3">
            <div className="flex gap-2">
                <select
                    value={linea.producto_id}
                    onChange={(e) => onElegirProducto(e.target.value)}
                    className={`${inputClase} flex-1`}
                >
                    <option value="">Elige un producto…</option>
                    {productos.map((p) => (
                        <option key={p.id} value={p.id}>{p.nombre}</option>
                    ))}
                </select>

                {puedeBorrar && (
                    <button
                        type="button" onClick={onBorrar} title="Quitar esta línea"
                        className="w-12 h-12 shrink-0 rounded-2xl bg-white border border-emerald-100 text-gray-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all flex items-center justify-center active:scale-95"
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Campo etiqueta="Presentación">
                    <select
                        value={linea.presentacion}
                        onChange={(e) => onCambiar({ presentacion: e.target.value as Presentacion })}
                        className={inputClase}
                    >
                        {PRESENTACIONES.map((p) => (
                            <option key={p.valor} value={p.valor}>{p.etiqueta}</option>
                        ))}
                    </select>
                </Campo>

                <Campo etiqueta={porUnidad ? 'Unidades' : 'Unidades por paquete'}>
                    <input
                        type="number" min="1" disabled={porUnidad}
                        value={porUnidad ? 1 : linea.unidades_por_paquete}
                        onChange={(e) => onCambiar({ unidades_por_paquete: e.target.value })}
                        className={`${inputClase} disabled:bg-gray-50 disabled:text-gray-400`}
                        placeholder="24"
                    />
                </Campo>

                <Campo etiqueta={porUnidad ? 'Cantidad' : 'Cuántos paquetes'}>
                    <input
                        type="number" min="1" value={linea.cantidad_paquetes}
                        onChange={(e) => onCambiar({ cantidad_paquetes: e.target.value })}
                        className={inputClase} placeholder="1"
                    />
                </Campo>

                <Campo etiqueta={porUnidad ? 'Precio por unidad' : 'Precio del paquete'}>
                    <input
                        type="number" step="0.10" min="0" value={linea.precio_paquete}
                        onChange={(e) => onCambiar({ precio_paquete: e.target.value })}
                        className={inputClase} placeholder="0.00"
                    />
                </Campo>
            </div>

            {/* El calculo se muestra mientras se escribe: es la traduccion de la factura
                del proveedor al costo unitario que el sistema va a guardar. */}
            {calculo.valida && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <span className="text-xs font-black text-emerald-900">
                        = {calculo.unidades} {calculo.unidades === 1 ? 'unidad' : 'unidades'}
                    </span>
                    <span className="text-xs font-black text-emerald-700">
                        {soles(calculo.costoUnitario)} c/u
                    </span>
                    <span className="text-xs font-bold text-gray-500 ml-auto">
                        Subtotal {soles(calculo.subtotal)}
                    </span>
                </div>
            )}
        </div>
    );
};

export default NuevaCompraModal;
