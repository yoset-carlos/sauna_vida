import React, { useState } from 'react';
import { Key, Search, X, User, History, Phone, CreditCard, Loader2 } from 'lucide-react';
import api from '../../api/axios';

interface BuscadorLlaveModalProps {
    onClose: () => void;
}

const BuscadorLlaveModal = ({ onClose }: BuscadorLlaveModalProps) => {
    const [numeroLlave, setNumeroLlave] = useState('');
    const [loading, setLoading] = useState(false);
    const [resultado, setResultado] = useState<any>(null);
    const [error, setError] = useState('');

    const handleBuscar = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!numeroLlave) return;
        setLoading(true);
        setError('');
        setResultado(null);
        try {
            const res = await api.get(`/llaves/buscar-historial/${numeroLlave}`);
            setResultado(res.data);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al buscar el historial de la llave.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-emerald-950/40 animate-fade-in overflow-y-auto">
            <div className="bg-white max-w-xl w-full rounded-[2.5rem] shadow-2xl relative my-auto border border-emerald-100 overflow-hidden">
                {/* Header */}
                <div className="p-8 border-b border-emerald-100 flex justify-between items-center bg-emerald-50">
                    <div className="flex gap-4 items-center">
                        <div className="w-12 h-12 bg-emerald-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-600/20">
                            <Key size={20} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-emerald-950 tracking-tight">Rastreo de Llaves</h2>
                            <p className="text-emerald-600 font-bold uppercase tracking-[0.2em] text-[9px] mt-1">
                                Historial de Dueños
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-10 h-10 flex items-center justify-center bg-white hover:bg-rose-50 rounded-xl text-emerald-800 hover:text-rose-600 transition-all border border-emerald-100"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-8 space-y-6">
                    {/* Search Form */}
                    <form onSubmit={handleBuscar} className="flex gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-500" size={18} />
                            <input
                                type="number"
                                min="1"
                                placeholder="Número de llave a rastrear..."
                                value={numeroLlave}
                                onChange={(e) => setNumeroLlave(e.target.value)}
                                className="w-full h-14 bg-emerald-50/50 border border-emerald-100 rounded-2xl pl-12 pr-6 text-emerald-900 text-sm font-bold focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={loading || !numeroLlave}
                            className="px-6 h-14 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2"
                        >
                            {loading ? <Loader2 className="animate-spin" size={16} /> : 'Buscar'}
                        </button>
                    </form>

                    {error && (
                        <div className="p-4 bg-rose-50 border border-rose-100 text-rose-700 rounded-2xl text-xs font-bold text-center">
                            {error}
                        </div>
                    )}

                    {/* Result */}
                    {resultado && (
                        <div className="space-y-6">
                            {/* Key Info */}
                            <div className="flex justify-between items-center bg-gray-50 border border-gray-100 p-4 rounded-2xl">
                                <span className="text-xs font-black uppercase text-gray-500 tracking-wider">Estado actual de Llave #{resultado.llave.numero}:</span>
                                <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                    resultado.llave.estado === 'perdido' ? 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse' :
                                    resultado.llave.estado === 'en uso' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' :
                                    resultado.llave.estado === 'mantenimiento' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                    'bg-emerald-50 text-emerald-700 border-emerald-100'
                                }`}>
                                    {resultado.llave.estado}
                                </span>
                            </div>

                            {/* Current / Last Owner */}
                            <div className="border border-emerald-100 rounded-3xl p-6 bg-emerald-50/20 space-y-4">
                                <h3 className="text-xs font-black text-emerald-800 uppercase tracking-widest flex items-center gap-2">
                                    <User size={14} /> Último Dueño / Responsable
                                </h3>

                                {resultado.ultimo_dueno ? (
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1">
                                            <p className="text-[8px] font-black uppercase text-gray-400 tracking-wider">Nombre del Socio</p>
                                            <p className="text-sm font-black text-gray-900">{resultado.ultimo_dueno.nombre}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[8px] font-black uppercase text-gray-400 tracking-wider">DNI</p>
                                            <p className="text-sm font-bold text-gray-700">{resultado.ultimo_dueno.dni}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[8px] font-black uppercase text-gray-400 tracking-wider">Teléfono</p>
                                            <p className="text-sm font-bold text-gray-700">{resultado.ultimo_dueno.telefono}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[8px] font-black uppercase text-gray-400 tracking-wider">Fecha de Ingreso</p>
                                            <p className="text-sm font-bold text-gray-700">{resultado.ultimo_dueno.fecha}</p>
                                        </div>
                                        <div className="col-span-2 pt-2 border-t border-gray-100 flex justify-between items-center">
                                            <span className="text-[9px] font-black uppercase text-gray-400">Estado de visita al momento del registro:</span>
                                            <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                                                resultado.ultimo_dueno.estado_visita === 'activo' 
                                                    ? 'bg-emerald-100 text-emerald-800' 
                                                    : 'bg-gray-100 text-gray-500'
                                            }`}>
                                                {resultado.ultimo_dueno.estado_visita === 'activo' ? 'En Sala' : 'Salida Registrada'}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-gray-400 italic">No se registran visitas previas asociadas a esta llave.</p>
                                )}
                            </div>

                            {/* Previous Owners */}
                            <div className="space-y-3">
                                <h3 className="text-xs font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                                    <History size={14} /> Dueños Anteriores
                                </h3>

                                <div className="max-h-[150px] overflow-y-auto custom-scrollbar space-y-2 pr-2">
                                    {resultado.historial_anterior && resultado.historial_anterior.length > 0 ? (
                                        resultado.historial_anterior.map((hist: any, index: number) => (
                                            <div key={index} className="flex justify-between items-center p-3 bg-gray-50 border border-gray-100 rounded-xl text-xs">
                                                <div className="space-y-0.5">
                                                    <p className="font-bold text-gray-900">{hist.nombre}</p>
                                                    <p className="text-[9px] text-gray-500 font-bold">DNI: {hist.dni}</p>
                                                </div>
                                                <span className="text-[9px] text-gray-400 font-black">{hist.fecha}</span>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-xs text-gray-400 italic text-center py-4 bg-gray-50 rounded-xl">Sin historial anterior registrado.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default BuscadorLlaveModal;
