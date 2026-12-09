import { useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, Button, Badge, Spinner } from '../ui';
import { Key, Package, RotateCcw, Clock, Play, Trash2, ShoppingBag } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { ServicioTimer } from '../timers/ServicioTimer';
import { useTimers } from '../../context/TimerContext';
import { useConfirmacion } from '../ui';

interface Props {
    ingresoId: number;
    isOpen: boolean;
    onClose: () => void;
}

export function DetalleIngresoModal({ ingresoId, isOpen, onClose }: Props) {
    const queryClient = useQueryClient();
    const confirmar = useConfirmacion();
    const { refreshTimers, timersPorIngreso } = useTimers();
    const [startingService, setStartingService] = useState<number | null>(null);
    const { currentRole } = useAuthStore();
    const isCocina = currentRole?.nombre?.toUpperCase() === 'COCINA';
    const [deletingId, setDeletingId] = useState<number | null>(null);

    // 1. Obtener Consumos
    const { data: consumos } = useQuery({
        queryKey: ['consumos', ingresoId],
        queryFn: async () => {
            const res = await api.get(`/consumos?ingreso_id=${ingresoId}`);
            return res.data.data;
        }
    });

    // 2. Obtener Info del Ingreso (Estado de llaves)
    const { data: ingreso } = useQuery({
        queryKey: ['ingreso', ingresoId],
        queryFn: async () => {
            const res = await api.get('/ingresos/activos');
            const found = res.data.data.find((i: any) => i.id === ingresoId);
            return found || {};
        },
        refetchInterval: 5000
    });

    // 3. Obtener Timers de este ingreso
    const timers = timersPorIngreso.get(Number(ingresoId)) ?? [];

    const keyReturnOperation = useRef<{ ingreso: number; id: string } | null>(null);
    const returnKeyMutation = useMutation({
        mutationFn: () => {
            if (!keyReturnOperation.current || keyReturnOperation.current.ingreso !== ingresoId) {
                keyReturnOperation.current = { ingreso: ingresoId, id: (globalThis.crypto?.randomUUID?.() || 'llave-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)) };
            }
            return api.post('/ingresos/devolver-llaves', {
                ingreso_id: ingresoId, cantidad: 1, operacion_id: keyReturnOperation.current.id,
            });
        },
        onSuccess: () => {
            keyReturnOperation.current = null;
            queryClient.invalidateQueries({ queryKey: ['ingreso'] });
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            toast.success('Llave devuelta');
        },
        onError: (err: any) => toast.error(err.response?.data?.error?.message || 'Error al devolver llave')
    });

    const returnItemMutation = useMutation({
        mutationFn: (data: { id: number, estado: string }) =>
            api.post('/consumos/devolver', { consumo_id: data.id, estado: data.estado }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['consumos'] });
            toast.success('Item actualizado');
        },
        onError: () => toast.error('Error al actualizar item')
    });

    const deleteConsumoMutation = useMutation({
        mutationFn: (id: number) => api.delete(`/consumos/${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['consumos', ingresoId] });
            queryClient.invalidateQueries({ queryKey: ['activos'] });
            refreshTimers();
            toast.success('Consumo eliminado correctamente');
        },
        onError: () => toast.error('Error al eliminar el consumo')
    });

    const handleStartService = async (consumoId: number) => {
        setStartingService(consumoId);
        try {
            await api.post('/consumos/iniciar-servicio', { consumo_id: consumoId });
            toast.success('¡Servicio iniciado!');
            refreshTimers();
        } catch (error: any) {
            const msg = error.response?.data?.error?.message || 'Error al iniciar el servicio';
            toast.error(msg);
        } finally {
            setStartingService(null);
        }
    };

    const handleDeleteConsumo = async (id: number) => {
        const { ok } = await confirmar({
            titulo: 'Quitar este consumo',
            descripcion: 'Se descuenta de la cuenta y el stock vuelve a su sitio.',
            tono: 'peligro',
            textoConfirmar: 'Quitar consumo',
        });
        if (!ok) return;

        setDeletingId(id);
        try {
            await deleteConsumoMutation.mutateAsync(id);
        } finally {
            setDeletingId(null);
        }
    };

    if (!isOpen) return null;

    const alquileres = consumos?.filter((c: any) => c.tipo === 'ALQUILER');
    const llavesPendientes = (ingreso?.llaves_entregadas || 0) - (ingreso?.llaves_devueltas || 0);

    // Servicios con timers
    const pendienteTimers = timers?.filter((t: any) => t.estado === 'PENDIENTE') || [];
    const activeTimers = timers?.filter((t: any) => t.estado !== 'PENDIENTE') || [];
    const hasTimers = timers && timers.length > 0;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Detalle de Cuenta: ${ingreso?.codigo || '...'}`}>
            <div className="space-y-6">

                {/* Sección Servicios - Mostrar primero si hay timers */}
                {hasTimers && (
                    <div className="bg-sauna-green-soft/50 p-5 rounded-card border border-sauna-green/20">
                        <h3 className="text-sm font-bold text-sauna-green uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Clock className="w-4 h-4" /> Servicios
                            {pendienteTimers.length > 0 && (
                                <span className="bg-sauna-warning-soft text-sauna-warning text-xs font-black px-2 py-0.5 rounded-full ml-auto">
                                    {pendienteTimers.length} POR INICIAR
                                </span>
                            )}
                        </h3>

                        <div className="space-y-3">
                            {/* Servicios PENDIENTES - con botón Iniciar grande */}
                            {pendienteTimers.map((timer: any) => (
                                <div key={timer.consumo_id} className="flex items-center justify-between p-3 bg-sauna-surface border border-sauna-warning/20 rounded-xl shadow-sm">
                                    <div className="flex items-center gap-3">
                                        <div className="w-2 h-2 rounded-full bg-sauna-warning animate-pulse" />
                                        <div>
                                            <p className="font-bold text-sauna-ink text-sm">{timer.producto_nombre}</p>
                                            <span className="text-xs font-bold text-sauna-warning uppercase bg-sauna-warning-soft px-1.5 py-0.5 rounded">
                                                No Iniciado • {timer.minutos_restantes} min
                                            </span>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleStartService(timer.consumo_id)}
                                        disabled={startingService === timer.consumo_id}
                                        className="flex items-center gap-2 h-9 px-4 rounded-control bg-sauna-green hover:bg-sauna-green-hover text-sauna-on-accent text-sm font-bold uppercase shadow-md transition-[color,background-color,border-color,opacity] disabled:opacity-50"
                                    >
                                        {startingService === timer.consumo_id ? (
                                            <div className="w-4 h-4 border-2 border-sauna-on-accent border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                            <Play className="w-3.5 h-3.5 fill-current" />
                                        )}
                                        Iniciar
                                    </button>
                                </div>
                            ))}

                            {/* Servicios EN_CURSO - con timer countdown */}
                            {activeTimers.map((timer: any) => (
                                <div key={timer.consumo_id} className="flex items-center justify-between p-3 bg-sauna-surface border border-sauna-green/20 rounded-xl shadow-sm">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-2 h-2 rounded-full ${timer.vencido ? 'bg-sauna-danger animate-pulse' : 'bg-sauna-green'}`} />
                                        <p className="font-bold text-sauna-ink text-sm">{timer.producto_nombre}</p>
                                    </div>
                                    <ServicioTimer
                                        consumoId={timer.consumo_id}
                                        showLabel={false}
                                        className="text-sm font-black"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Sección Llaves */}
                {!isCocina && (
                    <div className="bg-sauna-control p-5 rounded-card border border-sauna-border">
                        <h3 className="text-sm font-bold text-sauna-ink-secondary uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Key className="w-4 h-4" /> Control de Llaves
                        </h3>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-2xl md:text-3xl font-black text-sauna-ink">
                                    {llavesPendientes} <span className="text-sm font-medium text-sauna-ink-muted">/ {ingreso?.llaves_entregadas || 0}</span>
                                </p>
                                <p className="text-sm font-bold text-sauna-warning uppercase mt-1">
                                    {llavesPendientes > 0 ? 'Pendientes de devolución' : 'Todas devueltas'}
                                </p>
                            </div>

                            <Button
                                variant="secondary"
                                disabled={llavesPendientes <= 0 || returnKeyMutation.isPending}
                                onClick={() => returnKeyMutation.mutate()}
                                isLoading={returnKeyMutation.isPending}
                                className={llavesPendientes > 0 ? 'bg-sauna-warning-soft text-sauna-warning hover:bg-sauna-warning border-sauna-warning/20' : ''}
                            >
                                <RotateCcw className="w-4 h-4 mr-2" />
                                Devolver 1 Llave
                            </Button>
                        </div>
                    </div>
                )}

                {/* Sección Alquileres */}
                {!isCocina && (
                    <div>
                        <h3 className="text-sm font-bold text-sauna-ink-secondary uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Package className="w-4 h-4" /> Prendas en Alquiler
                        </h3>

                        {alquileres?.length === 0 ? (
                            <div className="text-center py-8 bg-sauna-control rounded-xl border border-dashed border-sauna-border">
                                <p className="text-sauna-ink-muted font-medium">No hay prendas alquiladas en esta cuenta</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {alquileres?.map((item: any) => (
                                    <div key={item.id} className="flex justify-between items-center p-3 bg-sauna-surface border border-sauna-border rounded-xl shadow-sm">
                                        <div>
                                            <p className="font-bold text-sauna-ink">{item.producto_nombre}</p>
                                            <Badge variant={item.estado_alquiler === 'EN_USO' ? 'warning' : item.estado_alquiler === 'DEVUELTO' ? 'success' : 'error'}>
                                                {item.estado_alquiler}
                                            </Badge>
                                        </div>

                                        {item.estado_alquiler === 'EN_USO' && (
                                            <div className="flex gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="bg-sauna-green-soft text-sauna-green hover:bg-sauna-green-soft border-sauna-green/20"
                                                    onClick={() => returnItemMutation.mutate({ id: item.id, estado: 'DEVUELTO' })}
                                                    disabled={returnItemMutation.isPending}
                                                >
                                                    Devolver
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="bg-sauna-danger-soft text-sauna-danger hover:bg-sauna-danger-soft border-sauna-danger/20"
                                                    onClick={async () => {
                                                        const { ok } = await confirmar({
                                                            titulo: `Marcar ${item.producto_nombre} como perdido`,
                                                            descripcion:
                                                                'Cambia el estado del alquiler. El cargo por la pérdida '
                                                                + 'todavía hay que añadirlo a mano en el cobro.',
                                                            tono: 'peligro',
                                                            textoConfirmar: 'Marcar perdido',
                                                        });
                                                        if (!ok) return;

                                                        returnItemMutation.mutate({ id: item.id, estado: 'PERDIDO' });
                                                    }}
                                                    disabled={returnItemMutation.isPending}
                                                >
                                                    Perdido
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Sección Consumos de Productos (Nueva para Cocina y General) */}
                <div>
                    <h3 className="text-sm font-bold text-sauna-ink-secondary uppercase tracking-widest mb-4 flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4" /> Productos y Bebidas
                    </h3>

                    {consumos?.filter((c: any) => c.tipo === 'VENTA').length === 0 ? (
                        <div className="text-center py-8 bg-sauna-control rounded-xl border border-dashed border-sauna-border">
                            <p className="text-sauna-ink-muted font-medium">No hay productos registrados</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {consumos?.filter((c: any) => c.tipo === 'VENTA').map((item: any) => (
                                <div key={item.id} className="flex justify-between items-center p-3 bg-sauna-surface border border-sauna-border rounded-xl shadow-sm group">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-control bg-sauna-control flex items-center justify-center text-sauna-ink-muted font-bold text-xs">
                                            {item.cantidad}x
                                        </div>
                                        <div>
                                            <p className="font-bold text-sauna-ink text-sm">{item.producto_nombre}</p>
                                            {!isCocina && (
                                                <span className="text-xs text-sauna-ink-muted font-bold uppercase">
                                                    S/ {parseFloat(item.total).toFixed(2)}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Cocina no ve papelera en el historial completo.
                                        Su «deshacer» vive en el panel de agregar
                                        consumo y solo alcanza a lo que acaba de
                                        meter; corregir lo antiguo es de Recepción.
                                        El servidor aplica la misma regla, así que
                                        esconder el botón no es la protección: es
                                        no ofrecer algo que responderá 403. */}
                                    {!isCocina && (
                                        <button
                                            onClick={() => handleDeleteConsumo(item.id)}
                                            disabled={deletingId === item.id}
                                            className="p-2 text-sauna-ink-muted hover:text-sauna-danger hover:bg-sauna-danger-soft rounded-control transition-[color,background-color,border-color,opacity] opacity-0 group-hover:opacity-100 disabled:opacity-50"
                                            title="Eliminar este consumo"
                                        >
                                            {deletingId === item.id ? <Spinner size="sm" /> : <Trash2 className="w-4 h-4" />}
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex justify-end pt-4 border-t border-sauna-border">
                    <Button variant="primary" onClick={onClose}>
                        Cerrar
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
