// frontend/src/components/layout/Header.tsx
import { useState, useEffect, useRef } from 'react';
import { Bell, User, ChevronDown, LogOut, Settings, PackageX, Menu, Wallet } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios.config';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { useEsAdmin } from '../../hooks/useEsAdmin';
import { DESTINOS, esCocina } from './navegacion';
import { SelectorTema } from './SelectorTema';
import { SelectorLetra } from './SelectorLetra';
import { useAlertasStock } from '../../hooks/useAlertasStock';

export function Header({ onMenuClick }: { onMenuClick?: () => void }) {
    const { user, currentRole, logout } = useAuthStore();
    const [isNotifOpen, setIsNotifOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const esAdmin = useEsAdmin();
    const queryClient = useQueryClient();

    // Cocina no maneja dinero ni stock: ni caja ni alertas de reposición.
    const operaCaja = !esCocina(currentRole?.nombre);

    const notifRef = useRef<HTMLDivElement>(null);
    const profileRef = useRef<HTMLDivElement>(null);

    const { data: lowStockProducts } = useAlertasStock();

    /**
     * Estado de la caja, visible de forma permanente para quien la opera.
     *
     * La ficha de Caja pide que Recepción no tenga que ir a buscarlo: si intenta
     * cobrar con la caja cerrada, el sistema debe habérselo dicho antes. Comparte
     * `queryKey` con la pantalla de Caja y con `precargarRuta`, así que al abrir
     * o cerrar sesión de caja este indicador se refresca con ellas.
     */
    const { data: sesionCaja } = useQuery({
        queryKey: ['caja-sesion'],
        queryFn: async () => (await api.get('/caja/sesion-actual')).data.data,
        refetchInterval: 5000,
        enabled: operaCaja,
    });

    const cajaAbierta = Boolean(sesionCaja);
    const destinoActual = DESTINOS
        .filter((destino) => location.pathname === destino.path || location.pathname.startsWith(`${destino.path}/`))
        .sort((a, b) => b.path.length - a.path.length)[0];

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
                setIsNotifOpen(false);
            }
            if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
                setIsProfileOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = () => {
        logout();
        queryClient.clear();
        navigate('/login');
    };

    return (
        <header className="sticky top-0 z-20 flex h-[69px] shrink-0 items-center justify-between gap-3 border-b border-sauna-border bg-sauna-surface px-4 print:hidden sm:px-6 lg:px-[30px]">
            <div className="flex items-center gap-3 min-w-0">
                {/* Abre la sidebar como drawer por debajo de lg */}
                <button
                    type="button"
                    onClick={onMenuClick}
                    className="-ml-1 grid size-10 shrink-0 place-items-center rounded-[9px] text-sauna-ink-secondary hover:bg-sauna-control hover:text-sauna-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sauna-green lg:hidden"
                    aria-label="Abrir menú"
                >
                    <Menu className="size-5" />
                </button>

                <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-sauna-ink-muted">Sauna Tropical</p>
                    <h1 className="truncate text-sm font-bold tracking-[-0.01em] text-sauna-ink sm:text-base">
                        {destinoActual?.label ?? 'Panel de gestión'}
                    </h1>
                </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {/* Estado de caja */}
                {operaCaja && (
                    <NavLink
                        to="/caja"
                        className={clsx(
                            'flex h-9 items-center gap-2 rounded-[9px] border px-3 text-sm font-semibold',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sauna-green',
                            cajaAbierta
                                ? 'bg-sauna-green-soft border-sauna-green/20 text-sauna-green'
                                : 'bg-sauna-control border-sauna-border text-sauna-ink-secondary'
                        )}
                        title={cajaAbierta ? 'Caja abierta' : 'Caja cerrada'}
                    >
                        <Wallet className="size-4 shrink-0" />
                        <span className="hidden sm:inline">{cajaAbierta ? 'Caja abierta' : 'Caja cerrada'}</span>
                    </NavLink>
                )}

                {/* Alertas de stock */}
                {operaCaja && (
                    <div className="relative" ref={notifRef}>
                        <button
                            type="button"
                            onClick={() => setIsNotifOpen(!isNotifOpen)}
                            aria-label="Alertas de stock"
                            aria-expanded={isNotifOpen}
                            className="relative grid size-9 place-items-center rounded-[9px] text-sauna-ink-secondary hover:bg-sauna-control hover:text-sauna-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sauna-green"
                        >
                            <Bell className="size-4" />
                            {lowStockProducts && lowStockProducts.length > 0 && (
                                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-sauna-danger text-sauna-on-accent text-xs font-semibold rounded-full flex items-center justify-center cifras">
                                    {lowStockProducts.length}
                                </span>
                            )}
                        </button>

                        {isNotifOpen && (
                            <div className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:w-88 mt-2 rounded-card border border-sauna-border bg-sauna-elevated sombra-menu overflow-hidden">
                                <div className="px-4 py-3 border-b border-sauna-border">
                                    <h2 className="text-sm font-semibold text-sauna-ink">Alertas de stock</h2>
                                </div>
                                <div className="max-h-80 overflow-y-auto custom-scrollbar p-1.5">
                                    {lowStockProducts && lowStockProducts.length > 0 ? (
                                        lowStockProducts.map((p: any) => (
                                            <button
                                                type="button"
                                                key={p.id}
                                                onClick={() => { navigate('/productos'); setIsNotifOpen(false); }}
                                                className="flex w-full items-center gap-3 rounded-control p-2.5 text-left hover:bg-sauna-control"
                                            >
                                                <span className="p-2 bg-sauna-control rounded-control text-sauna-danger shrink-0">
                                                    <PackageX size={16} />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block font-medium text-sauna-ink text-sm truncate">{p.nombre}</span>
                                                    <span className="block text-sm text-sauna-ink-secondary cifras">
                                                        {p.stock} unidad(es) restante(s)
                                                    </span>
                                                </span>
                                            </button>
                                        ))
                                    ) : (
                                        // Sin stock bajo es una buena noticia, no un vacío que
                                        // explicar: se enuncia y se acaba.
                                        <p className="p-6 text-center text-sauna-ink-muted text-sm">
                                            Todo el stock está por encima del mínimo
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Usuario. `Cerrar sesión` vive aquí dentro: es poco frecuente y no
                    debe competir con la operación diaria. */}
                <div className="relative" ref={profileRef}>
                    <button
                        type="button"
                        onClick={() => setIsProfileOpen(!isProfileOpen)}
                        aria-expanded={isProfileOpen}
                        className="flex h-9 items-center gap-2 rounded-[9px] border border-sauna-border py-1 pr-2 pl-1 hover:bg-sauna-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sauna-green"
                    >
                        <span className="w-6 h-6 rounded-full flex items-center justify-center bg-sauna-green text-sauna-on-accent shrink-0">
                            <User className="w-3.5 h-3.5" />
                        </span>
                        <span className="hidden sm:block text-left">
                            <span className="block text-sm font-medium leading-tight text-sauna-ink">
                                {user?.nombre_completo?.split(' ')[0] || 'Usuario'}
                            </span>
                            <span className="block text-sm leading-tight text-sauna-ink-muted">
                                {currentRole?.nombre || 'Sin rol'}
                            </span>
                        </span>
                        <ChevronDown className="w-4 h-4 text-sauna-ink-muted shrink-0" />
                    </button>

                    {isProfileOpen && (
                        <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-card border border-sauna-border bg-sauna-elevated sombra-menu py-1.5 overflow-hidden">
                            <SelectorTema />

                            <div className="my-1.5 border-t border-sauna-border" />

                            <SelectorLetra />

                            <div className="my-1.5 border-t border-sauna-border" />

                            {/* La comprobación anterior era `=== 'ADMIN'`, un nombre de rol
                                que no existe en la base: el enlace nunca aparecía.
                                `useEsAdmin()` es la condición que ya usan Caja e Historial. */}
                            {esAdmin && (
                                <NavLink
                                    to="/admin/configuracion"
                                    onClick={() => setIsProfileOpen(false)}
                                    className="w-full text-left px-4 py-2.5 text-sm flex items-center gap-3 transition-colors duration-150 text-sauna-ink-secondary hover:bg-sauna-control hover:text-sauna-ink"
                                >
                                    <Settings className="w-4 h-4" />
                                    Configuración
                                </NavLink>
                            )}

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="w-full text-left px-4 py-2.5 text-sm flex items-center gap-3 transition-colors duration-150 text-sauna-danger hover:bg-sauna-control"
                            >
                                <LogOut className="w-4 h-4" />
                                Cerrar sesión
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
