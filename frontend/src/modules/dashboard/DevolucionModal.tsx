import React, { useState } from 'react';
import api from '../../api/axios';
import { X, RefreshCcw, AlertTriangle, Loader2, Check } from 'lucide-react';

interface Alquiler {
    id: number;
    producto: { nombre: string };
    cantidad: number;
}

interface DevolucionModalProps {
    alquiler: Alquiler;
    onClose: () => void;
    onSuccess: () => void;
}

const DevolucionModal = ({ alquiler, onClose, onSuccess }: DevolucionModalProps) => {
    const [loading, setLoading] = useState(false);
    const [mode, setMode] = useState<'return' | 'loss'>('return');
    const [multa, setMulta] = useState('0.00');
    const [motivo, setMotivo] = useState('');

    const handleAction = async () => {
        setLoading(true);
        try {
            if (mode === 'return') {
                await api.post(`/alquileres/${alquiler.id}/retornar`);
            } else {
                await api.post(`/alquileres/${alquiler.id}/perdida`, {
                    precio_multa: parseFloat(multa),
                    motivo: motivo
                });
            }
            onSuccess();
        } catch (error) {
            console.error('Error al procesar devoluciÃ³n:', error);
            alert('Error al procesar la acciÃ³n.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#064e3b]/80 animate-fade-in">
            <div className="bg-white max-w-md w-full rounded-[2.5rem] border border-sky-100 shadow-2xl overflow-hidden animate-slide-up">
                <div className="p-6 border-b border-sky-100 flex justify-between items-center bg-sky-50">
                    <h3 className="text-xl font-black text-sky-950 flex items-center gap-3">
                        <RefreshCcw className="text-sky-500" /> Gestionar DevoluciÃ³n
                    </h3>
                    <button onClick={onClose} className="p-2 hover:bg-sky-100 rounded-xl text-sky-300 hover:text-sky-600 transition-all">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 space-y-6">
                    <div className="bg-sky-50 p-4 rounded-2xl border border-sky-100">
                        <p className="text-[10px] font-black text-sky-300 uppercase tracking-widest">ArtÃ­culo:</p>
                        <p className="text-lg font-black text-sky-950 uppercase">{alquiler.cantidad} {alquiler.producto.nombre}</p>
                    </div>

                    <div className="flex gap-3">
                        <button
                            onClick={() => setMode('return')}
                            className={`flex-1 p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 ${mode === 'return' ? 'bg-sky-500/10 border-sky-500 text-sky-500' : 'bg-sky-50 border-sky-100 text-sky-300'}`}
                        >
                            <Check size={20} />
                            <span className="text-xs font-black uppercase">Devuelto</span>
                        </button>
                        <button
                            onClick={() => setMode('loss')}
                            className={`flex-1 p-4 rounded-2xl border transition-all flex flex-col items-center gap-2 ${mode === 'loss' ? 'bg-red-500/10 border-red-500 text-red-500' : 'bg-sky-50 border-sky-100 text-sky-300'}`}
                        >
                            <AlertTriangle size={20} />
                            <span className="text-xs font-black uppercase">Perdido</span>
                        </button>
                    </div>

                    {mode === 'loss' && (
                        <div className="space-y-4 animate-fade-in">
                            <div className="space-y-2">
                                <label className="text-xs font-black text-sky-300 uppercase ml-2">Monto de Multa (S/)</label>
                                <input
                                    type="number"
                                    className="w-full bg-sky-50 border border-sky-100 rounded-2xl p-4 text-sky-950 font-black focus:ring-4 focus:ring-red-500/10 outline-none"
                                    value={multa}
                                    onChange={(e) => setMulta(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-black text-sky-300 uppercase ml-2">Motivo / DescripciÃ³n</label>
                                <textarea
                                    className="w-full bg-sky-50 border border-sky-100 rounded-2xl p-4 text-sky-950 font-black text-sm focus:ring-4 focus:ring-red-500/10 outline-none min-h-[80px]"
                                    placeholder="Ej: Se perdiÃ³ en el Ã¡rea de lockers..."
                                    value={motivo}
                                    onChange={(e) => setMotivo(e.target.value)}
                                />
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-6 bg-sky-50 border-t border-sky-100">
                    <button
                        onClick={handleAction}
                        disabled={loading || (mode === 'loss' && (!motivo || parseFloat(multa) <= 0))}
                        className={`w-full py-4 rounded-2xl font-black uppercase text-sm flex items-center justify-center gap-3 transition-all ${mode === 'return' ? 'bg-sky-500 hover:bg-sky-600 shadow-lg shadow-sky-500/20' : 'bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/20'} text-white`}
                    >
                        {loading ? <Loader2 className="animate-spin" /> : 'Confirmar AcciÃ³n'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DevolucionModal;



