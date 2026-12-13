import { useState, type FormEvent } from 'react';
import { AlertCircle, Banknote, Smartphone, TrendingDown, TrendingUp } from 'lucide-react';
import api from '../../../api/axios';
import { Boton, Modal, cx } from '../../../ui';

interface Props {
    tipo: 'ingreso' | 'egreso';
    onCerrar: () => void;
    onExito: () => void;
}

/**
 * Un solo modal para ingresos y egresos manuales de caja: la estructura es la
 * misma y solo cambia el color (verde = entra dinero, rosa = sale) y los textos.
 * Antes eran dos archivos copiados con overlay propio.
 */
const TEXTOS = {
    ingreso: {
        titulo: 'Registrar ingreso',
        subtitulo: 'Dinero que entra a la caja fuera de una venta',
        campoMonto: 'Monto que ingresa',
        campoConcepto: 'Motivo',
        placeholder: 'Ej: Aporte de base, cambio…',
        medio: '¿Cómo ingresó?',
        sugerencias: ['Aporte de base', 'Cambio', 'Préstamo'],
        boton: 'Registrar ingreso',
        errorBase: 'Error al registrar el ingreso',
    },
    egreso: {
        titulo: 'Registrar gasto',
        subtitulo: 'Dinero que sale de la caja',
        campoMonto: 'Monto que sale',
        campoConcepto: 'Concepto o destinatario',
        placeholder: 'Ej: Pago de luz, proveedor…',
        medio: '¿Por dónde salió?',
        sugerencias: ['Pago a proveedor', 'Servicios', 'Limpieza', 'Movilidad'],
        boton: 'Registrar gasto',
        errorBase: 'Error al registrar el gasto',
    },
} as const;

const MONTOS_RAPIDOS = [5, 10, 20, 50, 100];

const MovimientoManualModal = ({ tipo, onCerrar, onExito }: Props) => {
    const esIngreso = tipo === 'ingreso';
    const t = TEXTOS[tipo];
    const tono = esIngreso ? 'crear' : 'eliminar';

    const [monto, setMonto] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [medioPago, setMedioPago] = useState<'efectivo' | 'yape'>('efectivo');
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const montoNum = parseFloat(monto);
    const valido = montoNum > 0 && descripcion.trim().length > 0;

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        if (!valido) return;
        setCargando(true);
        setError(null);
        try {
            await api.post('/movimientos', {
                monto: montoNum,
                descripcion: descripcion.trim(),
                tipo,
                medio_pago: medioPago,
            });
            onExito();
        } catch (err: any) {
            setError(err.response?.data?.message || t.errorBase);
        } finally {
            setCargando(false);
        }
    };

    // Colores literales: Tailwind no ve clases armadas en tiempo de ejecución.
    const foco = esIngreso
        ? 'focus:border-emerald-400 focus:ring-emerald-100'
        : 'focus:border-rose-400 focus:ring-rose-100';
    const chipActivo = esIngreso
        ? 'bg-emerald-50 border-emerald-400 text-emerald-800 ring-4 ring-emerald-50'
        : 'bg-rose-50 border-rose-400 text-rose-800 ring-4 ring-rose-50';
    const chipSuave = esIngreso
        ? 'hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700'
        : 'hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700';

    return (
        <Modal
            onCerrar={onCerrar}
            tono={tono}
            titulo={t.titulo}
            subtitulo={t.subtitulo}
            icono={esIngreso ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
            bloqueado={cargando}
            pie={
                <>
                    <Boton tono="neutro" variante="suave" onClick={onCerrar} disabled={cargando}>
                        Cancelar
                    </Boton>
                    <Boton
                        tono={tono}
                        cargando={cargando}
                        disabled={!valido}
                        type="submit"
                        form="form-mov-manual"
                    >
                        {valido ? `${t.boton} · S/ ${montoNum.toFixed(2)}` : t.boton}
                    </Boton>
                </>
            }
        >
            <form id="form-mov-manual" onSubmit={enviar} className="space-y-7">
                {error && (
                    <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl flex items-center gap-3 animate-fade-in">
                        <AlertCircle size={18} className="shrink-0" />
                        <p className="text-sm font-semibold">{error}</p>
                    </div>
                )}

                {/* 1. Monto: lo primero y lo más grande */}
                <div className="space-y-3">
                    <label htmlFor="mov-monto" className="etiqueta block">{t.campoMonto}</label>
                    <div className="relative">
                        <span className="absolute left-5 top-1/2 -translate-y-1/2 text-xl font-black text-gray-400 pointer-events-none">S/</span>
                        <input
                            id="mov-monto"
                            type="number" inputMode="decimal" step="0.1" min="0" autoFocus required
                            value={monto}
                            onChange={(e) => setMonto(e.target.value)}
                            placeholder="0.00"
                            className={cx(
                                'w-full h-16 pl-14 pr-5 rounded-2xl border border-gray-200 bg-gray-50 text-3xl font-black text-gray-900 tabular-nums',
                                'outline-none transition-all focus:bg-white focus:ring-4 placeholder:text-gray-300',
                                foco,
                            )}
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {MONTOS_RAPIDOS.map((m) => (
                            <button
                                key={m} type="button" onClick={() => setMonto(String(m))}
                                className={cx(
                                    'h-9 px-4 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-600 transition-all active:scale-95',
                                    chipSuave,
                                    montoNum === m && chipActivo,
                                )}
                            >
                                S/ {m}
                            </button>
                        ))}
                    </div>
                </div>

                {/* 2. Medio de pago: dos opciones grandes y visibles */}
                <div className="space-y-3">
                    <span className="etiqueta block">{t.medio}</span>
                    <div className="grid grid-cols-2 gap-3">
                        {([
                            { id: 'efectivo', nombre: 'Efectivo', ayuda: 'Del cajón', icono: <Banknote size={22} /> },
                            { id: 'yape', nombre: 'Yape / Plin', ayuda: 'Digital', icono: <Smartphone size={22} /> },
                        ] as const).map((m) => (
                            <button
                                key={m.id} type="button" onClick={() => setMedioPago(m.id)}
                                aria-pressed={medioPago === m.id}
                                className={cx(
                                    'flex items-center gap-3 p-4 rounded-2xl border text-left bg-white transition-all active:scale-95',
                                    medioPago === m.id ? chipActivo : cx('border-gray-200 text-gray-600', chipSuave),
                                )}
                            >
                                {m.icono}
                                <span>
                                    <span className="block text-sm font-black">{m.nombre}</span>
                                    <span className="block text-xs font-medium opacity-70">{m.ayuda}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* 3. Concepto, con atajos para no escribir lo de siempre */}
                <div className="space-y-3">
                    <label htmlFor="mov-concepto" className="etiqueta block">{t.campoConcepto}</label>
                    <textarea
                        id="mov-concepto" required rows={2}
                        value={descripcion}
                        onChange={(e) => setDescripcion(e.target.value)}
                        placeholder={t.placeholder}
                        className={cx(
                            'w-full p-4 rounded-2xl border border-gray-200 bg-gray-50 text-sm font-semibold text-gray-900 resize-none',
                            'outline-none transition-all focus:bg-white focus:ring-4 placeholder:text-gray-400',
                            foco,
                        )}
                    />
                    <div className="flex flex-wrap gap-2">
                        {t.sugerencias.map((s) => (
                            <button
                                key={s} type="button" onClick={() => setDescripcion(s)}
                                className={cx(
                                    'h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-500 transition-all active:scale-95',
                                    chipSuave,
                                )}
                            >
                                {s}
                            </button>
                        ))}
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default MovimientoManualModal;
