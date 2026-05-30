import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import { X, Clock, User, Loader2, Check } from 'lucide-react';

interface Visita {
    id: number;
    cliente: {
        nombre: string;
        dni: string;
    };
    llaves: Array<{ numero: number }>;
}

interface NuevaDuchaModalProps {
    onClose: () => void;
    onSuccess: (nuevaDucha: any) => void;
}

const NuevaDuchaModal = ({ onClose, onSuccess }: NuevaDuchaModalProps) => {
    const [visitas, setVisitas] = useState<Visita[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [selectedVisitaId, setSelectedVisitaId] = useState<number | null>(null);

    const fetchVisitas = async () => {
        try {
            const res = await api.get('/visitas/activas');
            setVisitas(res.data);
        } catch (error) {
            console.error('Error al cargar visitas:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVisitas();
    }, []);

    const handleConfirmar = async () => {
        if (!selectedVisitaId) return;
        setSubmitting(true);
        try {
            // Buscamos el servicio de ducha
            const resServicios = await api.get('/servicios');
            let servicioDucha = resServicios.data.find((s: any) => s.nombre.toLowerCase().includes('ducha'));

            if (!servicioDucha) {
                alert('No se encontró el servicio de Ducha. Por favor, agréguelo primero en la sección de servicios.');
                setSubmitting(false);
                return;
            }

            const resConsumo = await api.post('/consumos', {
                visita_id: selectedVisitaId,
                servicio_id: servicioDucha.id,
                cantidad: 1,
            });

            const visita = visitas.find(v => v.id === selectedVisitaId);
            const consumoId = resConsumo.data.consumo?.id || resConsumo.data.id || Date.now();

            onSuccess({
                id: consumoId,
                visitaId: selectedVisitaId,
                clienteNombre: visita?.cliente.nombre || 'Cliente',
                llave: visita?.llaves[0]?.numero || 'N/A',
                startTime: null,
                duration: 15 * 60, // 15 minutos en segundos
            });
        } catch (error) {
            console.error('Error al iniciar ducha:', error);
            alert('No se pudo iniciar la ducha. Verifique que el servicio esté configurado.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-6 bg-emerald-950/80 animate-fade-in">
            <div className="bg-white max-w-lg w-full rounded-[2.5rem] shadow-2xl border border-emerald-100 overflow-hidden animate-slide-up">
                <div className="p-8 border-b border-emerald-50 flex justify-between items-center bg-emerald-50/50">
                    <div className="flex gap-4 items-center">
                        <div className="w-12 h-12 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-emerald-600/20">
                            <Clock size={20} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-emerald-950 tracking-tight">Nueva Ducha</h2>
                            <p className="text-[10px] text-emerald-500 font-black uppercase tracking-widest mt-1">15 Minutos • S/ 5.00</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-10 h-10 flex items-center justify-center bg-emerald-50 hover:bg-rose-100 rounded-xl text-emerald-400 hover:text-rose-500 transition-all">
                        <X size={18} />
                    </button>
                </div>

                <div className="p-8">
                    <p className="text-xs font-black text-emerald-800/60 uppercase tracking-widest mb-4">Seleccionar Cliente en Sala:</p>
                    {loading ? (
                        <div className="flex justify-center py-10">
                            <Loader2 className="animate-spin text-emerald-500" size={32} />
                        </div>
                    ) : visitas.length === 0 ? (
                        <div className="text-center py-10">
                            <p className="text-emerald-300 font-black uppercase tracking-widest text-[10px]">No hay clientes activos en sala</p>
                        </div>
                    ) : (
                        <div className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-2">
                            {visitas.map((visita) => (
                                <button
                                    key={visita.id}
                                    onClick={() => setSelectedVisitaId(visita.id)}
                                    className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between group
                                        ${selectedVisitaId === visita.id
                                            ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                                            : 'bg-emerald-50/50 border-emerald-100 text-emerald-600 hover:border-emerald-300'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center border
                                            ${selectedVisitaId === visita.id ? 'bg-white/20 border-white/30 text-white' : 'bg-white border-emerald-100 text-emerald-400'}`}>
                                            <User size={18} />
                                        </div>
                                        <div className="text-left">
                                            <p className="font-black tracking-tight">{visita.cliente.nombre}</p>
                                            <p className={`text-[10px] font-bold uppercase opacity-70`}>Llave: {visita.llaves.map(l => l.numero).join(', ')}</p>
                                        </div>
                                    </div>
                                    {selectedVisitaId === visita.id && <Check size={20} />}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="mt-8 flex gap-3">
                        <button
                            onClick={onClose}
                            className="flex-1 h-14 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] transition-all"
                        >
                            Cancelar
                        </button>
                        <button
                            onClick={handleConfirmar}
                            disabled={!selectedVisitaId || submitting}
                            className="flex-[2] h-14 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl shadow-emerald-600/20 transition-all disabled:opacity-50 active:scale-95"
                        >
                            {submitting ? 'Iniciando...' : 'Iniciar Ducha'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default NuevaDuchaModal;
