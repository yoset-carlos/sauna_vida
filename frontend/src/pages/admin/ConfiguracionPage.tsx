import { ControlLlavesSettings } from '../../components/admin/ControlLlavesSettings';
// frontend/src/pages/admin/ConfiguracionPage.tsx
import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Settings,
    Save,
    Printer,
    Building2,
    Coins,
    Plus,
    Trash2,
    Edit,
    Sliders,
    CheckCircle2,
    AlertCircle,
    Users,
    Baby,
    User,
    Star,
    Layers,
    Sparkles,
    Eye,
    Tag,
    Clock,
} from 'lucide-react';
import { Button, Card, Input, Spinner, Modal } from '../../components/ui';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { useConfirmacion } from '../../components/ui';

function getTarifaEstilo(categoria: string) {
    const c = (categoria || '').toUpperCase();
    if (c.includes('ADULTO') && !c.includes('MAYOR')) {
        return {
            bg: 'bg-emerald-500/10 dark:bg-emerald-500/20',
            border: 'border-emerald-500/30',
            text: 'text-emerald-600 dark:text-emerald-400',
            badgeBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
            gradient: 'from-emerald-500 to-teal-600',
            icon: Users,
        };
    }
    if (c.includes('NI') && !c.includes('NIVEL')) {
        return {
            bg: 'bg-sky-500/10 dark:bg-sky-500/20',
            border: 'border-sky-500/30',
            text: 'text-sky-600 dark:text-sky-400',
            badgeBg: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
            gradient: 'from-sky-500 to-blue-600',
            icon: Baby,
        };
    }
    if (c.includes('ADOLESC')) {
        return {
            bg: 'bg-purple-500/10 dark:bg-purple-500/20',
            border: 'border-purple-500/30',
            text: 'text-purple-600 dark:text-purple-400',
            badgeBg: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
            gradient: 'from-purple-500 to-indigo-600',
            icon: User,
        };
    }
    if (c.includes('ACADEMIA')) {
        return {
            bg: 'bg-amber-500/10 dark:bg-amber-500/20',
            border: 'border-amber-500/30',
            text: 'text-amber-600 dark:text-amber-400',
            badgeBg: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
            gradient: 'from-amber-500 to-orange-600',
            icon: Star,
        };
    }
    if (c.includes('MAYOR')) {
        return {
            bg: 'bg-teal-500/10 dark:bg-teal-500/20',
            border: 'border-teal-500/30',
            text: 'text-teal-600 dark:text-teal-400',
            badgeBg: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
            gradient: 'from-teal-500 to-emerald-600',
            icon: Users,
        };
    }
    return {
        bg: 'bg-sauna-control',
        border: 'border-sauna-border',
        text: 'text-sauna-ink',
        badgeBg: 'bg-sauna-control text-sauna-ink',
        gradient: 'from-slate-600 to-slate-800',
        icon: Tag,
    };
}

export default function ConfiguracionPage() {
    const queryClient = useQueryClient();
    const confirmar = useConfirmacion();

    const [activeTab, setActiveTab] = useState<'tarifas' | 'EMPRESA' | 'SISTEMA' | 'IMPRESION'>('tarifas');
    const [formValues, setFormValues] = useState<Record<string, string>>({});
    const [initialValues, setInitialValues] = useState<Record<string, string>>({});

    const [isTarifaModalOpen, setIsTarifaModalOpen] = useState(false);
    const [editingTarifa, setEditingTarifa] = useState<any>(null);
    const [tarifaForm, setTarifaForm] = useState({
        categoria: '',
        descripcion: '',
        precio: '',
        edad_minima: '',
        edad_maxima: '',
    });

    // 1. Obtener Tarifas
    const { data: tarifas, isLoading: loadingTarifas } = useQuery({
        queryKey: ['tarifas'],
        queryFn: async () => {
            const res = await api.get('/tarifas');
            return res.data.data;
        },
    });

    // 2. Obtener Configuraciones Globales
    const { data: configs, isLoading: loadingConfigs } = useQuery({
        queryKey: ['config'],
        queryFn: async () => {
            const res = await api.get('/admin/config');
            return res.data.data;
        },
    });

    useEffect(() => {
        if (configs) {
            const initial: Record<string, string> = {};
            configs.forEach((c: any) => {
                initial[c.codigo] = c.valor || '';
            });
            setFormValues(initial);
            setInitialValues(initial);
        }
    }, [configs]);

    // Verificar si hay cambios sin guardar
    const cambiosPendientes = useMemo(() => {
        let count = 0;
        Object.keys(formValues).forEach((key) => {
            if (formValues[key] !== (initialValues[key] || '')) {
                count++;
            }
        });
        return count;
    }, [formValues, initialValues]);

    // Mutación guardar tarifas
    const saveTarifaMutation = useMutation({
        mutationFn: (data: any) => {
            if (data.id) return api.post(`/tarifas/update`, data);
            return api.post('/tarifas', data);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tarifas'] });
            toast.success('Tarifa guardada correctamente');
            setIsTarifaModalOpen(false);
        },
        onError: (err: any) => toast.error(err.response?.data?.message || 'Error al guardar tarifa'),
    });

    // Mutación eliminar tarifa
    const deleteTarifaMutation = useMutation({
        mutationFn: (id: number) => api.post('/tarifas/delete', { id }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tarifas'] });
            toast.success('Tarifa eliminada del catálogo');
        },
        onError: (err: any) => toast.error(err.response?.data?.message || 'Error al eliminar tarifa'),
    });

    const handleDeleteTarifa = async (id: number, nombre: string) => {
        const { ok } = await confirmar({
            titulo: `Eliminar la tarifa «${nombre}»`,
            descripcion: 'Dejará de aparecer al registrar nuevos clientes. Esta acción no se puede deshacer.',
            tono: 'peligro',
            textoConfirmar: 'Eliminar tarifa',
        });
        if (!ok) return;

        deleteTarifaMutation.mutate(id);
    };

    const handleOpenTarifaModal = (tarifa?: any) => {
        if (tarifa) {
            setEditingTarifa(tarifa);
            setTarifaForm({
                categoria: tarifa.categoria || '',
                descripcion: tarifa.descripcion || '',
                precio: tarifa.precio?.toString() || '',
                edad_minima: tarifa.edad_minima?.toString() || '',
                edad_maxima: tarifa.edad_maxima?.toString() || '',
            });
        } else {
            setEditingTarifa(null);
            setTarifaForm({
                categoria: '',
                descripcion: '',
                precio: '',
                edad_minima: '',
                edad_maxima: '',
            });
        }
        setIsTarifaModalOpen(true);
    };

    const handleSaveTarifa = () => {
        if (!tarifaForm.categoria.trim() || !tarifaForm.precio) {
            toast.error('La categoría y el precio son obligatorios');
            return;
        }
        saveTarifaMutation.mutate({
            ...(editingTarifa ? { id: editingTarifa.id } : {}),
            ...tarifaForm,
        });
    };

    // Mutación guardar parámetros de configuración
    const configMutation = useMutation({
        mutationFn: (data: any) => api.post('/admin/config', data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['config'] });
            setInitialValues({ ...formValues });
            toast.success('Configuración global actualizada correctamente');
        },
        onError: () => toast.error('Error al guardar la configuración'),
    });

    const handleChange = (codigo: string, valor: string) => {
        setFormValues((prev) => ({ ...prev, [codigo]: valor }));
    };

    const handleSaveConfig = () => {
        configMutation.mutate(formValues);
    };

    // Agrupar configuraciones por categoría
    const grouped = useMemo(() => {
        return configs?.reduce((acc: any, curr: any) => {
            const cat = curr.categoria || 'SISTEMA';
            if (!acc[cat]) acc[cat] = [];
            acc[cat].push(curr);
            return acc;
        }, {}) || {};
    }, [configs]);

    const isLoading = loadingConfigs || loadingTarifas;

    if (isLoading) {
        return (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-3">
                <Spinner size="lg" />
                <p className="text-sm font-semibold text-sauna-ink-secondary">Cargando parámetros globales...</p>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6 pb-20">
            {/* HERO HEADER CON DEGRADADO */}
            <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-5 text-white shadow-xl sm:p-6"
            >
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-teal-300/15 blur-3xl" />

                <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 shadow-inner backdrop-blur-md ring-1 ring-white/25">
                            <Settings className="h-7 w-7 text-emerald-300" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                                    Configuración Global
                                </h1>
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-emerald-100 backdrop-blur-sm">
                                    <Sparkles className="h-3 w-3 text-amber-300" />
                                    Sistema & Parámetros
                                </span>
                            </div>
                            <p className="mt-1 text-sm text-emerald-100/90 sm:text-base">
                                Administra tarifas de ingreso, datos fiscales de la empresa y opciones operativas de caja.
                            </p>
                        </div>
                    </div>

                    {/* Botón Guardar Cambios */}
                    <div className="flex items-center gap-3">
                        {cambiosPendientes > 0 && (
                            <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40">
                                {cambiosPendientes} cambio{cambiosPendientes > 1 ? 's' : ''} pendiente{cambiosPendientes > 1 ? 's' : ''}
                            </span>
                        )}
                        <motion.button
                            whileHover={{ scale: 1.03 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={handleSaveConfig}
                            disabled={configMutation.isPending || cambiosPendientes === 0}
                            className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-lg transition-all ${
                                cambiosPendientes > 0
                                    ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-emerald-950/30 hover:brightness-105'
                                    : 'bg-white/10 text-white/50 backdrop-blur-md cursor-not-allowed'
                            }`}
                        >
                            <Save className="h-4 w-4" />
                            <span>{configMutation.isPending ? 'Guardando...' : 'Guardar Cambios'}</span>
                        </motion.button>
                    </div>
                </div>
            </motion.div>

            {/* PESTAÑAS DE NAVEGACIÓN TEMÁTICAS */}
            <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-sauna-border bg-sauna-surface p-1.5 shadow-sm no-scrollbar">
                {[
                    { id: 'tarifas', label: 'Tarifas de Ingreso', icon: Coins, count: tarifas?.length || 0 },
                    { id: 'EMPRESA', label: 'Empresa y Local', icon: Building2 },
                    { id: 'SISTEMA', label: 'Parámetros del Sistema', icon: Sliders },
                    { id: 'IMPRESION', label: 'Impresión y Tickets', icon: Printer },
                ].map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            type="button"
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`relative flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all sm:text-sm ${
                                isActive
                                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/20 ring-1 ring-emerald-500'
                                    : 'text-sauna-ink-secondary hover:bg-sauna-control hover:text-sauna-ink'
                            }`}
                        >
                            <tab.icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-sauna-ink-muted'}`} />
                            <span>{tab.label}</span>
                            {tab.count !== undefined && (
                                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                                    isActive ? 'bg-white/20 text-white' : 'bg-sauna-control text-sauna-ink-muted'
                                }`}>
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            <ControlLlavesSettings/>

            {/* CONTENIDO DE PESTAÑAS */}
            <AnimatePresence mode="wait">
                {/* PESTAÑA 1: TARIFAS DE INGRESO */}
                {activeTab === 'tarifas' && (
                    <motion.div
                        key="tab-tarifas"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-4"
                    >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-base font-black tracking-tight text-sauna-ink sm:text-lg">
                                    Tarifario de Ingresos
                                </h2>
                                <p className="text-xs text-sauna-ink-secondary">
                                    Precios por persona y tramos de edad disponibles en la botonera de registro de clientes.
                                </p>
                            </div>

                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={() => handleOpenTarifaModal()}
                                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-950/20 transition-all hover:bg-emerald-700 sm:text-sm"
                            >
                                <Plus className="h-4 w-4 stroke-[2.5]" />
                                <span>Nueva Tarifa</span>
                            </motion.button>
                        </div>

                        {/* Cuadrícula de tarjetas de tarifas */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {tarifas?.map((t: any) => {
                                const estilo = getTarifaEstilo(t.categoria);
                                const IconComponent = estilo.icon;

                                return (
                                    <motion.div
                                        key={t.id}
                                        whileHover={{ y: -2 }}
                                        transition={{ duration: 0.15 }}
                                        className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-sauna-border bg-sauna-surface p-5 shadow-sm transition-all hover:border-emerald-500/40 hover:shadow-md"
                                    >
                                        <div>
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3">
                                                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${estilo.border} ${estilo.bg}`}>
                                                        <IconComponent className={`h-5 w-5 ${estilo.text}`} />
                                                    </div>
                                                    <div>
                                                        <h3 className="font-black text-sauna-ink text-sm sm:text-base leading-tight">
                                                            {t.categoria}
                                                        </h3>
                                                        <span className={`inline-block mt-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${estilo.badgeBg}`}>
                                                            {t.edad_minima !== null && t.edad_maxima !== null
                                                                ? `${t.edad_minima} a ${t.edad_maxima} años`
                                                                : 'Todo público'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <p className="mt-3 line-clamp-2 text-xs text-sauna-ink-secondary">
                                                {t.descripcion || 'Sin descripción adicional asignada.'}
                                            </p>
                                        </div>

                                        <div className="mt-5 flex items-center justify-between border-t border-sauna-border/60 pt-3">
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-sauna-ink-muted">Precio Unitario</span>
                                                <p className="font-mono text-xl font-black text-emerald-600 dark:text-emerald-400">
                                                    S/ {Number(t.precio).toFixed(2)}
                                                </p>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenTarifaModal(t)}
                                                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-600 transition-colors hover:bg-sky-600 hover:text-white dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-600"
                                                    title="Editar tarifa"
                                                >
                                                    <Edit className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteTarifa(t.id, t.categoria)}
                                                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 transition-colors hover:bg-rose-600 hover:text-white dark:bg-rose-500/20 dark:text-rose-300 dark:hover:bg-rose-600"
                                                    title="Eliminar tarifa"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}

                            {/* Tarjeta interactiva para crear nueva tarifa */}
                            <motion.button
                                whileHover={{ scale: 1.01 }}
                                whileTap={{ scale: 0.99 }}
                                type="button"
                                onClick={() => handleOpenTarifaModal()}
                                className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-500/30 bg-emerald-500/5 p-6 text-center text-emerald-700 transition-all hover:border-emerald-500 hover:bg-emerald-500/10 dark:text-emerald-300"
                            >
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md">
                                    <Plus className="h-5 w-5 stroke-[3]" />
                                </div>
                                <span className="text-sm font-bold">Agregar Nueva Tarifa</span>
                                <span className="text-xs text-sauna-ink-muted">Configura una nueva categoría o promoción de ingreso</span>
                            </motion.button>
                        </div>
                    </motion.div>
                )}

                {/* PESTAÑAS 2, 3 Y 4: PARÁMETROS CONFIGURABLES */}
                {activeTab !== 'tarifas' && (
                    <motion.div
                        key={`tab-${activeTab}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-black tracking-tight text-sauna-ink sm:text-lg">
                                    {activeTab === 'EMPRESA'
                                        ? 'Datos Fiscales y del Establecimiento'
                                        : activeTab === 'SISTEMA'
                                        ? 'Parámetros Operativos del Sistema'
                                        : 'Formato de Impresión de Comprobantes'}
                                </h2>
                                <p className="text-xs text-sauna-ink-secondary">
                                    {activeTab === 'EMPRESA'
                                        ? 'Razón social, RUC comercial, dirección física y teléfonos de contacto para comprobantes.'
                                        : activeTab === 'SISTEMA'
                                        ? 'Símbolo monetario, tolerancias de tiempo y comportamiento general del punto de venta.'
                                        : 'Textos de cabecera, despedida y avisos impresos al pie del ticket térmico.'}
                                </p>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-sauna-border bg-sauna-surface p-5 shadow-sm">
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                {(grouped[activeTab] || []).map((conf: any) => {
                                    const valorActual = formValues[conf.codigo] || '';
                                    const valorOriginal = initialValues[conf.codigo] || '';
                                    const fueModificado = valorActual !== valorOriginal;

                                    return (
                                        <div
                                            key={conf.codigo}
                                            className={`rounded-xl border p-4 transition-all ${
                                                fueModificado
                                                    ? 'border-amber-500/50 bg-amber-500/5 shadow-sm ring-1 ring-amber-500/30'
                                                    : 'border-sauna-border bg-sauna-control/40 hover:bg-sauna-control'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <label
                                                    htmlFor={`config-${conf.codigo}`}
                                                    className="text-xs font-bold uppercase tracking-wider text-sauna-ink"
                                                >
                                                    {conf.descripcion || conf.codigo}
                                                </label>
                                                <span className="font-mono text-[10px] font-bold text-sauna-ink-muted">
                                                    {conf.codigo}
                                                </span>
                                            </div>

                                            <div className="mt-2">
                                                <input
                                                    id={`config-${conf.codigo}`}
                                                    name={conf.codigo}
                                                    type="text"
                                                    value={valorActual}
                                                    onChange={(e) => handleChange(conf.codigo, e.target.value)}
                                                    className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-surface px-3.5 text-sm font-semibold text-sauna-ink shadow-sm outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                                />
                                            </div>

                                            {fueModificado && (
                                                <p className="mt-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                                    Modificado (original: {valorOriginal || 'Vacío'})
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}

                                {(!grouped[activeTab] || grouped[activeTab].length === 0) && (
                                    <div className="col-span-2 py-12 text-center text-xs font-medium text-sauna-ink-muted">
                                        No hay parámetros registrados bajo esta categoría.
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* MODAL DE CREACIÓN / EDICIÓN DE TARIFA */}
            {isTarifaModalOpen && (
                <Modal
                    isOpen={isTarifaModalOpen}
                    onClose={() => setIsTarifaModalOpen(false)}
                    title={editingTarifa ? 'Editar Tarifa de Ingreso' : 'Nueva Tarifa de Ingreso'}
                    size="md"
                >
                    <div className="space-y-5">
                        {/* Previsualización en vivo de la tarjeta */}
                        <div className="space-y-1.5">
                            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sauna-ink-muted">
                                <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Vista Previa en Registro</span>
                            </span>
                            <div className="rounded-xl border border-sauna-border bg-sauna-control/50 p-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                                            <Coins className="h-5 w-5" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-black text-sauna-ink">
                                                {tarifaForm.categoria || 'NOMBRE DE TARIFA'}
                                            </p>
                                            <p className="text-xs text-sauna-ink-muted">
                                                {tarifaForm.edad_minima && tarifaForm.edad_maxima
                                                    ? `${tarifaForm.edad_minima} a ${tarifaForm.edad_maxima} años`
                                                    : 'Todo público'}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="font-mono text-lg font-black text-emerald-600 dark:text-emerald-400">
                                        S/ {parseFloat(tarifaForm.precio || '0').toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Campos del formulario */}
                        <div className="space-y-4">
                            <div>
                                <label htmlFor="tarifa-categoria" className="mb-1 block text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                    Nombre o Categoría *
                                </label>
                                <input
                                    id="tarifa-categoria"
                                    name="categoria"
                                    value={tarifaForm.categoria}
                                    onChange={(e) => setTarifaForm((p) => ({ ...p, categoria: e.target.value.toUpperCase() }))}
                                    placeholder="Ej. ADULTO, NIÑO, PROMOCIÓN MARTES..."
                                    className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-control px-3.5 text-sm font-bold text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:bg-sauna-surface focus:ring-2 focus:ring-emerald-500/20"
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label htmlFor="tarifa-precio" className="mb-1 block text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                    Precio de Ingreso (Soles) *
                                </label>
                                <div className="relative">
                                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-black text-sauna-ink-muted">
                                        S/
                                    </span>
                                    <input
                                        id="tarifa-precio"
                                        name="precio"
                                        type="number"
                                        step="0.01"
                                        value={tarifaForm.precio}
                                        onChange={(e) => setTarifaForm((p) => ({ ...p, precio: e.target.value }))}
                                        placeholder="0.00"
                                        className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-control pl-10 pr-3.5 font-mono text-sm font-black text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:bg-sauna-surface focus:ring-2 focus:ring-emerald-500/20"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="tarifa-descripcion" className="mb-1 block text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                    Descripción o Condiciones
                                </label>
                                <input
                                    id="tarifa-descripcion"
                                    name="descripcion"
                                    value={tarifaForm.descripcion}
                                    onChange={(e) => setTarifaForm((p) => ({ ...p, descripcion: e.target.value }))}
                                    placeholder="Detalle de acceso, toalla incluida, etc..."
                                    className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-control px-3.5 text-sm font-medium text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:bg-sauna-surface focus:ring-2 focus:ring-emerald-500/20"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label htmlFor="tarifa-edad-minima" className="mb-1 block text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                        Edad Mínima
                                    </label>
                                    <input
                                        id="tarifa-edad-minima"
                                        name="edad_minima"
                                        type="number"
                                        value={tarifaForm.edad_minima}
                                        onChange={(e) => setTarifaForm((p) => ({ ...p, edad_minima: e.target.value }))}
                                        placeholder="Ej. 0"
                                        className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-control px-3.5 text-sm font-semibold text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:bg-sauna-surface focus:ring-2 focus:ring-emerald-500/20"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="tarifa-edad-maxima" className="mb-1 block text-xs font-bold uppercase tracking-wider text-sauna-ink-secondary">
                                        Edad Máxima
                                    </label>
                                    <input
                                        id="tarifa-edad-maxima"
                                        name="edad_maxima"
                                        type="number"
                                        value={tarifaForm.edad_maxima}
                                        onChange={(e) => setTarifaForm((p) => ({ ...p, edad_maxima: e.target.value }))}
                                        placeholder="Ej. 99"
                                        className="h-11 w-full rounded-xl border border-sauna-border bg-sauna-control px-3.5 text-sm font-semibold text-sauna-ink outline-none transition-all placeholder:text-sauna-ink-muted focus:border-emerald-500 focus:bg-sauna-surface focus:ring-2 focus:ring-emerald-500/20"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Botones de acción */}
                        <div className="flex flex-col-reverse gap-2.5 border-t border-sauna-border pt-4 sm:flex-row sm:justify-end">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setIsTarifaModalOpen(false)}
                                disabled={saveTarifaMutation.isPending}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                onClick={handleSaveTarifa}
                                isLoading={saveTarifaMutation.isPending}
                                disabled={!tarifaForm.categoria.trim() || !tarifaForm.precio}
                                className="sm:min-w-36"
                            >
                                {editingTarifa ? 'Guardar Cambios' : 'Crear Tarifa'}
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
