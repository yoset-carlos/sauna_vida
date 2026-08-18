import React, { useState, useEffect, lazy, Suspense } from 'react';
import api from '../../api/axios';
import { Archive, Search, Loader2, Calendar, User, DollarSign, Wallet, TrendingUp, TrendingDown, AlignLeft, Printer, AlertTriangle } from 'lucide-react';
// El acta trae jspdf; se carga solo al abrirla, no al entrar a Caja.
const ActaCierreModal = lazy(() => import('./ActaCierreModal'));

interface CajaHistorial {
    id: number;
    monto_inicial: string;
    ventas: string;
    gastos: string;
    saldo_final: string;
    estado: string;
    apertura: string;
    cierre: string;
    fecha: string;
    usuario: string;
    ingreso_efectivo: string;
    ingreso_yape: string;
    num_tickets: number;
}

const HistorialCajasModulo = () => {
    const [cajas, setCajas] = useState<CajaHistorial[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCajaId, setSelectedCajaId] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    const fetchHistorial = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.get('/caja/historial');
            setCajas(res.data);
        } catch (err: any) {
            // Sin esto el fallo se veia como "No se encontraron registros", indistinguible de
            // que no hubiera cajas. En un listado de dinero eso es peor que un error visible.
            console.error('Error al cargar historial de cajas:', err);
            setError(err.response?.data?.message || 'Error al conectar con el servidor.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchHistorial();
    }, []);

    const filteredCajas = cajas.filter(c => {
        const term = searchTerm.toLowerCase();
        return (c.apertura || c.fecha || '').toLowerCase().includes(term) ||
            (c.cierre || '').toLowerCase().includes(term) ||
            (c.usuario || '').toLowerCase().includes(term);
    });

    return (
        <div className="space-y-6 animate-fade-in relative pb-12 w-full h-full text-emerald-950">
            {/* Header */}
            <div className="flex bg-white p-6 rounded-[2rem] shadow-sm items-center justify-between border border-emerald-100">
                <h3 className="text-2xl font-black text-emerald-900 tracking-tight">Historial de Sesiones de Caja</h3>
                <div className="relative group w-72">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300 group-focus-within:text-emerald-500 transition-colors" size={18} />
                    <input
                        type="text"
                        placeholder="Buscar por fecha..."
                        className="w-full bg-emerald-50 border border-emerald-100 rounded-2xl py-3 pl-12 pr-6 text-sm text-emerald-800 placeholder-emerald-300 focus:outline-none focus:border-emerald-500 focus:bg-white transition-all font-bold tracking-tight h-12"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center py-24 bg-white rounded-[2rem] shadow-sm border border-emerald-100">
                    <Loader2 className="w-12 h-12 animate-spin mb-4 text-emerald-500" />
                    <p className="font-black text-[10px] uppercase tracking-[0.3em] text-emerald-400 animate-pulse">Cargando Historial...</p>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center py-24 bg-white rounded-[2rem] shadow-sm border-2 border-rose-200">
                    <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-500 mb-4">
                        <AlertTriangle size={26} />
                    </div>
                    <p className="font-black text-sm text-rose-600 mb-1">No se pudo cargar el historial</p>
                    <p className="text-[11px] text-rose-400 font-bold mb-5 text-center max-w-sm">{error}</p>
                    <button
                        onClick={fetchHistorial}
                        className="px-6 py-3 rounded-2xl bg-emerald-600 text-white font-black text-[10px] uppercase tracking-widest hover:bg-emerald-700 transition-all active:scale-95 shadow-sm"
                    >
                        Reintentar
                    </button>
                </div>
            ) : (
                <div className="bg-white rounded-[2rem] border border-emerald-100 overflow-hidden shadow-xl shadow-emerald-900/5">
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-emerald-100 text-emerald-400 text-[10px] font-black uppercase tracking-widest whitespace-nowrap bg-emerald-50/30">
                                    <th className="px-6 py-5">ID</th>
                                    <th className="px-6 py-5">Fecha</th>
                                    <th className="px-6 py-5">Apertura</th>
                                    <th className="px-6 py-5">Cierre</th>
                                    <th className="px-6 py-5">Estado</th>
                                    <th className="px-6 py-5 text-center">Tickets</th>
                                    <th className="px-6 py-5 text-center">Efectivo</th>
                                    <th className="px-6 py-5 text-center">Yape</th>
                                    <th className="px-6 py-5 text-center">Ventas</th>
                                    <th className="px-6 py-5 text-center">Gastos</th>
                                    <th className="px-6 py-5 text-right">Saldo Final</th>
                                    <th className="px-6 py-5 text-center">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 whitespace-nowrap">
                                {filteredCajas.map((caja) => (
                                    <tr key={caja.id} className="hover:bg-emerald-50/30 transition-colors group">
                                        {/* ID */}
                                        <td className="px-6 py-4">
                                            <span className="text-sm font-black text-emerald-600">#{String(caja.id).padStart(5, '0')}</span>
                                        </td>

                                        {/* FECHA */}
                                        <td className="px-6 py-4 text-sm font-black text-emerald-900">
                                            {caja.apertura ? new Date(caja.apertura).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '--'}
                                        </td>

                                        {/* APERTURA */}
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="text-sm font-black text-emerald-900 leading-none">
                                                    {caja.apertura ? new Date(caja.apertura).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}
                                                </span>
                                                <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest mt-1">
                                                    {caja.usuario ? caja.usuario.split(' ')[0] : 'ADMIN'}
                                                </span>
                                            </div>
                                        </td>

                                        {/* CIERRE */}
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="text-sm font-black text-emerald-900 leading-none">
                                                    {caja.cierre ? new Date(caja.cierre).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}
                                                </span>
                                                <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest mt-1">
                                                    {caja.cierre ? (caja.usuario ? caja.usuario.split(' ')[0] : 'ADMIN') : '--'}
                                                </span>
                                            </div>
                                        </td>

                                        {/* ESTADO */}
                                        <td className="px-6 py-4">
                                            {caja.estado === 'abierta' ? (
                                                <span className="px-3 py-1.5 bg-emerald-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-sm">
                                                    Abierta
                                                </span>
                                            ) : (
                                                <span className="px-3 py-1.5 bg-emerald-100 text-emerald-600 rounded-xl text-[10px] font-black uppercase tracking-widest border border-emerald-200">
                                                    Cerrada
                                                </span>
                                            )}
                                        </td>

                                        {/* TICKETS */}
                                        <td className="px-6 py-4 text-center">
                                            <span className="inline-flex items-center justify-center min-w-[32px] h-7 px-2 bg-violet-50 text-violet-600 rounded-lg text-sm font-black border border-violet-100">
                                                {caja.num_tickets || 0}
                                            </span>
                                        </td>

                                        {/* EFECTIVO */}
                                        <td className="px-6 py-4 text-center">
                                            <span className="text-sm font-black text-emerald-600">
                                                S/ {caja.ingreso_efectivo ? parseFloat(caja.ingreso_efectivo as any).toFixed(2) : '0.00'}
                                            </span>
                                        </td>

                                        {/* YAPE */}
                                        <td className="px-6 py-4 text-center">
                                            <span className="text-sm font-black text-violet-600">
                                                S/ {caja.ingreso_yape ? parseFloat(caja.ingreso_yape as any).toFixed(2) : '0.00'}
                                            </span>
                                        </td>

                                        {/* VENTAS */}
                                        <td className="px-6 py-4 text-center">
                                            <span className="text-sm font-black text-emerald-600">
                                                {caja.ventas ? `+S/ ${parseFloat(caja.ventas as any).toFixed(2)}` : '0'}
                                            </span>
                                        </td>

                                        {/* GASTOS */}
                                        <td className="px-6 py-4 text-center">
                                            <span className="text-sm font-black text-rose-500">
                                                {caja.gastos ? `-S/ ${parseFloat(caja.gastos as any).toFixed(2)}` : '0'}
                                            </span>
                                        </td>

                                        {/* SALDO FINAL */}
                                        <td className="px-6 py-4 text-right">
                                            <span className="text-sm font-black text-emerald-950">
                                                {caja.estado === 'abierta' ? 'S/ --' : `S/ ${parseFloat(caja.saldo_final as any || '0').toFixed(2)}`}
                                            </span>
                                        </td>

                                        {/* ACCIONES */}
                                        <td className="px-6 py-4 text-center">
                                            <button
                                                onClick={() => setSelectedCajaId(caja.id)}
                                                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-600 hover:text-white transition-all text-emerald-700 active:scale-95 shadow-sm"
                                            >
                                                <Printer size={14} />
                                                <span className="text-[10px] font-black uppercase tracking-widest">Reporte</span>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                {filteredCajas.length === 0 && !loading && (
                                    <tr>
                                        <td colSpan={12} className="px-6 py-16 text-center text-gray-400 uppercase tracking-widest text-[10px] font-black">
                                            No se encontraron registros
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {selectedCajaId && (
                <Suspense fallback={
                    <div className="fixed inset-0 z-50 bg-emerald-950/40 flex items-center justify-center">
                        <Loader2 className="w-10 h-10 animate-spin text-white" />
                    </div>
                }>
                    <ActaCierreModal
                        cajaId={selectedCajaId}
                        onClose={() => setSelectedCajaId(null)}
                    />
                </Suspense>
            )}
        </div>
    );
};

export default HistorialCajasModulo;
