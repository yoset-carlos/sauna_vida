import { useState, useEffect } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { Button, Modal } from '../ui';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    ingresoId: number;
    onSuccess: () => void;
    currentData?: any;
}

// Map a tariff category to its DB column name
const tarifaToKey = (categoria: string): string => {
    const cat = categoria.toUpperCase().trim();
    if (cat.includes('ADULTO') && !cat.includes('MAYOR')) return 'cantidad_adultos';
    if (cat.includes('NI') && !cat.includes('NIVEL')) return 'cantidad_ninos';
    if (cat.includes('ADOLESC')) return 'cantidad_adolescentes';
    if (cat.includes('MAYOR')) return 'cantidad_adultos_mayores';
    if (cat.includes('ACADEMIA')) return 'cantidad_academia';
    return 'cantidad_' + categoria.toLowerCase().trim().replace(/[^a-z0-9_]+/g, '_');
};

export function AddPersonasModal({ isOpen, onClose, ingresoId, onSuccess, currentData }: Props) {
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [isLoading, setIsLoading] = useState(false);

    const { data: tarifas } = useQuery({
        queryKey: ['tarifas'],
        queryFn: async () => {
            const res = await api.get('/tarifas');
            return (res.data.data || []).filter((t: any) => t.activo);
        }
    });

    // Reset and initialize with current values on open
    useEffect(() => {
        if (isOpen && currentData && tarifas) {
            const initial: Record<string, number> = {};
            tarifas.forEach((t: any) => {
                const key = (t.clave || tarifaToKey(t.categoria));
                initial[key] = parseInt(currentData[key] || 0);
            });
            initial['cantidad_candados'] = parseInt(currentData.llaves_entregadas || 0);
            setCounts(initial);
        }
    }, [isOpen, currentData, tarifas]);

    const handleIncrement = (key: string) => {
        setCounts(prev => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
    };

    const handleDecrement = (key: string) => {
        setCounts(prev => ({ ...prev, [key]: Math.max(0, (prev[key] || 0) - 1) }));
    };

    const handleSubmit = async () => {
        if (!currentData || !tarifas) return;

        const deltas: Record<string, number> = {};
        tarifas.forEach((t: any) => {
            const key = (t.clave || tarifaToKey(t.categoria));
            const current = parseInt(currentData[key] || 0);
            const delta = (counts[key] || 0) - current;
            if (delta !== 0) deltas[key] = delta;
        });

        const candadosDelta = (counts['cantidad_candados'] || 0) - parseInt(currentData.llaves_entregadas || 0);
        if (currentData.modalidad_llaves!=='NUMERACION' && candadosDelta !== 0) deltas['cantidad_candados'] = candadosDelta;

        if (Object.keys(deltas).length === 0) {
            toast.error('No se han detectado cambios en las cantidades');
            return;
        }

        setIsLoading(true);
        try {
            await api.post('/ingresos/agregar-personas', {
                ingreso_id: ingresoId,
                ...deltas
            });
            toast.success('Capacidad actualizada correctamente');
            onSuccess();
            onClose();
        } catch (error) {
            console.error(error);
            toast.error('Error al guardar los ajustes');
        } finally {
            setIsLoading(false);
        }
    };

    const dynamicCategories = (tarifas || []).map((t: any) => ({
        key: (t.clave || tarifaToKey(t.categoria)),
        label: t.categoria,
        sub: `S/ ${Number(t.precio).toFixed(2)}`
    }));

    const allCategories = [
        ...dynamicCategories,
        ...(currentData?.modalidad_llaves==='NUMERACION'?[]:[{ key: 'cantidad_candados', label: 'Candados', sub: 'Llaves/Accesorios' }])
    ];

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md">
            <div className="space-y-5 p-5 sm:p-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Users className="size-5 shrink-0 text-sauna-green" />
                        <div>
                            <h2 className="text-xl font-bold text-sauna-ink">Ajustar capacidad</h2>
                            <p className="text-sm text-sauna-ink-secondary">Modifica el total de personas o ítems</p>
                        </div>
                    </div>
                </div>

                <div className="space-y-3">
                    {allCategories.map((cat) => {
                        const val = counts[cat.key] || 0;
                        return (
                            <div key={cat.key} className="flex items-center justify-between gap-3 border-b border-sauna-border py-3 last:border-0">
                                <div className="flex-1">
                                    <p className="font-bold text-sauna-ink">{cat.label}</p>
                                    <p className="text-xs text-sauna-ink-muted font-medium mt-1">{cat.sub}</p>
                                </div>

                                <div className="flex items-center gap-3 rounded-control bg-sauna-control p-1 ring-1 ring-sauna-border/60">
                                    <button
                                        onClick={() => handleDecrement(cat.key)}
                                        disabled={val <= 0}
                                        className={`flex size-9 items-center justify-center rounded-control font-bold
 ${val <= 0
 ? 'bg-transparent text-sauna-ink-muted cursor-not-allowed'
 : 'bg-sauna-surface text-sauna-ink-secondary ring-1 ring-sauna-border hover:bg-sauna-control'}`}
                                    >
                                        -
                                    </button>

                                    <div className="w-10 text-center">
                                        <span className="text-xl font-black text-sauna-ink tabular-nums">
                                            {val}
                                        </span>
                                    </div>

                                    <button
                                        onClick={() => handleIncrement(cat.key)}
                                        className="flex size-9 items-center justify-center rounded-control bg-sauna-green font-bold text-sauna-on-accent hover:bg-sauna-green-hover active:scale-95"
                                    >
                                        +
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-sauna-border pt-4 sm:flex-row sm:justify-end">
                    <Button variant="secondary" onClick={onClose} className="sm:min-w-28" disabled={isLoading}>
                        Cancelar
                    </Button>
                    <Button
                        variant="primary"
                        onClick={handleSubmit}
                        className="sm:min-w-40"
                        isLoading={isLoading}
                        icon={<UserPlus className="w-3.5 h-3.5" />}
                    >
                        Guardar Cambios
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
