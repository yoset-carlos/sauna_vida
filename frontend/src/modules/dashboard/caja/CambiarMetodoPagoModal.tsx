import { useState } from 'react';
import { Check, CreditCard, Info } from 'lucide-react';
import api from '../../../api/axios';
import { Boton, Campo, Modal, cx } from '../../../ui';
import type { CobroACorregir } from './CorregirCobroModal';
import { coincideDesglose } from './importes';

/**
 * Cambiar el medio de pago de un cobro ya registrado.
 *
 * Vivía como una pestaña dentro del modal de "Reajuste", y no tiene nada que ver:
 * no corrige lo que el cliente consumió, solo dice por dónde entró el dinero. Al
 * mezclarlas, la recepcionista tenía que entender dos conceptos para hacer cualquiera
 * de las dos cosas. Aquí es su propia acción, con su propio botón en la fila.
 *
 * Este sí guarda: el endpoint ya existe y localiza los movimientos por `pago_id` /
 * `venta_id`, no por descripción y ventana de tiempo.
 */

interface Props {
    cobro: CobroACorregir;
    onCerrar: () => void;
    onExito: () => void;
}

const soles = (n: number) => `S/ ${n.toFixed(2)}`;

const CambiarMetodoPagoModal = ({ cobro, onCerrar, onExito }: Props) => {
    const total = Number(cobro.monto) || 0;

    const [medio, setMedio] = useState(cobro.medio_pago);
    const [efectivo, setEfectivo] = useState('');
    const [yape, setYape] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [motivo, setMotivo] = useState('');

    const esMixto = medio === 'mixto';
    const sumaMixto = (Number(efectivo) || 0) + (Number(yape) || 0);
    const mixtoCuadra = !esMixto || coincideDesglose(total, efectivo || '0', yape || '0');

    const guardar = async () => {
        if (!mixtoCuadra) {
            setError(`Efectivo y Yape deben sumar ${soles(total)}.`);
            return;
        }
        setGuardando(true);
        setError('');
        try {
            await api.put('/movimientos/cambio-metodo-pago', {
                motivo,
                origen_tipo: cobro.origen_tipo || 'manual',
                origen_id: cobro.origen_id || cobro.id,
                medio_pago: medio,
                monto_efectivo: esMixto ? Number(efectivo) : null,
                monto_yape: esMixto ? Number(yape) : null,
            });
            onExito();
        } catch (e: any) {
            setError(e.response?.data?.message || 'No se pudo cambiar el medio de pago.');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <Modal
            onCerrar={onCerrar}
            titulo="Cambiar medio de pago"
            subtitulo={`${cobro.cliente_nombre || cobro.descripcion} · ${soles(total)}`}
            icono={<CreditCard size={20} />}
            tono="stock"
            ancho="sm"
            pie={
                <>
                    <Boton tono="neutro" variante="fantasma" onClick={onCerrar}>Cancelar</Boton>
                    <Boton
                        tono="stock"
                        icono={<Check size={16} />}
                        cargando={guardando}
                        disabled={!mixtoCuadra || motivo.trim().length < 5 || (medio === cobro.medio_pago && !esMixto)}
                        onClick={guardar}
                    >
                        Guardar
                    </Boton>
                </>
            }
        >
            <div className="space-y-4">
                <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 flex gap-3">
                    <Info size={16} className="text-sky-600 shrink-0 mt-0.5" />
                    <p className="text-xs font-bold text-sky-800 leading-relaxed">
                        Solo cambia cómo pagó el cliente. El monto y el detalle del cobro no se tocan.
                    </p>
                </div>

                <Campo etiqueta="Motivo del cambio" value={motivo} onChange={e => setMotivo(e.target.value)} minLength={5} maxLength={500} placeholder="Explica la corrección del medio de pago" />
                <div className="grid grid-cols-3 gap-2">
                    {['efectivo', 'yape', 'mixto'].map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => { setMedio(m); setError(''); }}
                            className={cx(
                                'h-14 rounded-xl text-[10px] font-black uppercase tracking-widest border-2 transition-all active:scale-95',
                                medio === m
                                    ? 'bg-sky-600 text-white border-sky-600'
                                    : 'bg-white text-gray-500 border-emerald-200 hover:border-sky-300',
                            )}
                        >
                            {m}
                        </button>
                    ))}
                </div>

                {esMixto && (
                    <div className="grid grid-cols-2 gap-3 animate-slide-up">
                        <label className="space-y-1.5">
                            <span className="text-[9px] font-black uppercase tracking-widest text-gray-500">Efectivo</span>
                            <input
                                type="number" min="0" step="0.01" value={efectivo} placeholder="0.00"
                                onChange={(e) => { setEfectivo(e.target.value); setError(''); }}
                                className="w-full h-12 px-3 bg-white border border-emerald-200 rounded-xl text-base font-black
                                           text-emerald-950 outline-none focus:border-sky-400 transition-all"
                            />
                        </label>
                        <label className="space-y-1.5">
                            <span className="text-[9px] font-black uppercase tracking-widest text-gray-500">Yape</span>
                            <input
                                type="number" min="0" step="0.01" value={yape} placeholder="0.00"
                                onChange={(e) => { setYape(e.target.value); setError(''); }}
                                className="w-full h-12 px-3 bg-white border border-emerald-200 rounded-xl text-base font-black
                                           text-emerald-950 outline-none focus:border-sky-400 transition-all"
                            />
                        </label>
                        <p className={cx(
                            'col-span-2 text-center text-[10px] font-black uppercase tracking-widest',
                            mixtoCuadra ? 'text-emerald-600' : 'text-rose-600',
                        )}>
                            {soles(sumaMixto)} de {soles(total)}
                        </p>
                    </div>
                )}

                {error && (
                    <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                        {error}
                    </p>
                )}
            </div>
        </Modal>
    );
};

export default CambiarMetodoPagoModal;
