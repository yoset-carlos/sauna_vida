import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { X, Lock, DollarSign, Loader2, AlertCircle, TrendingUp, TrendingDown, FileText } from 'lucide-react';
import ReporteTurno from './ReporteTurno';

interface CierreCajaModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const CierreCajaModal = ({ onClose, onSuccess }: CierreCajaModalProps) => {
    const [balance, setBalance] = useState(0);
    const [loadingBalance, setLoadingBalance] = useState(true);
    const [form, setForm] = useState({
        saldo_fisico: '',
        observaciones: ''
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [comparacion, setComparacion] = useState({ diferencia: 0, estado: 'neutro' });
    const [showReport, setShowReport] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);

    // Obtener balance FRESCO al abrir el modal (el contexto puede estar desactualizado)
    useEffect(() => {
        const fetchBalance = async () => {
            try {
                const res = await api.get('/caja/balance');
                setBalance(res.data.balance || 0);
            } catch {
                // si falla, queda en 0
            } finally {
                setLoadingBalance(false);
            }
        };
        fetchBalance();
    }, []);

    // Calcular diferencia cuando cambia el monto fÃ­sico o el balance cargado
    useEffect(() => {
        const fisico = parseFloat(form.saldo_fisico) || 0;
        const diff = fisico - balance;
        setComparacion({
            diferencia: diff,
            estado: diff === 0 ? 'cuadrado' : diff > 0 ? 'sobrante' : 'faltante'
        });
    }, [form.saldo_fisico, balance]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (!isConfirming) {
            setIsConfirming(true);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            await api.post('/caja/cerrar', {
                saldo_fisico: parseFloat(form.saldo_fisico),
                observaciones: form.observaciones
            });
            setShowReport(true);
        } catch (err: any) {
            setIsConfirming(false);
            setError(err.response?.data?.message || 'Error al cerrar la caja');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#064e3b]/80 animate-fade-in">
            <div className="bg-white max-w-md w-full p-8 rounded-[2.5rem] border border-sky-100 shadow-2xl animate-slide-up relative overflow-hidden">
                <div className="absolute -top-20 -right-20 w-64 h-64 bg-sky-500/5 rounded-full blur-3xl transition-all" />

                <div className="flex justify-between items-center mb-8 relative z-10">
                    <div className="flex items-center gap-4">
                        <div className="w-14 h-14 bg-sky-500/10 rounded-[1.5rem] flex items-center justify-center text-sky-500 border border-sky-500/20 shadow-xl shadow-sky-500/10">
                            <Lock size={28} />
                        </div>
                        <div>
                            <h2 className="text-3xl font-black text-sky-950 leading-tight">Cierre de Caja</h2>
                            <p className="text-sky-400 font-black uppercase tracking-widest text-[10px]">AuditorÃ­a Operativa</p>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 relative z-10">
                    <div className="bg-sky-50 p-8 rounded-[2rem] border border-sky-100 flex flex-col items-center text-center">
                        <span className="text-[10px] font-black uppercase tracking-widest text-sky-300 mb-2">Saldo TeÃ³rico (En Sistema)</span>
                        {loadingBalance ? (
                            <Loader2 className="animate-spin text-sky-400 mt-1" size={36} />
                        ) : (
                            <span className="text-4xl font-black text-sky-950 tracking-tight">S/ {balance.toFixed(2)}</span>
                        )}
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        {!isConfirming ? (
                            <>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-sky-400 ml-4">Monto Declarado (Efectivo FÃ­sico)</label>
                                    <div className="relative group">
                                        <DollarSign className="absolute left-6 top-1/2 -translate-y-1/2 text-sky-200 group-focus-within:text-sky-500 transition-colors" size={24} />
                                        <input
                                            required
                                            type="number"
                                            step="0.01"
                                            className="w-full bg-sky-50 border border-sky-100 rounded-[2rem] py-6 pl-16 pr-8 text-3xl font-black text-sky-950 focus:outline-none focus:ring-4 focus:ring-sky-500/20 transition-all placeholder:text-sky-100"
                                            placeholder="0.00"
                                            value={form.saldo_fisico}
                                            onChange={e => setForm({ ...form, saldo_fisico: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {form.saldo_fisico && (
                                    <div className={`p-6 rounded-[2rem] flex items-center justify-between border animate-fade-in ${comparacion.estado === 'cuadrado' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' :
                                        comparacion.estado === 'sobrante' ? 'bg-sky-300/10 border-sky-300/20 text-sky-300' :
                                            'bg-rose-500/10 border-rose-500/20 text-rose-500'
                                        }`}>
                                        <div className="flex items-center gap-4">
                                            {comparacion.estado === 'sobrante' ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                                            <div>
                                                <p className="text-[10px] font-black uppercase tracking-widest opacity-60">
                                                    {comparacion.estado === 'cuadrado' ? 'Caja Cuadrada' :
                                                        comparacion.estado === 'sobrante' ? 'Saldo Sobrante' : 'Saldo Faltante'}
                                                </p>
                                                <p className="text-xl font-black">
                                                    {comparacion.diferencia === 0 ? 'Perfecto' : `S/ ${Math.abs(comparacion.diferencia).toFixed(2)}`}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-sky-300 ml-4">Observaciones del Cierre</label>
                                    <textarea
                                        className="w-full bg-sky-50 border border-sky-100 rounded-[1.5rem] p-5 text-sm text-sky-950 font-black focus:outline-none focus:border-sky-500 transition-all resize-none min-h-[80px] placeholder:text-sky-100"
                                        placeholder="Notas opcionales..."
                                        value={form.observaciones}
                                        onChange={e => setForm({ ...form, observaciones: e.target.value })}
                                    />
                                </div>
                            </>
                        ) : (
                            <div className="bg-rose-50 p-8 rounded-[2rem] border border-rose-100 animate-pulse text-center">
                                <AlertCircle className="mx-auto text-rose-500 mb-3" size={40} />
                                <h4 className="text-rose-950 font-black text-xl leading-snug">Â¿Confirmas el cierre definitivo?</h4>
                                <p className="text-rose-500/60 text-xs font-bold uppercase tracking-widest mt-2">No se podrÃ¡n registrar mÃ¡s ventas hoy</p>
                                <div className="mt-6 flex flex-col gap-2">
                                    <div className="flex justify-between text-xs font-black uppercase tracking-widest text-rose-900/40">
                                        <span>Sistema:</span>
                                        <span>S/ {balance.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-xs font-black uppercase tracking-widest text-rose-950">
                                        <span>FÃ­sico:</span>
                                        <span>S/ {parseFloat(form.saldo_fisico).toFixed(2)}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="flex items-center gap-2 text-rose-500 text-[10px] font-black uppercase tracking-widest justify-center bg-rose-50 p-4 rounded-2xl border border-rose-100">
                                <AlertCircle size={14} /> {error}
                            </div>
                        )}

                        <div className="flex flex-col gap-3">
                            <button
                                type="submit"
                                disabled={loading}
                                className={`w-full h-20 rounded-[2rem] font-black uppercase tracking-[0.2em] shadow-2xl transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50 text-sm ${
                                    isConfirming 
                                    ? 'bg-rose-600 text-white hover:bg-rose-500 shadow-rose-500/20' 
                                    : 'bg-sky-600 text-white hover:bg-sky-500 shadow-sky-500/20'
                                }`}
                            >
                                {loading ? <Loader2 className="animate-spin" /> : isConfirming ? 'SÃ­, Cerrar Caja Definitivo' : 'Finalizar Turno y Cerrar'}
                            </button>

                            {isConfirming && (
                                <button 
                                    type="button"
                                    onClick={() => setIsConfirming(false)}
                                    className="w-full h-14 bg-white border border-sky-100 text-sky-400 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-sky-50 transition-all"
                                >
                                    Volver / Corregir
                                </button>
                            )}
                        </div>
                    </form>
                </div>

                {!isConfirming && (
                    <button onClick={onClose} className="w-full py-4 text-sky-300 hover:text-sky-500 transition-all font-black text-[10px] uppercase tracking-widest">
                        Cancelar Cierre
                    </button>
                )}
            </div>

            {showReport && (
                <ReporteTurno
                    onClose={() => {
                        setShowReport(false);
                        onSuccess();
                    }}
                />
            )}
        </div>
    );
};

export default CierreCajaModal;



