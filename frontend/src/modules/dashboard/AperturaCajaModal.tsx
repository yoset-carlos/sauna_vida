import React, { useState } from 'react';
import { useCaja } from '../../context/CajaContext';
import { Landmark, ArrowRight, Loader2, AlertCircle } from 'lucide-react';

const AperturaCajaModal = () => {
    const [monto, setMonto] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>('');
    const { abrirCaja, refrescarEstado } = useCaja();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await abrirCaja(parseFloat(monto || '0'));
        } catch (err: any) {
            const errorMsg = err.response?.data?.message || 'Error al conectar con la base de datos para abrir la caja.';
            setError(errorMsg);
            
            // Si el error es que ya hay una caja abierta, forzamos la recarga del estado
            if (errorMsg.toLowerCase().includes('abierta') || errorMsg.toLowerCase().includes('activa')) {
                setTimeout(() => {
                    refrescarEstado();
                }, 2000);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#064e3b]/80 animate-fade-in">
            <div className="bg-white max-w-md w-full p-8 rounded-[2.5rem] border border-sky-100 shadow-2xl animate-slide-up">
                <div className="flex flex-col items-center text-center mb-8">
                    <div className="w-20 h-20 bg-sky-500/20 rounded-3xl flex items-center justify-center text-sky-500 mb-6 border border-sky-500/20 shadow-lg shadow-sky-500/10">
                        <Landmark size={40} />
                    </div>
                    <h2 className="text-3xl font-black text-sky-950 mb-2">Apertura de Caja</h2>
                    <p className="text-sky-400 text-sm leading-relaxed">
                        Para comenzar las operaciones de hoy, por favor ingresa el monto inicial disponible en efectivo.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="relative group">
                        <span className="absolute left-6 top-1/2 -translate-y-1/2 text-2xl font-bold text-sky-500">S/</span>
                        <input
                            type="number"
                            step="0.01"
                            value={monto}
                            onChange={(e) => setMonto(e.target.value)}
                            placeholder="0.00"
                            className="w-full bg-sky-50 border border-sky-100 rounded-3xl py-6 pl-16 pr-6 text-3xl font-black text-sky-950 placeholder-sky-100 focus:outline-none focus:ring-4 focus:ring-sky-500/20 transition-all"
                            required
                            autoFocus
                        />
                    </div>

                    {error && (
                        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 animate-in slide-in-from-top-2">
                            <AlertCircle className="text-rose-500 shrink-0" size={20} />
                            <p className="text-rose-600 text-xs font-bold leading-snug">{error}</p>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-sky-500 hover:bg-sky-600 disabled:opacity-50 disabled:hover:bg-sky-500 text-white font-bold py-5 rounded-3xl shadow-xl shadow-sky-500/20 transition-all flex items-center justify-center gap-3 active:scale-[0.98] group"
                    >
                        {loading ? (
                            <Loader2 className="animate-spin" />
                        ) : (
                            <>
                                <span>Iniciar Operaciones</span>
                                <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                            </>
                        )}
                    </button>
                </form>

                <p className="text-center mt-8 text-xs text-sky-200 uppercase tracking-widest font-black">
                    Sauna Vida y Salud â€¢ Sistema de GestiÃ³n
                </p>
            </div>
        </div>
    );
};

export default AperturaCajaModal;



