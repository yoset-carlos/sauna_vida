import { useState } from 'react';
import ReactDOM from 'react-dom';
import { Plus, Minus, Loader2 } from 'lucide-react';
import api from '../../../api/axios';
import type { ItemInventario } from './tipos';

interface Props {
    item: ItemInventario;
    modo: 'increment' | 'decrement';
    onCerrar: () => void;
    onExito: () => void;
}

/**
 * Ajuste manual de existencias. Manda la cantidad a sumar o restar, no el total, para
 * que el incremento lo haga el servidor: si otro cajero vende mientras este modal
 * esta abierto, la venta no se pisa.
 *
 * No es la via para ingresar mercaderia comprada: eso va por Compras, que es donde se
 * conoce el precio pagado y por lo tanto lo unico que puede mover el costo del producto.
 * Aqui se corrigen conteos y se registran perdidas, siempre con un motivo, porque un
 * descuadre sin explicacion es exactamente lo que el kardex viene a evitar.
 */
const MOTIVOS_RESTA = ['Rotura', 'Perdida', 'Vencido', 'Consumo interno', 'Correccion de conteo'];
const MOTIVOS_SUMA = ['Correccion de conteo', 'Devolucion de cliente', 'Encontrado en almacen'];

const AjusteStockModal = ({ item, modo, onCerrar, onExito }: Props) => {
    const [cantidad, setCantidad] = useState('');
    const [motivo, setMotivo] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    const esSuma = modo === 'increment';
    const stockActual = Number(item.inventario?.stock_actual ?? 0);
    const motivos = esSuma ? MOTIVOS_SUMA : MOTIVOS_RESTA;

    // Rotura, perdida y vencimiento son mercaderia que se perdio: cuestan dinero y el
    // reporte de ganancias las descuenta. Una correccion de conteo no.
    const esMerma = !esSuma && ['Rotura', 'Perdida', 'Vencido'].includes(motivo);

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault();
        const monto = parseInt(cantidad, 10);
        if (!monto || monto <= 0) {
            setError('Escribe una cantidad mayor a cero.');
            return;
        }
        if (!motivo.trim()) {
            setError('Elige o escribe el motivo del ajuste.');
            return;
        }

        setGuardando(true);
        setError('');
        try {
            await api.post(`/inventario/${item.id}/stock`, {
                cantidad: monto,
                tipo: modo,
                motivo: motivo.trim(),
                es_merma: esMerma,
            });
            onExito();
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo registrar el movimiento.');
        } finally {
            setGuardando(false);
        }
    };

    return ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-emerald-950/40 animate-in fade-in" onClick={onCerrar} />

            <div className="relative w-full max-w-sm bg-white border border-emerald-100 rounded-[2rem] p-8 space-y-6 animate-in zoom-in-95 shadow-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
                <div className="text-center">
                    <div className={`w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center border ${
                        esSuma ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'
                    }`}>
                        {esSuma ? <Plus size={32} /> : <Minus size={32} />}
                    </div>
                    <h3 className="text-2xl font-black text-emerald-950 tracking-tight">
                        {esSuma ? 'Sumar' : 'Restar'} <span className={esSuma ? 'text-emerald-500 italic' : 'text-rose-500 italic'}>stock.</span>
                    </h3>
                    <p className="text-gray-500 text-xs font-bold mt-2">
                        {item.nombre} · tiene {stockActual} {stockActual === 1 ? 'unidad' : 'unidades'}
                    </p>
                </div>

                <form onSubmit={enviar} className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest text-center block">
                            ¿Cuántas unidades?
                        </label>
                        <input
                            required type="number" min="1" autoFocus
                            value={cantidad}
                            onChange={(e) => { setCantidad(e.target.value); setError(''); }}
                            className="w-full h-20 bg-emerald-50/50 border border-emerald-200 rounded-2xl text-5xl font-black text-center text-emerald-950 focus:border-emerald-400 focus:bg-white outline-none transition-all placeholder:text-emerald-200"
                            placeholder="0"
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest block">
                            Motivo del ajuste
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {motivos.map((m) => (
                                <button
                                    key={m} type="button"
                                    onClick={() => { setMotivo(m); setError(''); }}
                                    className={`px-3 h-9 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                                        motivo === m
                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                            : 'bg-white text-gray-500 border-emerald-200 hover:border-emerald-400'
                                    }`}
                                >
                                    {m}
                                </button>
                            ))}
                        </div>
                        <input
                            type="text" value={motivo} maxLength={255}
                            onChange={(e) => { setMotivo(e.target.value); setError(''); }}
                            className="w-full h-12 bg-white border border-emerald-200 rounded-2xl px-4 text-sm font-bold text-emerald-950 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 outline-none transition-all"
                            placeholder="O escribe otro motivo"
                        />
                        {esMerma && (
                            <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                                Se registrará como pérdida y su costo se descontará de la ganancia del período.
                            </p>
                        )}
                    </div>

                    {error && (
                        <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 text-center">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit" disabled={guardando}
                        className={`w-full h-14 font-black text-[11px] uppercase tracking-widest rounded-2xl transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 text-white ${
                            esSuma ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                    >
                        {guardando ? <Loader2 className="animate-spin" size={18} /> : 'Confirmar'}
                    </button>
                    <button
                        type="button" onClick={onCerrar}
                        className="w-full text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-emerald-900 transition-all"
                    >
                        Cancelar
                    </button>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default AjusteStockModal;
