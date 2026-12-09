// frontend/src/pages/DashboardPage.tsx
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/axios.config';
import { AlertTriangle } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import AjusteAdminModal from '../components/reportes/AjusteAdminModal';
import toast from 'react-hot-toast';

import { formatCurrency } from '../utils/exportUtils';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { PanelTimersActivos } from '../components/timers/PanelTimersActivos';
import { CheckCircle2, XCircle, Clock, Bell, Pencil } from 'lucide-react';
import { format } from 'date-fns';
import { useAuthStore } from '../store/useAuthStore';
import { useConfirmacion } from '../components/ui';
import { InicioResumen } from './InicioResumen';
import { useTimers } from '../context/TimerContext';
import { useAlertasStock } from '../hooks/useAlertasStock';

export default function DashboardPage() {
    const confirmar = useConfirmacion();

    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { currentRole, user } = useAuthStore();
    const [ajusteAdminData, setAjusteAdminData] = useState<any | null>(null);

    const isAdmin = currentRole?.nombre === 'ADMIN' || currentRole?.nombre === 'ADMINISTRADOR' || Number(currentRole?.id) === 1;
    const isCocina = currentRole?.nombre === 'COCINA';
    const isRecepcionista = currentRole?.nombre === 'RECEPCIONISTA';
    const isStaff = isCocina || isRecepcionista;
    const canSeeCaja = isCocina || isRecepcionista;
    const { timers } = useTimers();
    const { data: alertas } = useAlertasStock();
    const { data: activos } = useQuery({ queryKey: ['activos'], queryFn: async ({ signal }) => (await api.get('/ingresos/activos', { signal })).data.data as any[], refetchInterval: 5000 });
    const { data: sesion } = useQuery({ queryKey: ['caja-sesion'], queryFn: async ({ signal }) => (await api.get('/caja/sesion-actual', { signal })).data.data, enabled: !isCocina, refetchInterval: 5000 });
    const { data: pendientes } = useQuery({ queryKey: ['solicitudes-pendientes', user?.id], queryFn: async ({ signal }) => (await api.get('/dashboard/solicitudes', { signal })).data.data as any[], enabled: isAdmin, refetchInterval: 5000 });

    // Fetch dashboard metrics
    const { data: datosMetrics, isLoading, error } = useQuery({
        queryKey: ['dashboard-metrics'],
        queryFn: async () => {
            const res = await api.get('/dashboard/metrics');
            // Backend returns { success, data: { metrics, chart_data } }
            // We want just the 'data' part
            return res.data.data;
        },
        refetchInterval: 30000 // Refresh every 30 seconds
    });
    const cuentas = activos?.filter((item: any) => item.estado === 'ACTIVO');
    const metrics = datosMetrics ? { ...datosMetrics, metrics: {
        ...datosMetrics.metrics,
        cuentas_activas: cuentas?.length ?? datosMetrics.metrics.cuentas_activas,
        personas_dentro: cuentas ? cuentas.reduce((n: number, item: any) => n + Number(item.total_personas || 0), 0) : datosMetrics.metrics.personas_dentro,
        servicios_activos: timers.filter(t => t.creado_epoch_ms != null && t.creado_epoch_ms >= t.servidor_epoch_ms - 86400000).length,
        caja_abierta: isCocina || sesion === undefined ? datosMetrics.metrics.caja_abierta : !!sesion,
        monto_inicial: sesion?.monto_inicial ?? datosMetrics.metrics.monto_inicial,
        alertas_stock: alertas?.length ?? (isCocina ? 0 : datosMetrics.metrics.alertas_stock),
        productos_stock_bajo: alertas ? [...alertas].sort((a, b) => Number(a.stock) - Number(b.stock)).slice(0, 10) : [],
        solicitudes_pendientes: pendientes ? pendientes.slice(0, 10).map((p: any) => ({ ...p, monto: p.monto_display })) : [],
    } } : undefined;

    // Fetch notifications for staff (only if isStaff)
    const { data: misNotificaciones, refetch: refetchNotif } = useQuery({
        queryKey: ['mis-notificaciones', user?.id],
        queryFn: async () => {
            const res = await api.get('/solicitudes/mis-resueltas');
            return res.data.data;
        },
        enabled: !!user?.id && isStaff,
        refetchInterval: 5000
    });

    const handleAprobarSolicitud = async (solicitud: any) => {
        try {
            await api.post(`/solicitudes/aprobar`, { id: solicitud.id });
            toast.success('Solicitud confirmada');
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            queryClient.invalidateQueries({ queryKey: ['solicitudes-pendientes'] });
        } catch (err) {
            toast.error('Error al aprobar solicitud');
        }
    };

    const handleRechazarSolicitud = async (id: number) => {
        const { ok } = await confirmar({
            titulo: 'Rechazar esta solicitud',
            descripcion: 'Quien la pidió tendrá que volver a plantearla si sigue haciendo falta.',
            textoConfirmar: 'Rechazar',
        });
        if (!ok) return;
        try {
            await api.post(`/solicitudes/rechazar`, { id });
            toast.success('Solicitud rechazada');
            queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            queryClient.invalidateQueries({ queryKey: ['solicitudes-pendientes'] });
        } catch (err) {
            toast.error('Error al rechazar');
        }
    };

    const handleMarcarVista = async (id: number) => {
        try {
            await api.post(`/solicitudes/marcar-vista`, { id });
            refetchNotif();
        } catch (err) { }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sauna-green" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center p-8 text-sauna-danger bg-sauna-danger-soft rounded-xl">
                Error al cargar el dashboard. Por favor intente nuevamente.
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-8">
            <InicioResumen metrics={metrics?.metrics ?? {}} nombre={user?.nombre_completo} />
            {/* Main Content Grid */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Left Column (2/3) */}
                <div className="space-y-5 lg:col-span-2">
                    {/* Active Timers Panel */}
                    <PanelTimersActivos />


                </div>

                {/* Right Column (1/3) */}
                <div className="space-y-5">
                    {/* Caja Status */}
                    {canSeeCaja && (
                        <Card>
                            <div className="flex items-center justify-between mb-4">
                                <h3 className={`font-bold text-sauna-ink`}>Estado de Caja</h3>
                                <Badge variant={metrics?.metrics?.caja_abierta ? 'success' : 'error'} dots>
                                    {metrics?.metrics?.caja_abierta ? 'Abierta' : 'Cerrada'}
                                </Badge>
                            </div>
                            <div className="space-y-4">
                                <div className={`p-4 rounded-card border bg-sauna-control border-sauna-border`}>
                                    <div className="flex justify-between items-center mb-2">
                                        <span className={`text-sm font-medium text-sauna-ink-secondary`}>Monto Inicial</span>
                                        <span className={`font-bold text-sauna-ink`}>
                                            {formatCurrency(metrics?.metrics?.monto_inicial || 0)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className={`text-sm font-medium text-sauna-ink-secondary`}>Total Actual</span>
                                        <span className={`text-xl font-black text-sauna-green`}>
                                            {formatCurrency(metrics?.metrics?.total_caja || 0)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )}


                    {/* Stock Alerts Small */}
                    {metrics?.metrics?.alertas_stock > 0 && (
                        <Card className={`border-l-4 border-l-red-500 overflow-hidden`}>
                            <div className="flex items-start gap-4 relative z-10">
                                <div className="p-2.5 bg-sauna-danger-soft rounded-xl shrink-0 text-sauna-danger">
                                    <AlertTriangle className="w-5 h-5" strokeWidth={2.5} />
                                </div>
                                <div>
                                    <h4 className={`font-bold text-sm text-sauna-ink`}>Atención Requerida</h4>
                                    <p className={`text-sm mt-1 font-medium text-sauna-ink-secondary`}>
                                        Hay <span className="text-sauna-danger font-bold">{metrics.metrics.alertas_stock}</span> productos con stock bajo.
                                    </p>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="mt-2 pl-0 hover:pl-2 transition-colors text-sauna-danger hover:text-sauna-danger hover:bg-transparent font-bold"
                                        onClick={() => navigate('/productos')}
                                    >
                                        Ver productos →
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    )}

                    {/* Solicitudes Panel (Admin Only) */}
                    {isAdmin && metrics?.metrics?.solicitudes_pendientes?.length > 0 && (
                        <Card className="border-l-4 border-l-amber-500">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-5 h-5 text-sauna-warning" />
                                    <h3 className="font-bold text-sauna-ink">Solicitudes de Ajuste</h3>
                                </div>
                                <span className="bg-sauna-warning-soft text-sauna-warning text-xs font-black px-2 py-0.5 rounded-full">
                                    {metrics.metrics.solicitudes_pendientes.length}
                                </span>
                            </div>
                            <div className="space-y-3">
                                {metrics.metrics.solicitudes_pendientes.map((sol: any) => (
                                    <div key={sol.id} className="p-3 bg-sauna-control rounded-xl border border-sauna-border text-sm">
                                        <div className="flex justify-between items-start mb-1">
                                            <span className="font-bold text-sauna-ink-secondary">{sol.cliente_nombre}</span>
                                            <span className="text-sm font-black text-sauna-green">S/ {parseFloat(sol.monto).toFixed(2)}</span>
                                        </div>
                                        <p className="text-sm text-sauna-ink-secondary mb-2 line-clamp-1 italic">"{sol.motivo}"</p>
                                        <div className="flex justify-between items-center mt-3">
                                            <span className="text-xs font-bold text-sauna-ink-muted uppercase tracking-tighter">De: {sol.solicitante_nombre}</span>
                                            <div className="flex gap-1.5">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs font-black uppercase text-sauna-danger hover:bg-sauna-danger-soft border-sauna-danger/20"
                                                    onClick={() => handleRechazarSolicitud(sol.id)}
                                                >
                                                    <XCircle className="w-3 h-3 mr-1" />
                                                    Rechazar
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    className="h-8 px-3 text-xs font-black uppercase bg-sauna-green hover:bg-sauna-green-hover shadow-md"
                                                    onClick={() => handleAprobarSolicitud(sol)}
                                                >
                                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                                    Aprobar
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}

                    {/* Panel de Notificaciones (Staff Only: Recepcionista/Cocina) */}
                    {isStaff && misNotificaciones?.length > 0 && (
                        <Card className="border-l-4 border-l-emerald-500">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                    <Bell className="w-5 h-5 text-sauna-green" />
                                    <h3 className="font-bold text-sauna-ink">Mis Solicitudes</h3>
                                </div>
                            </div>
                            <div className="space-y-3">
                                {misNotificaciones.map((notif: any) => (
                                    <div key={notif.id} className="p-3 bg-sauna-control rounded-xl border border-sauna-border text-sm relative group">
                                        <div className="flex justify-between items-start mb-1">
                                            <span className="font-bold text-sauna-ink-secondary italic text-sm truncate max-w-[120px] leading-none">
                                                {notif.motivo}
                                            </span>
                                            <div className="flex gap-2 items-center">
                                                {notif.estado === 'APROBADA' && notif.boleta_id && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-6 px-2 text-xs font-black uppercase bg-sauna-green-soft text-sauna-green hover:bg-sauna-green-hover border-none"
                                                        onClick={() => setAjusteAdminData({
                                                            id: notif.ingreso_id,
                                                            boleta_id: notif.boleta_id,
                                                            comprobante: notif.comprobante || `SOL-${notif.id}`,
                                                            total: notif.total || 0
                                                        })}
                                                    >
                                                        <Pencil className="w-2.5 h-2.5 mr-1" />
                                                        Editar
                                                    </Button>
                                                )}
                                                <Badge variant={notif.estado === 'APROBADA' ? 'success' : 'error'} className="text-xs py-0">
                                                    {notif.estado}
                                                </Badge>
                                            </div>
                                        </div>
                                        {notif.estado === 'APROBADA' && notif.boletas?.length > 1 && (
                                            <div className="mt-2 space-y-1"><p>Esta cuenta tiene varias boletas: {notif.boletas.map((b: any) => b.comprobante).join(', ')}.</p><p>La corrección individual aún no está disponible para esta cuenta.</p></div>
                                        )}
                                        <button
                                            onClick={() => handleMarcarVista(notif.id)}
                                            className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 bg-sauna-surface rounded-full shadow-sm text-sauna-ink-muted hover:text-sauna-ink-secondary"
                                        >
                                            <XCircle className="w-3 h-3" />
                                        </button>
                                        <p className="text-xs text-sauna-ink-muted mt-2 font-medium">Resolución: {format(new Date(notif.resuelto_at), "HH:mm")}</p>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}

                </div>
            </div>


            {/* Modal Ajuste Admin */}
            {ajusteAdminData && (
                <AjusteAdminModal
                    isOpen={!!ajusteAdminData}
                    onClose={() => {
                        setAjusteAdminData(null);
                        queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
                    }}
                    boleta={ajusteAdminData}
                />
            )}


        </div>
    );
}
