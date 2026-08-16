import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCaja } from '../../context/CajaContext';
import {
    LogOut,
    User as UserIcon,
    LayoutDashboard,
    Users,
    Box,
    ClipboardList,
    Archive,
    DollarSign,
    Plus,
    ShoppingCart,
    Wallet,
    AlertTriangle,
    CheckCircle2,
    Activity,
    LineChart,
    Package,
    GlassWater,
    Check,
    Clock,
    Waves,
    Calendar,
    Flame,
    TrendingUp,
    Shield,
    Droplets,
    Banknote,
    UserPlus,
    Receipt,
    Lock,
    Key,
    Settings,
    X
} from 'lucide-react';
import DuchasActivasPanel from './DuchasActivasPanel';
import NuevaDuchaModal from './NuevaDuchaModal';
import DuchaAlertModal from './DuchaAlertModal';
import api from '../../api/axios';
import AperturaCajaModal from './AperturaCajaModal';
import NuevoIngresoModal from './NuevoIngresoModal';
import RegistrarGastoModal from './RegistrarGastoModal';
import RegistrarIngresoModal from './RegistrarIngresoModal';
import CierreCajaModal from './CierreCajaModal';
import InventarioModulo from './InventarioModulo';
import ClientesModulo from './ClientesModulo';
import CajaModulo from './CajaModulo';
import VentaDirectaModal from './VentaDirectaModal';
import UsuariosModulo from './UsuariosModulo';
import ConfiguracionModulo from './ConfiguracionModulo';
import BuscadorLlaveModal from './BuscadorLlaveModal';

// Reportes arrastra recharts + jspdf (lo mas pesado del bundle) y es de uso administrativo:
// se carga aparte para que la caja arranque rapido. Se precarga apenas el navegador esta
// ocioso, asi el modulo ya esta en cache cuando el internet del local falle.
const ReportesModulo = lazy(() => import('./ReportesModulo'));

const CargandoModulo = () => (
    <div className="flex flex-col items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mb-3" />
        <p className="text-[10px] font-black uppercase tracking-widest animate-pulse text-emerald-600">Cargando modulo...</p>
    </div>
);

const DashboardPage = () => {
    const { user, logout } = useAuth();
    const { abierta, loading: cajaLoading, balance, visitasActivasCount, refrescarEstado, caja } = useCaja();

    const [showNuevoIngreso, setShowNuevoIngreso] = useState(false);
    const [showRegistrarGasto, setShowRegistrarGasto] = useState(false);
    const [showRegistrarIngreso, setShowRegistrarIngreso] = useState(false);
    const [showCierreCaja, setShowCierreCaja] = useState(false);
    const [showVentaDirecta, setShowVentaDirecta] = useState(false);
    const [showBuscadorLlave, setShowBuscadorLlave] = useState(false);
    const [activeAlert, setActiveAlert] = useState<any>(null);
    const [showNuevaDucha, setShowNuevaDucha] = useState(false);
    const [duchasActivas, setDuchasActivas] = useState<any[]>([]);
    const [showVentasAll, setShowVentasAll] = useState(false);
    const [activeTab, setActiveTab] = useState('dashboard');

    const [stats, setStats] = useState<any>({
        servicios_hoy: 0,
        alertas_stock: 0,
        alertas_stock_detalle: [],
        actividad_reciente: [],
        grafico_ingresos: [],
        grafico_categorias: [],
        pedidos_pendientes: []
    });
    const [statsLoading, setStatsLoading] = useState(true);

    // Precarga de Reportes cuando el navegador esta ocioso: no retrasa el arranque y deja el
    // chunk en cache antes de que se necesite, que aqui la conexion se cae seguido.
    useEffect(() => {
        const precargar = () => { import('./ReportesModulo'); };
        const idle = (window as any).requestIdleCallback;
        if (typeof idle === 'function') {
            const id = idle(precargar, { timeout: 10000 });
            return () => (window as any).cancelIdleCallback?.(id);
        }
        const timer = setTimeout(precargar, 4000);
        return () => clearTimeout(timer);
    }, []);

    const fetchStats = async () => {
        try {
            const res = await api.get('/dashboard/stats');
            setStats(res.data);
            if (res.data.duchas_activas) {
                setDuchasActivas(res.data.duchas_activas);
            }
        } catch (error) {
            console.error('Error al cargar stats:', error);
        } finally {
            setStatsLoading(false);
        }
    };

    /**
     * Atajos de teclado para las acciones de venta más repetidas.
     * No disparan si el foco está en un campo de texto ni si ya hay un modal abierto,
     * para no interrumpir a quien está escribiendo un DNI o un monto.
     */
    const hayModalAbierto = showNuevoIngreso || showRegistrarGasto || showRegistrarIngreso ||
        showCierreCaja || showVentaDirecta || showBuscadorLlave || showNuevaDucha ||
        showVentasAll || !!activeAlert;

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
            if (hayModalAbierto || !abierta) return;

            const acciones: Record<string, () => void> = {
                F1: () => setShowBuscadorLlave(true),
                F2: () => setShowVentaDirecta(true),
                F3: () => setShowNuevoIngreso(true),
                F4: () => setShowRegistrarGasto(true),
            };

            const accion = acciones[e.key];
            if (accion) {
                e.preventDefault();
                accion();
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [hayModalAbierto, abierta]);

    const handleEntregar = async (id: number) => {
        setStats((prev: any) => ({
            ...prev,
            pedidos_pendientes: prev.pedidos_pendientes?.filter((p: any) => p.id !== id) || []
        }));
        try {
            await api.patch(`/consumos/${id}/entregar`);
            fetchStats();
        } catch (error: any) {
            console.error('Error al entregar pedido:', error);
            alert('Error al entregar pedido: ' + (error.response?.data?.message || error.message));
            fetchStats();
        }
    };

    const handleFinalizarDucha = (id: number) => {
        setDuchasActivas(prev => prev.filter(d => d.id !== id));
    };

    const handleEliminarDucha = async (id: number) => {
        try {
            if (window.confirm('Â¿EstÃ¡s seguro de que deseas eliminar este registro de ducha (por error)?')) {
                await api.delete(`/consumos/${id}`);
                fetchStats();
            }
        } catch (error: any) {
            console.error('Error al eliminar ducha:', error);
            alert('Error al eliminar ducha: ' + (error.response?.data?.message || error.message));
        }
    };

    const handleIniciarDucha = async (id: number) => {
        try {
            await api.post(`/consumos/${id}/iniciar`);
            fetchStats();
        } catch (error: any) {
            console.error('Error al iniciar ducha:', error);
            fetchStats();
        }
    };

    const handleDuchaAlert = (ducha: any, timeLeft: number) => {
        setActiveAlert({ ...ducha, timeLeft });
    };

    useEffect(() => {
        if (abierta) {
            fetchStats();
            const interval = setInterval(fetchStats, 30000);
            return () => clearInterval(interval);
        }
    }, [abierta, activeTab]);

    if (cajaLoading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-[#0c0c1d]">
                <div className="w-24 h-24 rounded-3xl bg-white flex items-center justify-center animate-pulse shadow-2xl shadow-emerald-500/20 overflow-hidden border-2 border-emerald-100">
                    <img src="/logo-sauna.jpg" alt="Sauna Vida" className="w-full h-full object-cover" />
                </div>
                <p className="text-amber-300/60 font-bold tracking-[0.3em] text-xs uppercase">Cargando Sistema...</p>
            </div>
        );
    }

    const capPercent = Math.round((visitasActivasCount / 30) * 100);
    // Usar directamente los ingresos de ventas de esta caja sin restar los egresos
    const ingresosHoy = stats?.ingresos_caja_actual !== undefined 
        ? stats.ingresos_caja_actual 
        : (balance - (caja?.monto_inicial || 0));
        
    const ingresosAyer = stats?.grafico_ingresos?.[5]?.ingresos || 0;
    
    let porcentajeAyerText = '0% vs ayer';
    let porcentajeAyerColor = 'text-white/40';
    if (ingresosAyer > 0) {
        const pct = ((ingresosHoy - ingresosAyer) / ingresosAyer) * 100;
        if (pct > 0) {
            porcentajeAyerText = `+${pct.toFixed(0)}% vs ayer`;
            porcentajeAyerColor = 'text-[#4ade80]';
        } else if (pct < 0) {
            porcentajeAyerText = `${pct.toFixed(0)}% vs ayer`;
            porcentajeAyerColor = 'text-rose-400';
        } else {
            porcentajeAyerText = 'Igual que ayer';
        }
    } else if (ingresosHoy > 0) {
        porcentajeAyerText = '+100% vs ayer';
        porcentajeAyerColor = 'text-[#4ade80]';
    }

    return (
        <div className="h-screen overflow-hidden text-gray-900 font-sans selection:bg-emerald-500/20 flex flex-row relative" style={{ fontFamily: "'Inter', 'Segoe UI', sans-serif" }}>
            {/* Background â€” Verde Menta: color sÃ³lido claro, cero costo GPU */}
            <div className="absolute inset-0" style={{background: '#e0f5ee'}}></div>

            {!abierta && activeTab === 'dashboard' && <AperturaCajaModal />}

            {/* â•â•â• TOP BAR â€” Warm Amber Glass Style â•â•â• */}
            {/* Navbar — Verde Menta Claro con Acento */}
            {/* ═╦═ SIDEBAR ═╦═
                El hueco en el flujo mide siempre 72px; el nav flota encima al expandirse,
                así el contenido nunca se desplaza. La navegación vive en el eje vertical,
                donde el espacio sobra: 7 tabs × 56px = 392px de ~800px disponibles. */}
            <div className="hidden lg:block w-[72px] shrink-0 relative z-[110]">
                <nav className="group absolute inset-y-0 left-0 w-[72px] hover:w-[210px] transition-[width] duration-200 ease-out overflow-hidden flex flex-col border-r shadow-[4px_0_20px_rgba(0,0,0,0.06)]" style={{backgroundColor: '#d1fae5', borderRightColor: '#6ee7b7'}}>

                    {/* Marca */}
                    <div className="h-16 flex items-center gap-3 px-3 shrink-0 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
                        <div className="w-12 h-12 shrink-0 rounded-xl bg-white flex items-center justify-center shadow-sm border border-[#6ee7b7] overflow-hidden">
                            <img src="/logo-sauna.jpg" alt="Sauna Vida" className="w-full h-full object-cover" />
                        </div>
                        <h1 className="text-xl font-black tracking-tighter leading-none whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200" style={{color: '#064e3b'}}>SAUNA<span style={{color: '#059669'}}>VIDA</span></h1>
                    </div>

                    <div className="h-px mx-3 bg-[#6ee7b7]/50 shrink-0"></div>

                    {/* Navegación */}
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar flex flex-col gap-1 p-3">
                        <TabButton icon={<LayoutDashboard size={18} strokeWidth={2.5} />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
                        <TabButton icon={<Users size={18} strokeWidth={2.5} />} label="Clientes" active={activeTab === 'clientes'} onClick={() => setActiveTab('clientes')} />
                        <TabButton icon={<Package size={18} strokeWidth={2.5} />} label="Inventario" active={activeTab === 'inventario'} onClick={() => setActiveTab('inventario')} />
                        <TabButton icon={<LineChart size={18} strokeWidth={2.5} />} label="Reportes" active={activeTab === 'reportes'} onClick={() => setActiveTab('reportes')} />
                        <TabButton icon={<Archive size={18} strokeWidth={2.5} />} label="Cajas" active={activeTab === 'cajas'} onClick={() => setActiveTab('cajas')} />
                        {((user as any)?.rol === 'Administrador' || (user as any)?.rol === 'Admin') && (
                            <TabButton icon={<UserIcon size={18} strokeWidth={2.5} />} label="Usuarios" active={activeTab === 'usuarios'} onClick={() => setActiveTab('usuarios')} />
                        )}
                        <TabButton icon={<Settings size={18} strokeWidth={2.5} />} label="Ajustes" active={activeTab === 'configuracion'} onClick={() => setActiveTab('configuracion')} />
                    </div>

                    {/* Usuario + salir */}
                    <div className="shrink-0 p-3 border-t border-[#6ee7b7]/50">
                        <div className="flex items-center gap-3 px-[3px] mb-2">
                            <div className="w-[42px] h-[42px] shrink-0 rounded-xl bg-white border border-[#6ee7b7] flex items-center justify-center" style={{color: '#059669'}}>
                                <UserIcon size={18} strokeWidth={2.5} />
                            </div>
                            <div className="flex flex-col justify-center min-w-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                <span className="font-black text-[12px] leading-tight capitalize truncate whitespace-nowrap" style={{color: '#064e3b'}}>{user?.name || 'Administrador'}</span>
                                <span className="text-[9px] font-black uppercase tracking-widest whitespace-nowrap" style={{color: '#059669'}}>{(user as any)?.rol || 'Recepcionista'}</span>
                            </div>
                        </div>
                        <button
                            onClick={logout}
                            aria-label="Cerrar sesión"
                            className="w-full flex items-center gap-3 px-[15px] py-3 rounded-xl transition-all border active:scale-95 hover:bg-rose-50"
                            style={{color: '#ef4444', borderColor: '#fca5a5', background: '#fff'}}
                        >
                            <LogOut size={18} className="shrink-0" />
                            <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">Cerrar Sesión</span>
                        </button>
                    </div>
                </nav>
            </div>

            {/* ═╦═ COLUMNA DERECHA: barra de acciones + contenido ═╦═ */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">

                {/* Acciones rápidas: disponibles desde CUALQUIER módulo, no solo el dashboard */}
                <header className="relative z-[100] h-16 px-3 lg:px-5 flex items-center justify-between gap-3 shrink-0 border-b shadow-[0_4px_20px_rgba(0,0,0,0.06)]" style={{backgroundColor: '#d1fae5', borderBottomColor: '#6ee7b7'}}>
                    <div className="flex items-center gap-2 min-w-0 overflow-x-auto custom-scrollbar">
                        <QuickAction icon={<Key size={18} strokeWidth={2.5} />} label="Buscar Llave" hotkey="F1" onClick={() => setShowBuscadorLlave(true)} variant="sky" />
                        <QuickAction icon={<ShoppingCart size={18} strokeWidth={2.5} />} label="Venta Rápida" hotkey="F2" onClick={() => setShowVentaDirecta(true)} variant="purple" />
                        <QuickAction icon={<UserPlus size={18} strokeWidth={2.5} />} label="Nuevo Ingreso" hotkey="F3" onClick={() => setShowNuevoIngreso(true)} variant="sky" />
                        <QuickAction icon={<Banknote size={18} strokeWidth={2.5} />} label="Gasto" hotkey="F4" onClick={() => setShowRegistrarGasto(true)} variant="amber" />
                        <QuickAction icon={<Lock size={18} strokeWidth={2.5} />} label="Cerrar Caja" onClick={() => setShowCierreCaja(true)} variant="rose" />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="hidden md:flex items-center gap-2.5 px-3 py-2 rounded-xl border" style={{background: '#ffffff', borderColor: '#6ee7b7'}}>
                            <div className="w-2 h-2 rounded-full animate-pulse" style={{background: '#059669', boxShadow: '0 0 10px rgba(5,150,105,0.4)'}}></div>
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] whitespace-nowrap" style={{color: '#065f46'}}>Sesión #{caja?.id || '2'}</span>
                        </div>
                        <button
                            onClick={logout}
                            aria-label="Cerrar sesión"
                            className="lg:hidden p-2.5 rounded-xl border active:scale-95"
                            style={{color: '#ef4444', borderColor: '#fca5a5', background: '#fff'}}
                        >
                            <LogOut size={16} />
                        </button>
                    </div>
                </header>

            {/* ═╦═ MAIN CONTENT ═╦═ */}
            <main className={`flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden transition-all duration-300 ${(!abierta && activeTab === 'dashboard') ? 'blur-md pointer-events-none' : ''}`}>

                {activeTab === 'dashboard' && (
                    <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar relative z-10 flex flex-col p-8 pb-32 gap-8">

                        {/* Título del módulo. Las acciones rápidas ahora viven en la barra
                            superior, disponibles desde cualquier pantalla. */}
                        <div className="flex items-center gap-3 shrink-0 px-2 lg:px-0">
                            <h2 className="text-xl font-black text-emerald-950 tracking-tight">Panel de Control</h2>
                            <span className="text-[9px] font-bold text-emerald-700 uppercase tracking-widest mt-1">
                                {new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
                            </span>
                        </div>

                        {/* â”€â”€ Row 2: Resumen del DÃ­a â€” Premium Stats â”€â”€ */}
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 shrink-0">
                            <StatCard 
                                label="Clientes activos" 
                                value={visitasActivasCount} 
                                subtext={`${duchasActivas.length} en jacuzzi/ducha`} 
                                icon={<Users size={20} />}
                                color="amber"
                            />
                            <StatCard 
                                label="Ingresos del dÃ­a" 
                                value={`S/ ${ingresosHoy.toFixed(0)}`} 
                                subtext={porcentajeAyerText}
                                subtextColor={porcentajeAyerColor}
                                icon={<TrendingUp size={20} />}
                                color="emerald"
                            />
                            <StatCard 
                                label="Caja actual" 
                                value={`S/ ${balance.toFixed(0)}`} 
                                subtext={`Apertura: S/ ${caja?.monto_inicial || 0}`}
                                icon={<Wallet size={20} />}
                                color="sky"
                            />
                            <StatCard 
                                label="Llaves pendientes" 
                                value={stats?.llaves_pendientes || 0} 
                                subtext="por devolver al control"
                                icon={<Key size={20} />}
                                color={stats?.llaves_pendientes > 0 ? 'orange' : 'white'}
                                highlight={stats?.llaves_pendientes > 0}
                            />
                        </div>

                        {/* â”€â”€ UNIFIED COMMAND CENTER GRID â”€â”€ */}
                        <div className="flex flex-col gap-4 shrink-0 mb-8">
                            <h3 className="text-[10px] font-black text-emerald-700 uppercase tracking-[0.4em] px-3">Monitor en Tiempo Real</h3>
                            
                            {/* Layout de 12 columnas */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 auto-rows-max">
                                {/* 1. Servicios (Col-span 4) */}
                                <div className="lg:col-span-4 lg:order-3 min-h-[250px] overflow-hidden group/card relative rounded-[2.5rem] p-8 flex flex-col gap-6 bg-white border border-sky-200 shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex items-center justify-between relative z-10">
                                        <h4 className="text-sm font-black uppercase tracking-widest leading-none text-sky-700">Servicios</h4>
                                        <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-sky-50 border-sky-200 text-sky-600">
                                            <Activity size={20} />
                                        </div>
                                    </div>
                                    <div className="flex-1 flex flex-col justify-center gap-5 relative z-10">
                                        {stats?.servicios_breakdown?.map((s: any, i: number) => {
                                            const w = Math.min((s.cantidad / 20) * 100, 100);
                                            return (
                                                <div key={i} className="flex flex-col gap-2">
                                                    <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-tighter text-gray-800">
                                                        <span>{s.nombre}</span>
                                                        <span className="text-sky-600">{s.cantidad}</span>
                                                    </div>
                                                    <div className="h-2 w-full rounded-full overflow-hidden bg-sky-100">
                                                        <div className="h-full rounded-full bg-sky-500" style={{width: `${w}%`}}></div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {(!stats?.servicios_breakdown || stats.servicios_breakdown.length === 0) && (
                                            <div className="text-[10px] font-black text-center uppercase tracking-widest italic py-4 text-gray-400">Sin registros</div>
                                        )}
                                    </div>
                                </div>



                                {/* Card Ventas Barra */}
                                <div className="lg:col-span-4 lg:order-4 min-h-[250px] overflow-hidden group/card relative rounded-[2.5rem] p-8 flex flex-col gap-6 bg-white border border-rose-200 shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex items-center justify-between relative z-10">
                                        <h4 className="text-sm font-black uppercase tracking-widest leading-none text-rose-600">Ventas Barra</h4>
                                        <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-rose-50 border-rose-200 text-rose-600">
                                            <ShoppingCart size={20} />
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-3 justify-center flex-1 relative z-10">
                                        {stats?.ventas_productos_top?.map((v: any, i: number) => (
                                            <div key={i} className="flex items-center justify-between text-[11px] font-black uppercase tracking-tighter p-3 bg-gray-50 rounded-xl border border-gray-100">
                                                <div className="flex flex-col gap-1 overflow-hidden pr-2">
                                                    <span className="text-gray-900 truncate">{v.nombre}</span>
                                                    {v.clientes && v.clientes.length > 0 && (
                                                        <span className="text-[10px] font-black text-gray-500 normal-case tracking-wide truncate">
                                                            👤 {v.clientes.join(' • ')}
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="shrink-0 font-black italic text-sm text-rose-600">S/ {v.total.toFixed(0)}</span>
                                            </div>
                                        ))}
                                        {(!stats?.ventas_productos_top || stats.ventas_productos_top.length === 0) && (
                                            <div className="text-[10px] font-black text-center uppercase tracking-widest italic py-4 text-gray-400">Sin ventas</div>
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between pt-4 border-t border-gray-100 mt-auto">
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-gray-500 uppercase tracking-[0.2em]">Total Diario</span>
                                            {stats?.ventas_productos_all?.length > 0 && (
                                                <button 
                                                    onClick={() => setShowVentasAll(true)}
                                                    className="text-[9px] font-black text-emerald-600 uppercase underline mt-1 hover:text-emerald-700 transition-colors text-left"
                                                >
                                                    Ver más ({stats.ventas_productos_all.length})
                                                </button>
                                            )}
                                        </div>
                                        <span className="text-2xl font-black text-gray-900 italic tracking-tighter">S/ {(stats?.ventas_productos_total || 0).toFixed(0)}</span>
                                    </div>
                                </div>
                                
                                {/* Card Duchas Activas */}
                                <div className="lg:col-span-7 lg:order-1 h-[320px] overflow-hidden group/card relative rounded-[2.5rem] bg-white border border-emerald-200 shadow-sm hover:shadow-md transition-shadow">
                                    <DuchasActivasPanel
                                        duchas={duchasActivas}
                                        onFinalizar={handleFinalizarDucha}
                                        onIniciar={handleIniciarDucha}
                                        onAlert={handleDuchaAlert}
                                        onEliminar={handleEliminarDucha}
                                    />
                                </div>

                                {/* 4. Pedidos de Barra (Col-span 5) */}
                                {stats.pedidos_pendientes && stats.pedidos_pendientes.length > 0 ? (
                                    <div className="lg:col-span-5 lg:order-2 h-[320px] overflow-hidden group/card relative rounded-[2.5rem] flex flex-col bg-white border border-amber-200 shadow-sm hover:shadow-md transition-shadow">
                                        <div className="px-8 py-5 border-b border-gray-100 flex items-center gap-4 shrink-0 relative z-10">
                                            <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-amber-50 border-amber-200 text-amber-600">
                                                <GlassWater size={20} />
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-sm font-black leading-none uppercase tracking-widest text-amber-600">Pedidos Barra</h3>
                                                <p className="text-[8px] text-gray-400 uppercase tracking-[0.3em] font-black mt-1.5">En preparaciÃ³n</p>
                                            </div>
                                            <div className="px-3 py-1 rounded-lg bg-gray-100 flex items-center justify-center border border-gray-200">
                                                <span className="text-[10px] font-black text-gray-600">#{stats.pedidos_pendientes.length}</span>
                                            </div>
                                        </div>
                                        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-2 relative z-10">
                                            {stats.pedidos_pendientes.map((pedido: any) => (
                                                <div key={pedido.id} className="p-3 rounded-2xl border border-gray-200 bg-gray-50 flex items-center justify-between gap-3 hover:bg-gray-100 transition-all group/pedido">
                                                    <div className="flex items-center gap-3 overflow-hidden">
                                                        <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-900 font-black text-sm shrink-0 italic shadow-sm">
                                                            {pedido.cantidad}
                                                        </div>
                                                        <div className="overflow-hidden">
                                                            <p className="text-sm font-black text-gray-900 truncate italic tracking-tighter">{pedido.producto?.nombre || pedido.servicio?.nombre || 'Producto'}</p>
                                                            <p className="text-[10px] text-gray-500 font-black uppercase tracking-widest mt-1 truncate">
                                                                {pedido.visita?.cliente?.nombre || 'Cliente'}
                                                                {pedido.visita?.llaves?.length > 0 && <span className="text-gray-400 ml-2 italic">#{pedido.visita.llaves.map((llave: any) => llave.nro_llave).join(', ')}</span>}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={() => handleEntregar(pedido.id)}
                                                        className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center hover:bg-emerald-500 hover:text-white transition-all shrink-0 active:scale-90"
                                                    >
                                                        <Check size={20} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="lg:col-span-5 lg:order-2 h-[320px] overflow-hidden group/card relative rounded-[2.5rem] flex flex-col bg-white border border-amber-200 shadow-sm hover:shadow-md transition-shadow">
                                        <div className="px-8 py-5 border-b border-gray-100 flex items-center gap-4 shrink-0 relative z-10">
                                            <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-amber-50 border-amber-200 text-amber-600">
                                                <GlassWater size={20} />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-black text-amber-600 leading-none uppercase tracking-widest italic">Pedidos Barra</h3>
                                                <p className="text-[8px] text-gray-400 uppercase tracking-[0.3em] font-black mt-1.5">En preparación</p>
                                            </div>
                                        </div>
                                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center relative z-10">
                                            <div className="w-14 h-14 rounded-full flex items-center justify-center bg-gray-50 text-gray-300 border border-gray-100 mb-3">
                                                <CheckCircle2 size={28} strokeWidth={1.5} />
                                            </div>
                                            <p className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-400">Barra Libre</p>
                                        </div>
                                    </div>
                                )}

                                {/* 5. Alertas de Inventario (Col-span 4) */}
                                {(!stats.alertas_stock_detalle || stats.alertas_stock_detalle.length === 0) ? (
                                    <div className="lg:col-span-4 lg:order-5 h-[280px] overflow-hidden group/card relative rounded-[2.5rem] flex flex-col bg-white border border-emerald-200 shadow-sm hover:shadow-md transition-shadow">
                                        <div className="px-8 py-5 border-b border-gray-100 flex items-center gap-4 shrink-0 relative z-10">
                                            <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-emerald-50 border-emerald-200 text-emerald-600">
                                                <AlertTriangle size={20} />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-black text-emerald-700 leading-none uppercase tracking-widest italic">Inventario</h3>
                                                <p className="text-[8px] text-gray-400 uppercase tracking-[0.3em] font-black mt-1.5">Stock MÃ­nimo</p>
                                            </div>
                                        </div>
                                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center relative z-10">
                                            <div className="w-14 h-14 rounded-full flex items-center justify-center bg-gray-50 text-gray-300 border border-gray-100 mb-3">
                                                <CheckCircle2 size={28} strokeWidth={1.5} />
                                            </div>
                                            <p className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-400">Todo en Orden</p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="lg:col-span-4 lg:order-5 h-[280px] overflow-hidden group/card relative rounded-[2.5rem] flex flex-col bg-white border border-rose-300 shadow-sm hover:shadow-md transition-shadow">
                                        <div className="px-8 py-5 border-b border-gray-100 flex items-center gap-4 shrink-0 relative z-10">
                                            <div className="w-10 h-10 rounded-xl flex items-center justify-center border bg-rose-50 border-rose-200 text-rose-500">
                                                <AlertTriangle size={20} />
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-sm font-black text-rose-600 leading-none uppercase tracking-widest italic">Inventario</h3>
                                                <p className="text-[8px] text-gray-500 uppercase tracking-[0.3em] font-black mt-1.5">Stock Crítico</p>
                                            </div>
                                            <div className="px-3 py-1 rounded-lg bg-rose-100 flex items-center justify-center border border-rose-200 text-rose-700 font-black text-[10px]">
                                                #{stats.alertas_stock_detalle?.length || 0}
                                            </div>
                                        </div>
                                        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 grid grid-cols-2 gap-2 auto-rows-min relative z-10">
                                            {stats.alertas_stock_detalle.map((item: any) => (
                                                <div key={item.id} className="p-3 rounded-2xl border border-gray-200 flex items-center gap-3 bg-gray-50 hover:bg-gray-100 transition-all group/alert">
                                                    <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 border border-gray-200 shadow-sm">
                                                        <Package className="text-gray-400" size={16} />
                                                    </div>
                                                    <div className="overflow-hidden min-w-0">
                                                        <p className="text-[11px] font-black text-gray-900 truncate italic">{item.nombre}</p>
                                                        <p className="text-[9px] font-black uppercase tracking-widest mt-1 text-rose-600">Stock: {item.stock_actual}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                    </div>
                )}

                {/* Other Modules */}
                {activeTab !== 'dashboard' && (
                    <div className="h-full relative z-10 overflow-y-auto custom-scrollbar pb-32 lg:pb-0 cursor-default">
                        {/* Superficie a ancho completo: sin marco ni límite de 1600px, para que
                            los módulos aprovechen toda la pantalla. Se conserva el fondo claro
                            porque varios módulos asumen superficie clara. */}
                        <div className="min-h-full w-full p-4 lg:p-6 flex flex-col" style={{background: '#ffffff'}}>
                            {activeTab === 'clientes' && <ClientesModulo onNuevoIngreso={() => setShowNuevoIngreso(true)} />}
                            {activeTab === 'inventario' && <InventarioModulo />}
                            {activeTab === 'reportes' && (
                                <Suspense fallback={<CargandoModulo />}>
                                    <ReportesModulo />
                                </Suspense>
                            )}
                            {activeTab === 'cajas' && <CajaModulo 
                                onAbrirCierre={() => setShowCierreCaja(true)} 
                                onNuevoIngreso={() => setShowRegistrarIngreso(true)}
                                onNuevoGasto={() => setShowRegistrarGasto(true)}
                            />}
                            {activeTab === 'usuarios' && ((user as any)?.rol === 'Administrador' || (user as any)?.rol === 'Admin') && <UsuariosModulo />}
                            {activeTab === 'configuracion' && <ConfiguracionModulo />}
                        </div>
                    </div>
                )}
            </main>
            </div>

            {/* Modals */}
            {showNuevoIngreso && <NuevoIngresoModal onClose={() => setShowNuevoIngreso(false)} onSuccess={() => { setShowNuevoIngreso(false); refrescarEstado(); fetchStats(); }} />}
            {showRegistrarGasto && <RegistrarGastoModal onClose={() => setShowRegistrarGasto(false)} onSuccess={() => { setShowRegistrarGasto(false); refrescarEstado(); fetchStats(); }} />}
            {showRegistrarIngreso && <RegistrarIngresoModal onClose={() => setShowRegistrarIngreso(false)} onSuccess={() => { setShowRegistrarIngreso(false); refrescarEstado(); fetchStats(); }} />}
            {showCierreCaja && <CierreCajaModal onClose={() => setShowCierreCaja(false)} onSuccess={() => { setShowCierreCaja(false); refrescarEstado(); }} />}
            {showVentaDirecta && <VentaDirectaModal onClose={() => setShowVentaDirecta(false)} onSuccess={() => { setShowVentaDirecta(false); refrescarEstado(); fetchStats(); }} />}
            {showNuevaDucha && <NuevaDuchaModal onClose={() => setShowNuevaDucha(false)} onSuccess={(nuevaDucha: any) => { setDuchasActivas(prev => [...prev, nuevaDucha]); setShowNuevaDucha(false); refrescarEstado(); fetchStats(); }} />}
            {activeAlert && <DuchaAlertModal ducha={activeAlert} onClose={() => setActiveAlert(null)} />}
            {showBuscadorLlave && <BuscadorLlaveModal onClose={() => setShowBuscadorLlave(false)} />}

            {/* Modal de Todas las Ventas Barra */}
            {showVentasAll && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 bg-[#064e3b]/80 animate-fade-in overflow-y-auto">
                    <div className="glass-card max-w-2xl w-full rounded-[2.5rem] shadow-2xl animate-slide-up relative my-auto border border-white/10 overflow-hidden">
                        <div className="p-8 border-b border-white/10 flex justify-between items-center bg-sky-600/20  relative z-10">
                            <div className="flex gap-4 items-center">
                                <div className="w-12 h-12 bg-sky-500 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-sky-500/20 rotate-3">
                                    <ShoppingCart size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-white tracking-tight uppercase italic">Detalle de Ventas Barra</h2>
                                    <p className="text-sky-300 font-bold uppercase tracking-[0.2em] text-[10px] mt-1 italic">Total acumulado de hoy</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowVentasAll(false)}
                                className="w-10 h-10 flex items-center justify-center bg-white/5 hover:bg-red-500/20 rounded-xl text-white/50 hover:text-red-400 transition-all duration-500"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        
                        <div className="p-8 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar bg-slate-900/40 relative z-10">
                            {stats?.ventas_productos_all?.map((v: any, i: number) => (
                                <div key={i} className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5 hover:bg-white/10 transition-all group">
                                    <div className="flex flex-col gap-1.5 overflow-hidden">
                                        <span className="text-sm font-black text-white uppercase italic tracking-tighter">{v.nombre}</span>
                                        {v.clientes && v.clientes.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5 mt-1">
                                                {v.clientes.map((c: string, ci: number) => (
                                                    <span key={ci} className="px-2 py-0.5 rounded-lg bg-sky-500/10 text-amber-300 text-[10px] font-black border border-amber-300/20">
                                                        👤 {c}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-col items-end shrink-0 pl-4">
                                        <span className="text-xl font-black text-sky-400 italic tracking-tighter drop-shadow-md">S/ {v.total.toFixed(2)}</span>
                                    </div>
                                </div>
                            ))}
                            {(!stats?.ventas_productos_all || stats.ventas_productos_all.length === 0) && (
                                <div className="text-center py-10">
                                    <p className="text-white/40 font-black uppercase tracking-[0.2em] italic">No hay ventas registradas hoy</p>
                                </div>
                            )}
                        </div>
                        
                        <div className="p-8 border-t border-white/10 bg-black/40 flex justify-between items-center relative z-10">
                            <span className="text-[10px] font-black text-white/60 uppercase tracking-[0.2em]">Recaudado en barra</span>
                            <div className="text-right">
                                <span className="text-3xl font-black text-white italic tracking-tighter drop-shadow-lg">S/ {(stats?.ventas_productos_total || 0).toFixed(2)}</span>
                            </div>
                        </div>

                        {/* Background Accents */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/10 blur-[100px] -mr-32 -mt-32"></div>
                        <div className="absolute bottom-0 left-0 w-64 h-64 bg-amber-500/10 blur-[100px] -ml-32 -mb-32"></div>
                    </div>
                </div>
            )}

            {/* â•â•â• MOBILE BOTTOM NAV â•â•â• */}
            {/* Mobile Bottom Nav â€” sin backdrop-blur */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0d0d20] border-t border-white/[0.06] flex items-center justify-around gap-1 px-2 py-3 overflow-x-auto custom-scrollbar shadow-[0_-10px_40px_rgba(0,0,0,0.5)]" style={{paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))'}}>
                <MobileTabButton icon={<LayoutDashboard size={18} />} label="Panel" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
                <MobileTabButton icon={<Users size={18} />} label="Clientes" active={activeTab === 'clientes'} onClick={() => setActiveTab('clientes')} />
                <MobileTabButton icon={<Package size={18} />} label="Stock" active={activeTab === 'inventario'} onClick={() => setActiveTab('inventario')} />
                <MobileTabButton icon={<Archive size={18} />} label="Cajas" active={activeTab === 'cajas'} onClick={() => setActiveTab('cajas')} />
                <MobileTabButton icon={<LineChart size={18} />} label="Reportes" active={activeTab === 'reportes'} onClick={() => setActiveTab('reportes')} />
                {((user as any)?.rol === 'Administrador' || (user as any)?.rol === 'Admin') && (
                    <MobileTabButton icon={<UserIcon size={18} />} label="Usuarios" active={activeTab === 'usuarios'} onClick={() => setActiveTab('usuarios')} />
                )}
                <MobileTabButton icon={<Settings size={18} />} label="Ajustes" active={activeTab === 'configuracion'} onClick={() => setActiveTab('configuracion')} />
            </div>
        </div>
    );
};

/* â•â•â• SUB-COMPONENTS â•â•â• */

/**
 * Tab del sidebar. El icono queda centrado en los 72px del carril colapsado y la etiqueta
 * se revela cuando el nav se expande al pasar el cursor (`group` en el <nav>), así que no
 * hace falta tooltip ni breakpoints: el ancho ya no compite con nada.
 */
const TabButton = ({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) => (
    <button
        onClick={onClick}
        aria-label={label}
        className={`w-full flex items-center gap-3 shrink-0 px-[15px] py-3.5 rounded-2xl transition-all font-black text-[11px] uppercase tracking-[0.15em] active:scale-95 ${active
            ? 'bg-[#059669] text-white shadow-[0_4px_15px_rgba(5,150,105,0.25)] border border-[#059669]'
            : 'text-[#065f46] hover:bg-[#a7f3d0] border border-transparent'
            }`}
    >
        <span className="shrink-0">{icon}</span>
        <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">{label}</span>
    </button>
);

/**
 * Acción de venta de la barra superior. La etiqueta aparece desde xl; por debajo queda
 * el icono con tooltip, para que cinco acciones entren siempre sin competir por el ancho.
 */
const QuickAction = ({ icon, label, hotkey, onClick, variant }: {
    icon: React.ReactNode; label: string; hotkey?: string; onClick: () => void; variant: string;
}) => {
    const variants: Record<string, string> = {
        purple: 'text-violet-600 border-violet-200 hover:bg-violet-50',
        sky:    'text-sky-600 border-sky-200 hover:bg-sky-50',
        amber:  'text-amber-600 border-amber-200 hover:bg-amber-50',
        rose:   'text-rose-600 border-rose-200 hover:bg-rose-50',
    };
    return (
        <button
            onClick={onClick}
            aria-label={label}
            title={hotkey ? `${label} (${hotkey})` : label}
            className={`group relative h-11 shrink-0 px-3 rounded-xl bg-white transition-all flex items-center gap-2.5 active:scale-95 border shadow-sm hover:shadow-md ${variants[variant] || variants.purple}`}
        >
            <span className="shrink-0">{icon}</span>
            <span className="hidden xl:inline text-[11px] font-black uppercase tracking-[0.1em] text-gray-800 whitespace-nowrap">{label}</span>
            {hotkey && (
                <kbd className="hidden xl:inline text-[8px] font-black uppercase bg-gray-100 border border-gray-200 rounded px-1.5 py-0.5 text-gray-500">{hotkey}</kbd>
            )}
            {/* Tooltip cuando la etiqueta está oculta */}
            <span className="xl:hidden pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 px-2.5 py-1.5 rounded-lg bg-[#064e3b] text-white text-[9px] font-black uppercase tracking-widest whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity shadow-lg z-50">
                {label}{hotkey ? ` · ${hotkey}` : ''}
            </span>
        </button>
    );
};

const MobileTabButton = ({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) => (
    <button
        onClick={onClick}
        className={`flex flex-col items-center justify-center gap-1 p-1.5 w-[50px] shrink-0 rounded-xl transition-all active:scale-95 ${active
            ? 'bg-[#059669] text-white shadow-sm'
            : 'text-[#065f46] hover:bg-[#a7f3d0]'
            }`}
    >
        {icon}
        <span className="text-[8px] font-black uppercase tracking-wide leading-none">{label}</span>
    </button>
);

const StatCard = ({ label, value, subtext, subtextColor, icon, color, highlight }: {
    label: string; value: string | number; subtext: string; subtextColor?: string; icon: React.ReactNode; color: string; highlight?: boolean;
}) => {
    const iconColors: Record<string, string> = {
        amber: 'text-amber-500 bg-amber-50 border-amber-200',
        emerald: 'text-emerald-500 bg-emerald-50 border-emerald-200',
        sky: 'text-sky-500 bg-sky-50 border-sky-200',
        orange: 'text-orange-500 bg-orange-50 border-orange-200',
        rose: 'text-rose-500 bg-rose-50 border-rose-200',
        white: 'text-gray-500 bg-gray-50 border-gray-200',
    };

    return (
        <div className={`relative group overflow-hidden rounded-[2rem] bg-white border border-gray-200 shadow-sm hover:shadow-md transition-all duration-300 p-6 ${highlight ? 'ring-2 ring-orange-400' : ''}`}>
            <div className="flex items-center justify-between mb-4 relative z-10">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border transition-transform duration-300 group-hover:scale-110 ${iconColors[color] || iconColors.emerald}`}>
                    {icon}
                </div>
                {highlight && (
                    <div className="animate-pulse bg-orange-500 w-2 h-2 rounded-full shadow-[0_0_8px_rgba(249,115,22,0.6)]" />
                )}
            </div>
            
            <div className="space-y-1 relative z-10">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 whitespace-nowrap">{label}</p>
                <p className="text-3xl font-black text-gray-900 tracking-tighter leading-none">{value}</p>
                <p className={`text-[10px] font-black mt-2 uppercase tracking-tight ${subtextColor || 'text-gray-400'}`}>
                    {subtext}
                </p>
            </div>
        </div>
    );
};

export default DashboardPage;

