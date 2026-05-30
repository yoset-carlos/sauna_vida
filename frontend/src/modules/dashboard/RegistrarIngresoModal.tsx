import React, { useState } from 'react';
import api from '../../api/axios';
import { X, Save, TrendingUp, Loader2, AlertCircle } from 'lucide-react';

interface RegistrarIngresoModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const RegistrarIngresoModal = ({ onClose, onSuccess }: RegistrarIngresoModalProps) => {
    const [form, setForm] = useState({
        monto: '',
        descripcion: '',
        medio_pago: 'efectivo'
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            await api.post('/movimientos', {
                monto: parseFloat(form.monto),
                descripcion: form.descripcion,
                tipo: 'ingreso',
                medio_pago: form.medio_pago
            });
            onSuccess();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al registrar el ingreso');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/30  animate-in fade-in" onClick={onClose} />
            <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-[3.5rem] p-12 overflow-hidden shadow-2xl animate-in zoom-in-95">
                {/* Background Accent */}
                <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/10 blur-[80px] -mr-12 -mt-12 pointer-events-none"></div>
                
                <div className="mb-10 flex items-center justify-between relative z-10">
                    <div className="flex items-center gap-6">
                        <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 border border-emerald-100 shadow-xl shadow-emerald-500/10">
                            <TrendingUp size={32} />
                        </div>
                        <div>
                            <h2 className="text-3xl font-black text-slate-900 tracking-tighter italic">Nuevo <span className="text-emerald-600">Ingreso.</span></h2>
                            <p className="text-slate-400 font-black uppercase tracking-[0.2em] text-[9px] mt-2">ENTRADA MANUAL DE CAJA</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-all border border-slate-200">
                        <X size={24} />
                    </button>
                </div>

                {error && (
                    <div className="mb-8 p-6 bg-rose-50 border border-rose-200 text-rose-600 rounded-[2rem] flex items-center gap-4 animate-in slide-in-from-top-2">
                        <AlertCircle size={20} className="shrink-0" />
                        <p className="text-[10px] font-black uppercase tracking-widest leading-snug">{error}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-8 relative z-10">
                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 ml-2">Monto del Ingreso (S/)</label>
                        <div className="relative group">
                            <span className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-emerald-600 font-black transition-colors text-xl italic pointer-events-none">S/</span>
                            <input
                                required type="number" step="0.5" autoFocus
                                className="w-full bg-slate-50 border border-slate-200 rounded-2xl h-20 pl-16 pr-6 text-4xl font-black text-slate-800 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all placeholder:text-slate-300 shadow-inner"
                                placeholder="0.00"
                                value={form.monto}
                                onChange={e => setForm({ ...form, monto: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 ml-2">Concepto / Motivo</label>
                        <textarea
                            required
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-6 text-slate-800 font-bold placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all min-h-[120px] resize-none uppercase text-sm shadow-inner custom-scrollbar"
                            placeholder="Ej: Aporte de Base, Cambio, etc."
                            value={form.descripcion}
                            onChange={e => setForm({ ...form, descripcion: e.target.value })}
                        />
                    </div>

                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 ml-2">Modo de Ingreso</label>
                        <div className="grid grid-cols-2 gap-4">
                            {[
                                { id: 'efectivo', label: 'Efectivo' },
                                { id: 'yape', label: 'Yape / Plin' }
                            ].map((m) => (
                                <button
                                    key={m.id} type="button"
                                    onClick={() => setForm({ ...form, medio_pago: m.id })}
                                    className={`h-14 rounded-2xl border font-black text-[10px] uppercase tracking-widest transition-all ${
                                        form.medio_pago === m.id
                                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-xl shadow-emerald-600/20'
                                            : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50 shadow-sm'
                                    }`}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        type="submit" disabled={loading}
                        className="w-full h-20 bg-emerald-600 text-white font-black text-[11px] uppercase tracking-[0.4em] rounded-[2rem] hover:bg-emerald-500 transition-all active:scale-95 shadow-2xl shadow-emerald-600/20 flex items-center justify-center gap-4 mt-4 disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="animate-spin" /> : <><Save size={20} /> Registrar Ingreso</>}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default RegistrarIngresoModal;

