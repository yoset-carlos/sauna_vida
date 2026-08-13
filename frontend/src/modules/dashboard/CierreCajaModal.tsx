import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { X, Lock, DollarSign, Loader2, AlertCircle, TrendingUp, TrendingDown, FileText } from 'lucide-react';
import ReporteTurno from './ReporteTurno';
import { getPendingPayments } from '../../utils/syncQueue';

interface CierreCajaModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const CierreCajaModal = ({ onClose, onSuccess }: CierreCajaModalProps) => {
    const [balance, setBalance] = useState(0);
    const [summary, setSummary] = useState<any>(null);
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
    const [pendingCount, setPendingCount] = useState(0);
    const [forceCloseLocal, setForceCloseLocal] = useState(false);

    // Obtener balance y resumen FRESCO al abrir el modal (el contexto puede estar desactualizado)
    useEffect(() => {
        setPendingCount(getPendingPayments().length);
        const fetchSummary = async () => {
            try {
                const res = await api.get('/caja/resumen');
                setSummary(res.data);
                setBalance(res.data.saldo_esperado || 0);
            } catch {
                // si falla, queda en 0
            } finally {
                setLoadingBalance(false);
            }
        };
        fetchSummary();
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
        
        if (pendingCount > 0 && !forceCloseLocal) {
            alert('Por favor, sincroniza los cobros pendientes o activa la casilla para forzar el cierre.');
            return;
        }
        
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

                <div className="grid grid-cols-1 gap-4 relative z-10">
                    {loadingBalance ? (
                        <div className="bg-sky-50 p-8 rounded-[2rem] border border-sky-100 flex flex-col items-center text-center">
                            <Loader2 className="animate-spin text-sky-400 mt-1" size={36} />
                            <span className="text-[10px] font-black uppercase tracking-widest text-sky-300 mt-2">Cargando balance...</span>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Desglose de Caja */}
                            <div className="bg-sky-50/50 p-5 rounded-[2rem] border border-sky-100/60 space-y-3">
                                <div className="flex justify-between items-center text-xs font-bold text-slate-500">
                                    <span>Saldo Inicial (Apertura):</span>
                                    <span className="font-mono text-slate-700">S/ {(summary?.monto_inicial || 0).toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold text-slate-500">
                                    <span>(+) Ventas Efectivo:</span>
                                    <span className="font-mono text-emerald-600">+ S/ {(summary?.desglose?.efectivo || 0).toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold text-slate-500">
                                    <span>(-) Gastos/Egresos:</span>
                                    <span className="font-mono text-rose-500">- S/ {(summary?.egresos || 0).toFixed(2)}</span>
                                </div>
                                <div className="border-t border-sky-100/80 pt-3 flex justify-between items-center">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-sky-400">Efectivo Físico Esperado:</span>
                                    <span className="text-2xl font-black text-sky-950 font-mono">S/ {balance.toFixed(2)}</span>
                                </div>
                            </div>

                            {/* Caja Digital (Para info del cajero, no suma al efectivo físico) */}
                            {summary?.desglose?.digital > 0 && (
                                <div className="bg-violet-50/50 p-4 rounded-2xl border border-violet-100/60 flex justify-between items-center">
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-widest text-violet-400 leading-none mb-1">Cobros Digitales (Banco)</p>
                                        <p className="text-[9px] font-bold text-violet-400/80 uppercase">Yape / Plin / Tarjetas</p>
                                    </div>
                                    <span className="text-lg font-black text-violet-700 font-mono">S/ {(summary?.desglose?.digital || 0).toFixed(2)}</span>
                                </div>
                            )}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-6">
                        {pendingCount > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-[2rem] p-6 text-left">
                                <div className="flex gap-3">
                                    <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={20} />
                                    <div>
                                        <h4 className="font-black text-sm text-amber-950">Pagos sin sincronizar</h4>
                                        <p className="text-xs font-semibold text-amber-800/80 mt-1 leading-relaxed">
                                            Tienes {pendingCount} cobro(s) guardado(s) localmente. Debes sincronizarlos antes de cerrar caja.
                                        </p>
                                    </div>
                                </div>
                                <div className="mt-4 flex items-start gap-2.5 bg-white border border-amber-100 rounded-xl p-3">
                                    <input
                                        type="checkbox"
                                        id="forceClose"
                                        checked={forceCloseLocal}
                                        onChange={(e) => setForceCloseLocal(e.target.checked)}
                                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 border-amber-300"
                                    />
                                    <label htmlFor="forceClose" className="text-[10px] font-black text-amber-950 cursor-pointer select-none leading-tight uppercase tracking-wider">
                                        Forzar el cierre local de caja
                                    </label>
                                </div>
                            </div>
                        )}
                        {!isConfirming ? (
                            <>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black uppercase tracking-widest text-sky-400 ml-4">Monto Contado (Efectivo Físico)</label>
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
                                <h4 className="text-rose-950 font-black text-xl leading-snug">¿Confirmas el cierre definitivo?</h4>
                                <p className="text-rose-500/60 text-xs font-bold uppercase tracking-widest mt-2">No se podrán registrar más ventas hoy</p>
                                <div className="mt-6 flex flex-col gap-2">
                                    <div className="flex justify-between text-xs font-black uppercase tracking-widest text-rose-900/40">
                                        <span>Sistema:</span>
                                        <span>S/ {balance.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-xs font-black uppercase tracking-widest text-rose-950">
                                        <span>Físico:</span>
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
                                disabled={loading || (pendingCount > 0 && !forceCloseLocal)}
                                className={`w-full h-20 rounded-[2rem] font-black uppercase tracking-[0.2em] shadow-2xl transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50 text-sm ${
                                    isConfirming 
                                    ? 'bg-rose-600 text-white hover:bg-rose-500 shadow-rose-500/20' 
                                    : 'bg-sky-600 text-white hover:bg-sky-500 shadow-sky-500/20'
                                }`}
                            >
                                {loading ? <Loader2 className="animate-spin" /> : isConfirming ? 'Sí, Cerrar Caja Definitivamente' : 'Finalizar Turno y Cerrar'}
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



