import { useState, useMemo, useRef, useId } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShoppingCart, Timer, X, Search, Check, Plus, CheckCircle2, Minus } from 'lucide-react';
import { Badge, Spinner, Input, Button, BusquedaDiferida } from '../ui';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/useAuthStore';
import { useDialogoModal } from '../../hooks/useDialogoModal';

interface Props {
    ingresoId: number;
    onClose: () => void;
}

interface ConsumoAgregado {
    id: number;
    nombre: string;
    precio: number;
    cantidad: number;
}

function tonoCategoriaConsumo(nombre: string): string {
    const n = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (n.includes('BEBIDA') && n.includes('PREPARADA')) return 'violeta';
    if (n.includes('BEBIDA')) return 'azul';
    if (n.includes('SNACK') || n.includes('COMIDA')) return 'ambar';
    if (n.includes('SERVICIO') || n.includes('ALQUILER')) return 'petroleo';
    if (n.includes('HIGIENE') || n.includes('CUIDADO')) return 'rosa';
    return 'neutro';
}

export function ConsumoModal({ ingresoId, onClose }: Props) {
    const [busqueda, setBusqueda] = useState('');

    // Foco atrapado, scroll de fondo bloqueado y Escape. Esta pantalla es la
    // que mas veces se abre en una jornada y no tenia ninguna de las tres.
    const dialogoRef = useRef<HTMLDivElement>(null);
    const tituloId = useId();
    useDialogoModal({ abierto: true, onCerrar: onClose, ref: dialogoRef });
    const [consumosAgregados, setConsumosAgregados] = useState<ConsumoAgregado[]>([]);

    // States for functional logic
    const [sessionIds, setSessionIds] = useState<Record<number, number[]>>({});
    const [isAdding, setIsAdding] = useState(false);

    // Filter states
    const [selectedCategory, setSelectedCategory] = useState<number | 'ALL'>('ALL');
    const { currentRole } = useAuthStore();
    const isCocina = currentRole?.nombre?.toUpperCase() === 'COCINA';
    const queryClient = useQueryClient();

    const { data: productos, isLoading: loadingProds } = useQuery({
        queryKey: ['productos'],
        queryFn: async () => {
            const res = await api.get('/productos');
            return res.data.data;
        }
    });

    const { data: categorias } = useQuery({
        queryKey: ['categorias'],
        queryFn: async () => {
            const res = await api.get('/categorias');
            return res.data.data;
        }
    });

    const mutation = useMutation({
        mutationFn: (data: any) => api.post('/consumos', data),
        onSuccess: (res, variables) => {
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            queryClient.invalidateQueries({ queryKey: ['timers', 'operativos'] });
            queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
            queryClient.invalidateQueries({ queryKey: ['productos'] });

            // Store the created ID for potential deletion
            const newId = res.data?.data?.id;
            if (newId) {
                setSessionIds(prev => ({
                    ...prev,
                    [variables.producto_id]: [...(prev[variables.producto_id] || []), newId]
                }));
            }

            // Agregar al resumen local
            const prod = productos?.find((p: any) => p.id === variables.producto_id);
            if (prod) {
                const precio = getPrice(prod);
                setConsumosAgregados(prev => {
                    const existing = prev.find(c => c.id === prod.id);
                    if (existing) {
                        return prev.map(c =>
                            c.id === prod.id
                                ? { ...c, cantidad: c.cantidad + 1 }
                                : c
                        );
                    }
                    return [...prev, { id: prod.id, nombre: prod.nombre, precio, cantidad: 1 }];
                });
            }
            toast.success(`✓ ${prod?.nombre || 'Consumo'} agregado`);
            setIsAdding(false);
        },
        onError: () => {
            toast.error('Error al registrar consumo');
            setIsAdding(false);
        }
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => api.delete(`/consumos/${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            queryClient.invalidateQueries({ queryKey: ['timers', 'operativos'] });
            queryClient.invalidateQueries({ queryKey: ['low-stock-alerts'] });
            queryClient.invalidateQueries({ queryKey: ['productos'] });
            toast.success('Consumo eliminado', { icon: '🗑️' });
            setIsAdding(false);
        },
        onError: () => {
            toast.error('Error al eliminar consumo');
            setIsAdding(false);
        }
    });

    const getRecursoId = (prod: any) => {
        if (prod.tipo !== 'SERVICIO') return null;

        const name = prod.nombre.toLowerCase();
        // ID 9 is "Ducha Simple" (Created for showers)
        if (name.includes('ducha')) return 9;

        // ID 5 is "Jacuzzi Principal"
        if (name.includes('jacuzzi')) return 5;

        // ID 3 is "Sauna Pareja 1"
        if (name.includes('pareja')) return 3;

        // ID 11 is "Sillón Masajeador"
        if (name.includes('sillón') || name.includes('sillon')) return 11;

        // Default to ID 1 "Sauna Familiar 1" for standard Sauna or other services
        return 1;
    };

    const isInfiniteStock = (prod: any) => !Boolean(Number(prod.controla_stock));

    const handleAddConsumo = (prod: any) => {
        if (isAdding) return; // Evitar doble click

        // Validar Stock localmente (Solo si NO es infinito y stock <= 0)
        if (!isInfiniteStock(prod) && prod.stock <= 0) {
            toast.error(`'${prod.nombre}' está agotado`);
            return;
        }

        setIsAdding(true);
        mutation.mutate({
            ingreso_id: ingresoId,
            producto_id: prod.id,
            cantidad: 1,
            recurso_id: getRecursoId(prod)
        });
    };

    const handleRemoveConsumo = (prod: any) => {
        if (isAdding) return;
        const currentIds = sessionIds[prod.id] || [];
        if (currentIds.length === 0) return;

        const idToDelete = currentIds[currentIds.length - 1]; // Get last added
        setIsAdding(true);

        deleteMutation.mutate(idToDelete, {
            onSuccess: () => {
                // Update session IDs
                setSessionIds(prev => ({
                    ...prev,
                    [prod.id]: prev[prod.id].slice(0, -1)
                }));
                // Update UI count
                setConsumosAgregados(prev => {
                    return prev.map(c => {
                        if (c.id === prod.id) {
                            return { ...c, cantidad: Math.max(0, c.cantidad - 1) };
                        }
                        return c;
                    }).filter(c => c.cantidad > 0);
                });
            }
            // Error handled in mutation definition
        });
    };

    const getPrice = (prod: any) => {
        if (prod.tipo === 'ALQUILER') return parseFloat(prod.precio_alquiler);
        return parseFloat(prod.precio_venta);
    };

    // Memoizado: el modal abre con la categoría en «Todo», así que son las ~277
    // tarjetas del catálogo. Sin esto se refiltraban en cada render.
    const filteredProds = useMemo(() => {
        const termino = busqueda.toLowerCase();
        return productos?.filter((p: any) => {
            const matchesSearch = p.nombre.toLowerCase().includes(termino);
            const matchesCategory = selectedCategory === 'ALL' || String(p.categoria_id) === String(selectedCategory);
            return matchesSearch && matchesCategory;
        });
    }, [productos, busqueda, selectedCategory]);

    const totalAgregado = consumosAgregados.reduce((sum, c) => sum + (c.precio * c.cantidad), 0);
    const totalItems = consumosAgregados.reduce((sum, c) => sum + c.cantidad, 0);

    return (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-[var(--sauna-overlay)] p-0 sm:p-4">
            {/* Se usa un div y no <Card>: Card envuelve a sus hijos en un contenedor propio,
                así que el flex-col no llegaba al pie y el botón "Finalizar" quedaba fuera de la pantalla. */}
            <div
                ref={dialogoRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={tituloId}
                tabIndex={-1}
                className="bg-sauna-elevated border border-sauna-border sombra-flotante relative overflow-hidden group max-w-4xl w-full h-full sm:h-auto max-h-screen sm:max-h-[90vh] flex flex-col rounded-none sm:rounded-modal outline-none anima-entrada"
            >
                <div className="p-4 sm:p-6 border-b border-sauna-border flex items-center justify-between bg-sauna-control shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-sauna-green text-sauna-on-accent rounded-xl">
                            <ShoppingCart className="w-6 h-6" />
                        </div>
                        <div>
                            <h2 id={tituloId} className="text-xl font-bold text-sauna-ink">Registrar Consumos</h2>
                            <p className="text-sm text-sauna-ink-secondary">Selecciona productos (Click para agregar)</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Cerrar"
                        className="shrink-0 min-w-10 min-h-10 flex items-center justify-center rounded-control text-sauna-ink-muted hover:bg-sauna-border hover:text-sauna-ink transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sauna-green"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Category Tabs */}
                <div className="px-4 sm:px-6 pt-4 pb-2 bg-sauna-surface flex gap-2 overflow-x-auto no-scrollbar shrink-0">
                    <button
                        onClick={() => setSelectedCategory('ALL')}
                        className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-colors border ${selectedCategory === 'ALL'
 ? (isCocina ? 'bg-sauna-warning-soft border-sauna-warning text-sauna-warning' : 'bg-sauna-green-soft border-sauna-green text-sauna-brand-strong') + ' shadow-md'
 : 'bg-sauna-action-neutral text-sauna-ink-secondary border-sauna-border hover:bg-sauna-control'
 }`}
                    >
                        Todo
                    </button>
                    {categorias
                        ?.filter((cat: any) => {
                            // Si es COCINA, mostrar solo categorías de cocina
                            if (isCocina) {
                                const hidden = [
                                    'alquiler',
                                    'desechables',
                                    'insumos cocina',
                                    'limpieza',
                                    'productos migrados',
                                    'snacks',
                                    'utensilios'
                                ];
                                return !hidden.includes(cat.nombre.toLowerCase()) && (cat.ubicacion === 'COCINA' || [3, 1, 13].includes(cat.id));
                            }
                            // Para RECEPCION/ADMIN: mostrar solo categorías de recepción
                            const catLoc = cat.ubicacion || 'RECEPCION';
                            return catLoc === 'RECEPCION' || cat.id === 4 || cat.id === 1; // ID 4=Servicios, 1=Alquiler
                        })
                        .sort((a: any, b: any) => {
                            const order: Record<string, number> = {
                                'BEBIDAS': 1,
                                'SNACKS': 2,
                                'ALQUILER': 3,
                                'SERVICIOS': 4,
                                'HIGIENE Y CUIDADO': 5
                            };
                            return (order[a.nombre.toUpperCase()] || 99) - (order[b.nombre.toUpperCase()] || 99);
                        })
                        .map((cat: any) => (
                            <button
                                key={cat.id}
                                onClick={() => setSelectedCategory(cat.id)}
                                data-tono={tonoCategoriaConsumo(cat.nombre)}
                                aria-pressed={selectedCategory === cat.id}
                                className="categoria-inventario px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-colors border border-transparent"
                            >
                                {cat.nombre}
                            </button>
                        ))}
                </div>

                <div className="px-4 sm:px-6 py-4 bg-sauna-surface border-b border-sauna-border shrink-0">
                    <BusquedaDiferida onBuscar={setBusqueda}>
                        {(texto, setTexto) => (
                            <Input
                                placeholder="Buscar producto..."
                                value={texto}
                                onChange={(e) => setTexto(e.target.value)}
                                icon={<Search className="w-5 h-5 text-sauna-ink-muted" />}
                                className="w-full text-lg"
                                autoFocus
                            />
                        )}
                    </BusquedaDiferida>
                </div>

                <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-sauna-control/30">
                    {loadingProds ? (
                        <div className="col-span-full py-20 flex justify-center"><Spinner /></div>
                    ) : (
                        filteredProds?.map((prod: any) => {
                            const agregado = consumosAgregados.find(c => c.id === prod.id);
                            return (
                                // Tarjeta con markup propio y no <Card>: Card trae
                                // `overflow-hidden`, y con el la grilla dimensiona la fila por el
                                // minimo (solo el relleno): la tarjeta quedaba en 50px y se comian
                                // el nombre y la linea de stock. Sin el mide sus 170px.
                                <div
                                    key={prod.id}
                                    onClick={() => handleAddConsumo(prod)}
                                    className={`relative flex flex-col gap-3 p-4 md:p-6 rounded-modal border bg-sauna-surface group transition-colors
                                        ${agregado ? 'ring-2 ring-sauna-green border-sauna-green' : 'border-sauna-border'}
                                        ${!isInfiniteStock(prod) && prod.stock <= 0
                                            ? 'opacity-50 grayscale pointer-events-none'
                                            : 'cursor-pointer hover:border-sauna-green'}
                                    `}
                                >
                                    {/* Cantidad Badge */}
                                    {agregado && (
                                        <div className="absolute -top-2 -right-2 w-7 h-7 bg-sauna-green text-sauna-on-accent rounded-full flex items-center justify-center text-sm font-bold shadow-lg z-10">
                                            {agregado.cantidad}
                                        </div>
                                    )}

                                    {/* Remove Button (Undo) */}
                                    {agregado && sessionIds[prod.id]?.length > 0 && (
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation(); // Prevent Adding
                                                handleRemoveConsumo(prod);
                                            }}
                                            className="absolute -top-2 -left-2 w-7 h-7 bg-sauna-danger-strong text-sauna-on-accent rounded-full flex items-center justify-center shadow-lg hover:bg-sauna-danger-strong/85 transition-colors z-20"
                                            title="Deshacer último agregado"
                                        >
                                            <Minus className="w-4 h-4" />
                                        </button>
                                    )}

                                    <div className="flex justify-between items-start">
                                        <Badge variant={prod.tipo === 'VENTA' ? 'success' : prod.tipo === 'ALQUILER' ? 'warning' : 'info'}>
                                            {prod.tipo}
                                        </Badge>
                                        <span className="font-bold text-sauna-ink text-lg">S/ {getPrice(prod).toFixed(2)}</span>
                                    </div>
                                    <h3 className="font-bold text-sauna-ink text-base group-hover:text-sauna-green transition-colors line-clamp-2">
                                        {prod.nombre}
                                    </h3>

                                    <div className="mt-auto pt-3 border-t border-sauna-border flex justify-between items-center text-xs text-sauna-ink-muted font-medium uppercase tracking-wider">
                                        <span className={!isInfiniteStock(prod) && prod.stock <= 0 ? 'text-sauna-danger font-bold' : ''}>
                                            {!isInfiniteStock(prod) && prod.stock <= 0 ? 'AGOTADO' : `Stock: ${isInfiniteStock(prod) ? '∞' : prod.stock}`}
                                        </span>
                                        <div className={`p-2 rounded-control transition-colors ${agregado
 ? 'bg-sauna-accent text-sauna-on-accent'
 : !isInfiniteStock(prod) && prod.stock <= 0
 ? 'bg-sauna-border text-sauna-ink-muted'
 : 'bg-sauna-control text-sauna-ink-muted group-hover:bg-sauna-accent group-hover:text-sauna-on-accent'
 }`}>
                                            {agregado ? <Check className="w-4 h-4" /> : isInfiniteStock(prod) ? <Timer className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                    {filteredProds?.length === 0 && !loadingProds && (
                        <div className="col-span-full py-10 text-center text-sauna-ink-muted">
                            No se encontraron productos
                        </div>
                    )}
                </div>

                {/* Resumen y botón de finalizar */}
                <div className="p-4 border-t border-sauna-border bg-sauna-surface shrink-0 pb-safe">
                    {consumosAgregados.length > 0 ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6">
                            <div className="flex-1 min-w-0">
                                {/* El nombre se recorta con ellipsis por CSS y no cortando la cadena:
                                    asi el chip se adapta al ancho disponible en vez de partir
                                    siempre a los 15 caracteres. */}
                                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                    {consumosAgregados.slice(0, 3).map(c => (
                                        <span
                                            key={c.id}
                                            title={`${c.cantidad}x ${c.nombre}`}
                                            className="inline-flex items-center gap-1.5 max-w-[190px] py-1 pl-1 pr-3 rounded-full bg-sauna-green-soft border border-sauna-green/20"
                                        >
                                            <span className="shrink-0 w-5 h-5 rounded-full bg-sauna-green text-sauna-on-accent flex items-center justify-center text-xs font-bold">
                                                {c.cantidad}
                                            </span>
                                            <span className="truncate text-sm font-semibold text-sauna-green">
                                                {c.nombre}
                                            </span>
                                        </span>
                                    ))}
                                    {consumosAgregados.length > 3 && (
                                        <span className="text-sm font-semibold text-sauna-ink-muted">
                                            +{consumosAgregados.length - 3} más
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-sauna-ink-secondary">
                                    {totalItems} producto{totalItems !== 1 ? 's' : ''} agregado{totalItems !== 1 ? 's' : ''}
                                </p>
                            </div>
                            <div className="flex items-center justify-between gap-4 sm:justify-end shrink-0">
                                <div className="text-left sm:text-right">
                                    <p className="text-sm font-semibold uppercase tracking-wider text-sauna-ink-muted">Total</p>
                                    <p className="text-xl font-bold text-sauna-ink leading-tight">S/ {totalAgregado.toFixed(2)}</p>
                                </div>
                                <Button
                                    onClick={onClose}
                                    icon={<CheckCircle2 className="w-5 h-5" />}
                                    className="shrink-0 px-6 py-3 bg-sauna-green"
                                >
                                    Finalizar
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center justify-between">
                            <p className="text-sm text-sauna-ink-muted">
                                Haz clic en los productos para agregarlos a la cuenta
                            </p>
                            <Button
                                variant="secondary"
                                onClick={onClose}
                            >
                                Cerrar sin agregar
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
