import { usePermissions } from '../../hooks/usePermissions';
import { Permitir } from '../../components/Permitir';
import { useConfirmarOperacion } from '../../context/ConfirmacionOperativaContext';
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCaja } from '../../context/CajaContext';
import { Modal, Insignia } from '../../ui';
import {
    LogOut,
    User as UserIcon,
    LayoutDashboard,
    Users,
    Archive,
    ShoppingCart,
    LineChart,
    Package,
    Banknote,
    UserPlus,
    Receipt,
    Lock,
    Key,
    Settings,
    HelpCircle
} from 'lucide-react';
import PanelDuchas from './panel/PanelDuchas';
import PanelPedidosBarra from './panel/PanelPedidosBarra';
import ResumenIndicadores from './panel/ResumenIndicadores';
import TituloBanda from './panel/TituloBanda';
import ColumnaServicios from './panel/ColumnaServicios';
import ColumnaVentasBarra from './panel/ColumnaVentasBarra';
import ColumnaAlquileres from './panel/ColumnaAlquileres';
import ColumnaInventario from './panel/ColumnaInventario';
import NuevaDuchaModal from './NuevaDuchaModal';
import DuchaAlertModal from './DuchaAlertModal';
import api from '../../api/axios';
import AperturaCajaModal from './AperturaCajaModal';
import NuevoIngresoModal from './NuevoIngresoModal';
import RegistrarGastoModal from './RegistrarGastoModal';
import RegistrarIngresoModal from './RegistrarIngresoModal';
import CierreCajaModal from './CierreCajaModal';
import InventarioModulo from './inventario/InventarioModulo';
import ClientesModulo from './ClientesModulo';
import CajaModulo from './CajaModulo';
import VentaDirectaModal from './VentaDirectaModal';
import UsuariosModulo from './UsuariosModulo';
import ConfiguracionModulo from './ConfiguracionModulo';
import BuscadorLlaveModal from './BuscadorLlaveModal';
import AyudaModal from './ayuda/AyudaModal';
import NovedadesModal from './ayuda/NovedadesModal';
import { APP_VERSION, CLAVE_VERSION_VISTA } from '../../version';

// Reportes arrastra recharts + jspdf (lo mas pesado del bundle) y es de uso administrativo:
// se carga aparte para que la caja arranque rapido. Se precarga apenas el navegador esta
// ocioso, asi el modulo ya esta en cache cuando el internet del local falle.
const ReportesModulo = lazy(() => import('./ReportesModulo'));
const PanelAnaliticaAdmin = lazy(() => import('./panel/PanelAnaliticaAdmin'));

const CargandoModulo = () => (
    <div className="flex flex-col items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mb-3" />
        <p className="text-[10px] font-black uppercase tracking-widest animate-pulse text-emerald-600">Cargando modulo...</p>
    </div>
);

const DashboardPage = () => {
    const { user, logout } = useAuth();
    const { can, canAny } = usePermissions();
    const confirmarOperacion = useConfirmarOperacion();
    const {
        abierta, loading: cajaLoading, balance, visitasActivasCount, cuentasActivasCount,
        refrescarEstado, caja, origenBalance, balanceActualizadoEn, efectivoPendienteSync,
    } = useCaja();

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
    const [focoClientes, setFocoClientes] = useState(0);

    const [mostrarAyuda, setMostrarAyuda] = useState(false);
    const [mostrarNovedades, setMostrarNovedades] = useState(false);
    const [hayNovedadesSinLeer, setHayNovedadesSinLeer] = useState(false);

    // Las bases antiguas guardaron 'Admin' donde el resto del sistema espera
    // 'Administrador'; se aceptan los dos para no dejar fuera a esos usuarios.
    const esAdministrador = can('usuarios.ver');

    // Salta a Clientes y pide el foco del buscador. Es un contador y no un booleano porque
    // hay que poder re-enfocar aunque el modulo ya este montado (F6 estando ya en Clientes).
    const irACobrar = () => {
        setActiveTab('clientes');
        setFocoClientes(n => n + 1);
    };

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

    // El recepcionista vive en Clientes (ahi cobra); el administrador entra al panel.
    // Con la caja cerrada se respeta 'dashboard' porque AperturaCajaModal solo se muestra ahi.
    // Se aplica una unica vez, al terminar de resolver el estado de caja.
    const pestanaInicialAplicada = useRef(false);
    useEffect(() => {
        if (cajaLoading || pestanaInicialAplicada.current) return;
        pestanaInicialAplicada.current = true;
        const gestionaUsuarios = can('usuarios.ver');
        if (abierta && !gestionaUsuarios) setActiveTab('clientes');
    }, [cajaLoading, abierta, user]);

    /**
     * Aviso de version nueva.
     *
     * Se abre una sola vez por version. Si la clave no existe todavia (equipo nuevo,
     * navegador recien limpiado) no se abre nada: a alguien que entra por primera vez un
     * changelog no le dice nada, solo le estorba. Se guarda la version y listo.
     */
    const novedadesRevisadas = useRef(false);
    useEffect(() => {
        if (novedadesRevisadas.current) return;
        novedadesRevisadas.current = true;

        try {
            const vista = localStorage.getItem(CLAVE_VERSION_VISTA);
            if (!vista) {
                localStorage.setItem(CLAVE_VERSION_VISTA, APP_VERSION);
                return;
            }
            if (vista !== APP_VERSION) {
                setHayNovedadesSinLeer(true);
                setMostrarNovedades(true);
            }
        } catch {
            // Navegador sin localStorage disponible: sin aviso, pero el sistema funciona.
        }
    }, []);

    const cerrarNovedades = () => {
        setMostrarNovedades(false);
        setHayNovedadesSinLeer(false);
        try {
            localStorage.setItem(CLAVE_VERSION_VISTA, APP_VERSION);
        } catch {
            /* sin persistencia, el aviso volvera a salir; no es motivo para fallar */
        }
    };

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
     * No disparan si ya hay un modal abierto ni con la caja cerrada.
     * F5 se deja libre a propósito: aquí el internet se cae y recargar es cosa de todos los días.
     */
    const hayModalAbierto = showNuevoIngreso || showRegistrarGasto || showRegistrarIngreso ||
        showCierreCaja || showVentaDirecta || showBuscadorLlave || showNuevaDucha ||
        showVentasAll || mostrarAyuda || mostrarNovedades || !!activeAlert;

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const acciones: Record<string, () => void> = {
                F1: () => setShowBuscadorLlave(true),
                F2: () => setShowVentaDirecta(true),
                F3: () => setShowNuevoIngreso(true),
                F4: () => setShowRegistrarGasto(true),
                F6: irACobrar,
            };

            const accion = acciones[e.key];
            if (!accion) return;
            // Las teclas de función no escriben caracteres, así que siguen activas aunque el
            // foco esté en un campo: el cajero encadena F6 → buscar la llave → F3 sin soltar
            // el teclado. Escribir un DNI o un monto nunca las dispara.
            if (hayModalAbierto || !abierta) return;

            e.preventDefault();
            accion();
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
            const confirmacion = await confirmarOperacion({
                titulo: 'Anular registro de ducha',
                descripcion: 'Se conservará el registro histórico y se verificará que no tenga pagos asociados.',
            });
            if (confirmacion) {
                await api.delete(`/consumos/${id}`, { data: confirmacion });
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
            <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-superficie-suave">
                <div className="w-24 h-24 rounded-3xl bg-white flex items-center justify-center animate-pulse shadow-2xl shadow-emerald-500/20 overflow-hidden border-2 border-emerald-100">
                    <img src="/logo-sauna.jpg" alt="Sauna Vida" className="w-full h-full object-cover" />
                </div>
                <p className="text-emerald-600 font-bold tracking-[0.3em] text-xs uppercase">Cargando Sistema...</p>
            </div>
        );
    }

    // Usar directamente los ingresos de ventas de esta caja sin restar los egresos
    const ingresosHoy = stats?.ingresos_caja_actual !== undefined 
        ? stats.ingresos_caja_actual 
        : (balance - (caja?.monto_inicial || 0));
        
    const ingresosAyer = stats?.grafico_ingresos?.[5]?.ingresos || 0;

    // Lo lee el contador de la banda "Ahora mismo"; el detalle lo arma PanelPedidosBarra.
    const pendientesBarra = stats?.pedidos_pendientes?.length || 0;

    return (
        <div className="h-screen overflow-hidden text-emerald-950 font-sans selection:bg-emerald-500/20 flex flex-row relative">
            {/* Background — Verde Menta: color sólido claro, cero costo GPU */}
            <div className="absolute inset-0 bg-superficie-suave"></div>

            {!abierta && activeTab === 'dashboard' && (
                can('caja.abrir') ? (
                    <AperturaCajaModal />
                ) : (
                    <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-emerald-950/30">
                        <div className="bg-white max-w-md w-full rounded-[2rem] border border-emerald-200 p-6 shadow-xl text-center space-y-3">
                            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                                <Lock size={22} />
                            </div>
                            <h3 className="text-lg font-black text-emerald-950">Caja cerrada</h3>
                            <p className="text-xs font-medium text-gray-600 leading-relaxed">
                                Todavía no hay un turno de caja abierto y tu cuenta no tiene permiso para abrir caja. Solicita la apertura a un trabajador autorizado.
                            </p>
                        </div>
                    </div>
                )
            )}

            {/* ═══ TOP BAR — Warm Amber Glass Style ═══ */}
            {/* Navbar — Verde Menta Claro con Acento */}
            {/* ═╦═ SIDEBAR ═╦═
                El hueco en el flujo mide siempre 72px; el nav flota encima al expandirse,
                así el contenido nunca se desplaza. La navegación vive en el eje vertical,
                donde el espacio sobra: 7 tabs × 56px = 392px de ~800px disponibles. */}
            <div className="hidden lg:block w-[72px] shrink-0 relative z-[110]">
                <nav className="group absolute inset-y-0 left-0 w-[72px] hover:w-[224px] transition-[width] duration-200 ease-out overflow-hidden flex flex-col border-r border-emerald-200 bg-gradient-to-b from-emerald-50/95 via-white to-emerald-50/90 shadow-[4px_0_24px_rgba(6,78,59,0.06)]">

                    {/* Marca */}
                    <div className="h-16 flex items-center gap-3 px-3 shrink-0 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
                        <div className="w-12 h-12 shrink-0 rounded-2xl bg-white flex items-center justify-center shadow-sm border border-emerald-200 overflow-hidden">
                            <img src="/logo-sauna.jpg" alt="Sauna Vida" className="w-full h-full object-cover" />
                        </div>
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 whitespace-nowrap">
                            <h1 className="text-lg font-black tracking-tight leading-none text-emerald-950">SAUNA<span className="text-emerald-600">VIDA</span></h1>
                            <p className="text-[9px] font-extrabold uppercase tracking-widest text-emerald-600/80 mt-0.5">POS & Control</p>
                        </div>
                    </div>

                    <div className="h-px mx-3 bg-emerald-200/70 shrink-0"></div>

                    {/* Navegación */}
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar flex flex-col gap-1 p-3">
                        <TabButton icon={<LayoutDashboard size={18} strokeWidth={2.5} />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
                        <TabButton icon={<Users size={18} strokeWidth={2.5} />} label="Clientes" active={activeTab === 'clientes'} onClick={() => setActiveTab('clientes')} />
                        <TabButton icon={<Package size={18} strokeWidth={2.5} />} label="Inventario" active={activeTab === 'inventario'} onClick={() => setActiveTab('inventario')} />
                        {canAny('reportes.ver_operativos', 'reportes.ver_historicos', 'reportes.ver_ganancias') && (
                            <TabButton icon={<LineChart size={18} strokeWidth={2.5} />} label="Reportes" active={activeTab === 'reportes'} onClick={() => setActiveTab('reportes')} />
                        )}
                        {canAny('caja.ver_resumen', 'caja.ver_historial') && (
                            <TabButton icon={<Archive size={18} strokeWidth={2.5} />} label="Cajas" active={activeTab === 'cajas'} onClick={() => setActiveTab('cajas')} />
                        )}
                        {esAdministrador && (
                            <TabButton icon={<UserIcon size={18} strokeWidth={2.5} />} label="Usuarios" active={activeTab === 'usuarios'} onClick={() => setActiveTab('usuarios')} />
                        )}
                        <TabButton icon={<Settings size={18} strokeWidth={2.5} />} label="Ajustes" active={activeTab === 'configuracion'} onClick={() => setActiveTab('configuracion')} />

                        {/* La ayuda no es una pestaña más: no reemplaza la pantalla en la
                            que estás trabajando, se abre encima y se cierra. */}
                        <TabButton
                            icon={
                                <span className="relative">
                                    <HelpCircle size={18} strokeWidth={2.5} />
                                    {hayNovedadesSinLeer && (
                                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-white" />
                                    )}
                                </span>
                            }
                            label="Ayuda"
                            active={false}
                            onClick={() => setMostrarAyuda(true)}
                        />
                    </div>

                    {/* Usuario + salir */}
                    <div className="shrink-0 p-3 border-t border-emerald-200/70 bg-emerald-50/40">
                        <div className="flex items-center gap-3 px-[3px] mb-2">
                            <div className="w-[42px] h-[42px] shrink-0 rounded-xl bg-white border border-emerald-200 shadow-sm flex items-center justify-center text-emerald-600">
                                <UserIcon size={18} strokeWidth={2.5} />
                            </div>
                            <div className="flex flex-col justify-center min-w-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                <span className="font-black text-[12px] leading-tight capitalize truncate whitespace-nowrap text-emerald-950">{user?.name || 'Administrador'}</span>
                                <span className="text-[9px] font-black uppercase tracking-widest whitespace-nowrap text-emerald-600">{user?.rol || 'Recepcionista'}</span>
                            </div>
                        </div>
                        <button
                            onClick={logout}
                            aria-label="Cerrar sesión"
                            className="w-full flex items-center gap-3 px-[15px] py-3 rounded-xl transition-all border border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 hover:border-rose-300 active:scale-95"
                        >
                            <LogOut size={18} className="shrink-0" />
                            <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">Cerrar Sesión</span>
                        </button>
                    </div>
                </nav>
            </div>

            {/* ═╦═ COLUMNA DERECHA: barra de acciones + contenido ═╦═ */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">

                {/* Acciones rápidas: disponibles desde CUALQUIER módulo, con color semántico en reposo */}
                <header className="relative z-panel h-16 px-3 lg:px-5 flex items-center justify-between gap-3 shrink-0 border-b border-emerald-200/90 bg-white/95 shadow-[0_2px_16px_rgba(6,78,59,0.04)]">
                    <div className="flex items-center gap-2 min-w-0 overflow-x-auto custom-scrollbar py-1">
                        <Permitir permiso={"ventas.registrar"}><QuickAction icon={<ShoppingCart size={17} strokeWidth={2.5} />} label="Venta Rápida" hotkey="F2" onClick={() => setShowVentaDirecta(true)} variant="violet" /></Permitir>
                        <Permitir permiso={"visitas.registrar"}><QuickAction icon={<UserPlus size={17} strokeWidth={2.5} />} label="Nuevo Ingreso" hotkey="F3" onClick={() => setShowNuevoIngreso(true)} variant="emerald" /></Permitir>
                        <QuickAction icon={<Receipt size={17} strokeWidth={2.5} />} label="Cobrar" hotkey="F6" onClick={irACobrar} variant="sky" />
                        <QuickAction icon={<Key size={17} strokeWidth={2.5} />} label="Buscar Llave" hotkey="F1" onClick={() => setShowBuscadorLlave(true)} variant="neutro" />
                        <Permitir permiso={"caja.egreso_manual"}><QuickAction icon={<Banknote size={17} strokeWidth={2.5} />} label="Gasto" hotkey="F4" onClick={() => setShowRegistrarGasto(true)} variant="gasto" /></Permitir>
                        <Permitir permiso={"caja.cerrar"}><QuickAction icon={<Lock size={17} strokeWidth={2.5} />} label="Cerrar Caja" onClick={() => setShowCierreCaja(true)} variant="rose" /></Permitir>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl border bg-emerald-50/70 border-emerald-200">
                            <div className={`w-2 h-2 rounded-full ${abierta ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`}></div>
                            <span className="text-[10px] font-black uppercase tracking-[0.16em] whitespace-nowrap text-emerald-900">
                                {abierta ? `Turno #${caja?.id || '—'}` : 'Caja Cerrada'}
                            </span>
                        </div>
                        <button
                            onClick={logout}
                            aria-label="Cerrar sesión"
                            className="lg:hidden p-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 active:scale-95 transition-colors"
                        >
                            <LogOut size={16} />
                        </button>
                    </div>
                </header>

            {/* ═╦═ MAIN CONTENT ═╦═ */}
            <main className={`flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden transition-all duration-300 ${(!abierta && activeTab === 'dashboard') ? 'blur-md pointer-events-none' : ''}`}>

                {activeTab === 'dashboard' && (
                    <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar relative z-10 flex flex-col p-6 gap-5">

                        {/* Cabecera ejecutiva con alertas rápidas accionables */}
                        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0 px-2 lg:px-0">
                            <div className="flex flex-wrap items-baseline gap-3">
                                <h2 className="text-2xl font-black text-emerald-950 tracking-tight">Panel de Control</h2>
                                <span className="text-xs font-bold text-emerald-700 capitalize">
                                    {new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {(stats?.llaves_pendientes ?? 0) > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setShowBuscadorLlave(true)}
                                        className="transition-transform active:scale-95"
                                    >
                                        <Insignia tono="editar" punto>
                                            {stats.llaves_pendientes} {stats.llaves_pendientes === 1 ? 'llave' : 'llaves'} en sala
                                        </Insignia>
                                    </button>
                                )}
                                {(stats?.alertas_stock ?? 0) > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('inventario')}
                                        className="transition-transform active:scale-95"
                                    >
                                        <Insignia tono="eliminar" punto>
                                            {stats.alertas_stock} stock bajo mínimo
                                        </Insignia>
                                    </button>
                                )}
                                {canAny('reportes.ver_operativos', 'reportes.ver_historicos', 'reportes.ver_ganancias') && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('reportes')}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 shadow-sm hover:bg-emerald-50 transition-all active:scale-95"
                                    >
                                        <LineChart size={14} /> Ver reportes
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* ── Fila 1: KPIs principales ── */}
                        <ResumenIndicadores
                            visitasActivas={visitasActivasCount}
                            cuentasActivas={cuentasActivasCount}
                            duchasActivas={duchasActivas.length}
                            personasHoy={stats?.personas_hoy ?? 0}
                            ingresosHoy={ingresosHoy}
                            ingresosAyer={ingresosAyer}
                            egresosHoy={stats?.egresos_caja_actual ?? 0}
                            ticketPromedio={stats?.ticket_promedio_hoy ?? 0}
                            operacionesHoy={stats?.operaciones_hoy ?? 0}
                            balance={balance}
                            montoApertura={caja?.monto_inicial || 0}
                            llavesPendientes={stats?.llaves_pendientes || 0}
                            origenBalance={origenBalance}
                            balanceActualizadoEn={balanceActualizadoEn}
                            efectivoPendienteSync={efectivoPendienteSync}
                        />

                        {/* ══ BANDA 1 — ANALÍTICA Y AVANCE DEL NEGOCIO ══ */}
                        <section className="flex flex-col gap-3 shrink-0">
                            <TituloBanda titulo="Rendimiento y hora pico" nota="avance del día" tono="crear" />
                            <Suspense
                                fallback={
                                    <div className="h-56 rounded-3xl border border-emerald-100 bg-white flex items-center justify-center text-xs font-bold text-emerald-600 animate-pulse">
                                        Cargando analítica del panel…
                                    </div>
                                }
                            >
                                <PanelAnaliticaAdmin
                                    ingresosHoy={ingresosHoy}
                                    efectivoHoy={stats?.efectivo_caja_actual ?? 0}
                                    yapeHoy={stats?.yape_caja_actual ?? 0}
                                    egresosHoy={stats?.egresos_caja_actual ?? 0}
                                    promedioDiario7d={stats?.promedio_diario_7d ?? 0}
                                    ingresosAyer={ingresosAyer}
                                    graficoIngresos={stats?.grafico_ingresos ?? []}
                                    graficoCategorias={stats?.grafico_categorias ?? []}
                                    afluenciaHoraria={stats?.afluencia_horaria ?? []}
                                    horaPico={stats?.hora_pico ?? null}
                                    actividadReciente={stats?.actividad_reciente ?? []}
                                    puedeVerFinanzas={can('caja.ver_resumen') || can('reportes.ver_ingresos')}
                                    puedeVerHistoricos={can('reportes.ver_historicos')}
                                    puedeVerVentas={can('reportes.ver_ventas')}
                                />
                            </Suspense>
                        </section>

                        {/* ══ BANDA 2 — OPERACIÓN EN VIVO ══ */}
                        <section className="flex flex-col gap-3 shrink-0">
                            <TituloBanda
                                titulo="Ahora mismo"
                                nota="pide acción en sala y barra"
                                tono="stock"
                                contador={duchasActivas.length + pendientesBarra}
                            />

                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                                <div className={`group lg:col-span-7 ${duchasActivas.length > 0 || pendientesBarra > 0 ? 'h-[330px]' : 'h-[220px]'} overflow-hidden relative rounded-3xl bg-white border border-t-4 border-sky-200 border-t-sky-500 shadow-sm hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-xl hover:shadow-sky-900/10 transition-all duration-300`}>
                                    <PanelDuchas
                                        duchas={duchasActivas}
                                        onFinalizar={handleFinalizarDucha}
                                        onIniciar={handleIniciarDucha}
                                        onAlertar={handleDuchaAlert}
                                        onEliminar={handleEliminarDucha}
                                    />
                                </div>

                                <div className={`group lg:col-span-5 ${duchasActivas.length > 0 || pendientesBarra > 0 ? 'h-[330px]' : 'h-[220px]'} overflow-hidden relative rounded-3xl bg-white border border-t-4 border-amber-200 border-t-amber-500 shadow-sm hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-xl hover:shadow-amber-900/10 transition-all duration-300`}>
                                    <PanelPedidosBarra
                                        pedidos={stats?.pedidos_pendientes ?? []}
                                        onEntregar={handleEntregar}
                                    />
                                </div>
                            </div>
                        </section>

                        {/* ══ BANDA 3 — CÓMO VA EL DÍA ══ */}
                        <section className="flex flex-col gap-3 shrink-0">
                            <TituloBanda titulo="Cómo va el día" nota="servicios, barra, ropero y stock" tono="historial" />

                            <div className={`grid grid-cols-1 md:grid-cols-2 ${can('reportes.ver_ventas') ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-5`}>
                                <ColumnaServicios servicios={stats?.servicios_breakdown ?? []} />

                                <Permitir permiso={"reportes.ver_ventas"}><ColumnaVentasBarra
                                    top={stats?.ventas_productos_top ?? []}
                                    total={Number(stats?.ventas_productos_total || 0)}
                                    totalRegistros={stats?.ventas_productos_all?.length || 0}
                                    onVerDetalle={() => setShowVentasAll(true)}
                                /></Permitir>

                                <ColumnaAlquileres alquileres={stats?.alquileres_resumen ?? []} />

                                <ColumnaInventario
                                    alertas={stats?.alertas_stock_detalle ?? []}
                                    onIrInventario={can('productos.ver') ? () => setActiveTab('inventario') : undefined}
                                />
                            </div>
                        </section>

                    </div>
                )}

                {/* Other Modules */}
                {activeTab !== 'dashboard' && (
                    <div className="h-full relative z-10 overflow-y-auto custom-scrollbar pb-32 lg:pb-0 cursor-default">
                        {/* Superficie a ancho completo: degradado muy sutil para que las tarjetas
                            blancas de cada módulo tengan separación y jerarquía visual limpia. */}
                        <div className="min-h-full w-full p-4 lg:p-6 flex flex-col bg-gradient-to-b from-emerald-50/45 via-white to-white">
                                {activeTab === 'clientes' && <ClientesModulo onNuevoIngreso={() => setShowNuevoIngreso(true)} focoBuscador={focoClientes} />}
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
                                {activeTab === 'usuarios' && esAdministrador && <UsuariosModulo />}
                                {activeTab === 'configuracion' && <ConfiguracionModulo />}
                            </div>
                    </div>
                )}
            </main>
            </div>

            {/* Modals */}
            {showNuevoIngreso && <NuevoIngresoModal onClose={() => setShowNuevoIngreso(false)} onSuccess={() => { setShowNuevoIngreso(false); refrescarEstado(); fetchStats(); }} />}
            {showRegistrarGasto && <Permitir permiso={"caja.egreso_manual"}><RegistrarGastoModal onClose={() => setShowRegistrarGasto(false)} onSuccess={() => { setShowRegistrarGasto(false); refrescarEstado(); fetchStats(); }} /></Permitir>}
            {showRegistrarIngreso && <Permitir permiso={"caja.ingreso_manual"}><RegistrarIngresoModal onClose={() => setShowRegistrarIngreso(false)} onSuccess={() => { setShowRegistrarIngreso(false); refrescarEstado(); fetchStats(); }} /></Permitir>}
            {showCierreCaja && <Permitir permiso={"caja.cerrar"}><CierreCajaModal onClose={() => setShowCierreCaja(false)} onSuccess={() => { setShowCierreCaja(false); refrescarEstado(); }} /></Permitir>}
            {showVentaDirecta && <VentaDirectaModal onClose={() => setShowVentaDirecta(false)} onSuccess={() => { setShowVentaDirecta(false); refrescarEstado(); fetchStats(); }} />}
            {showNuevaDucha && <NuevaDuchaModal onClose={() => setShowNuevaDucha(false)} onSuccess={(nuevaDucha: any) => { setDuchasActivas(prev => [...prev, nuevaDucha]); setShowNuevaDucha(false); refrescarEstado(); fetchStats(); }} />}
            {activeAlert && <DuchaAlertModal ducha={activeAlert} onClose={() => setActiveAlert(null)} />}
            {showBuscadorLlave && <BuscadorLlaveModal onClose={() => setShowBuscadorLlave(false)} />}

            {mostrarAyuda && (
                <AyudaModal
                    esAdmin={esAdministrador}
                    onCerrar={() => setMostrarAyuda(false)}
                    onVerNovedades={() => { setMostrarAyuda(false); setMostrarNovedades(true); }}
                />
            )}
            {mostrarNovedades && (
                <NovedadesModal esAdmin={esAdministrador} onCerrar={cerrarNovedades} />
            )}

            {/* Modal de Todas las Ventas Barra */}
            {showVentasAll && (
                <Modal
                    onCerrar={() => setShowVentasAll(false)}
                    ancho="lg"
                    tono="editar"
                    icono={<ShoppingCart size={20} />}
                    titulo="Detalle de ventas barra"
                    subtitulo="Total acumulado de hoy"
                    pie={
                        <div className="flex-1 flex justify-between items-center">
                            <span className="text-[10px] font-black text-gray-500 uppercase tracking-[0.2em]">Recaudado en barra</span>
                            <span className="text-3xl font-black text-emerald-950 tracking-tighter">
                                S/ {Number(stats?.ventas_productos_total || 0).toFixed(2)}
                            </span>
                        </div>
                    }
                >
                    <div className="space-y-3">
                        {stats?.ventas_productos_all?.map((v: any, i: number) => (
                            <div key={i} className="flex items-center justify-between p-4 bg-amber-50/60 rounded-2xl border border-amber-100 hover:bg-amber-50 transition-all">
                                <div className="flex flex-col gap-1.5 overflow-hidden">
                                    <span className="text-sm font-black text-emerald-950 uppercase tracking-tight">{v.nombre}</span>
                                    {v.clientes && v.clientes.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 mt-1">
                                            {v.clientes.map((c: string, ci: number) => (
                                                <Insignia key={ci} tono="editar" tamano="sm">
                                                    {c}
                                                </Insignia>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="flex flex-col items-end shrink-0 pl-4">
                                    <span className="text-xl font-black text-amber-600 tracking-tighter">S/ {Number(v.total).toFixed(2)}</span>
                                </div>
                            </div>
                        ))}
                        {(!stats?.ventas_productos_all || stats.ventas_productos_all.length === 0) && (
                            <div className="text-center py-10">
                                <p className="text-gray-400 font-black uppercase tracking-[0.2em]">No hay ventas registradas hoy</p>
                            </div>
                        )}
                    </div>
                </Modal>
            )}

            {/* ═══ MOBILE BOTTOM NAV ═══ */}
            {/* Mobile Bottom Nav — sin backdrop-blur */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-panel bg-white border-t border-emerald-100 flex items-center justify-around gap-1 px-2 py-3 overflow-x-auto custom-scrollbar shadow-[0_-10px_40px_rgba(6,78,59,0.08)]" style={{paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))'}}>
                <MobileTabButton icon={<LayoutDashboard size={18} />} label="Panel" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
                <MobileTabButton icon={<Users size={18} />} label="Clientes" active={activeTab === 'clientes'} onClick={() => setActiveTab('clientes')} />
                <MobileTabButton icon={<Package size={18} />} label="Stock" active={activeTab === 'inventario'} onClick={() => setActiveTab('inventario')} />
                {canAny('caja.ver_resumen', 'caja.ver_historial') && <MobileTabButton icon={<Archive size={18} />} label="Cajas" active={activeTab === 'cajas'} onClick={() => setActiveTab('cajas')} />}
                {canAny('reportes.ver_operativos', 'reportes.ver_historicos', 'reportes.ver_ganancias') && <MobileTabButton icon={<LineChart size={18} />} label="Reportes" active={activeTab === 'reportes'} onClick={() => setActiveTab('reportes')} />}
                {esAdministrador && (
                    <MobileTabButton icon={<UserIcon size={18} />} label="Usuarios" active={activeTab === 'usuarios'} onClick={() => setActiveTab('usuarios')} />
                )}
                <MobileTabButton icon={<Settings size={18} />} label="Ajustes" active={activeTab === 'configuracion'} onClick={() => setActiveTab('configuracion')} />
                <MobileTabButton
                    icon={
                        <span className="relative">
                            <HelpCircle size={18} />
                            {hayNovedadesSinLeer && (
                                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500" />
                            )}
                        </span>
                    }
                    label="Ayuda"
                    active={false}
                    onClick={() => setMostrarAyuda(true)}
                />
            </div>
        </div>
    );
};

/* ═══ SUB-COMPONENTS ═══ */

/**
 * Tab del sidebar. El icono queda centrado en los 72px del carril colapsado y la etiqueta
 * se revela cuando el nav se expande al pasar el cursor (`group` en el <nav>), así que no
 * hace falta tooltip ni breakpoints: el ancho ya no compite con nada.
 */
const TabButton = ({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) => (
    <button
        onClick={onClick}
        aria-label={label}
        className={`w-full flex items-center gap-3 shrink-0 px-[15px] py-3.5 rounded-2xl transition-all font-black text-[11px] uppercase tracking-[0.14em] active:scale-95 ${active
            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 border border-emerald-600'
            : 'text-emerald-900 hover:bg-emerald-100/80 hover:text-emerald-950 border border-transparent'
            }`}
    >
        <span className="shrink-0">{icon}</span>
        <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">{label}</span>
    </button>
);

/**
 * Acción rápida de la barra superior.
 * Muestra color semántico en reposo (regla del sistema) y conserva la etiqueta visible desde `md`
 * para que en laptops de recepción el cajero reconozca cada acción sin adivinar íconos.
 */
const QuickAction = ({ icon, label, hotkey, onClick, variant }: {
    icon: React.ReactNode; label: string; hotkey?: string; onClick: () => void; variant: string;
}) => {
    const variants: Record<string, string> = {
        violet:  'bg-violet-50 text-violet-950 border-violet-300/90 hover:bg-violet-100 hover:border-violet-400',
        emerald: 'bg-emerald-50 text-emerald-950 border-emerald-300/90 hover:bg-emerald-100 hover:border-emerald-400',
        sky:     'bg-sky-50 text-sky-950 border-sky-300/90 hover:bg-sky-100 hover:border-sky-400',
        neutro:  'bg-gray-100/80 text-gray-800 border-gray-300/90 hover:bg-gray-200/70 hover:border-gray-400',
        gasto:   'bg-rose-50/60 text-rose-900 border-rose-200 hover:bg-rose-100/80 hover:border-rose-300',
        rose:    'bg-rose-50 text-rose-900 border-rose-300/90 hover:bg-rose-100 hover:border-rose-400',
    };
    const iconColors: Record<string, string> = {
        violet:  'text-violet-600',
        emerald: 'text-emerald-600',
        sky:     'text-sky-600',
        neutro:  'text-sky-700',
        gasto:   'text-rose-500',
        rose:    'text-rose-600',
    };
    const kbdBorders: Record<string, string> = {
        violet:  'border-violet-200 text-violet-700',
        emerald: 'border-emerald-200 text-emerald-700',
        sky:     'border-sky-200 text-sky-700',
        neutro:  'border-gray-300 text-gray-600',
        gasto:   'border-rose-200 text-rose-600',
        rose:    'border-rose-200 text-rose-700',
    };
    return (
        <button
            onClick={onClick}
            aria-label={label}
            title={hotkey ? `${label} (${hotkey})` : label}
            className={`group relative h-10 shrink-0 px-3 rounded-xl transition-all flex items-center gap-2 active:scale-95 border ${variants[variant] || variants.emerald}`}
        >
            <span className={`shrink-0 ${iconColors[variant] || 'text-emerald-600'}`}>{icon}</span>
            <span className="hidden md:inline text-[11px] font-black uppercase tracking-[0.08em] whitespace-nowrap">
                {label}
            </span>
            {hotkey && (
                <kbd
                    className={`hidden lg:inline text-[9px] font-black uppercase rounded-md px-1.5 py-0.5 bg-white/90 border ${
                        kbdBorders[variant] || 'border-emerald-200/80 text-gray-500'
                    }`}
                >
                    {hotkey}
                </kbd>
            )}
        </button>
    );
};

const MobileTabButton = ({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) => (
    <button
        onClick={onClick}
        className={`flex flex-col items-center justify-center gap-1 p-1.5 w-[50px] shrink-0 rounded-xl transition-all active:scale-95 ${active
            ? 'bg-emerald-600 text-white shadow-sm'
            : 'text-emerald-800 hover:bg-emerald-100'
            }`}
    >
        {icon}
        <span className="text-[8px] font-black uppercase tracking-wide leading-none">{label}</span>
    </button>
);


export default DashboardPage;

