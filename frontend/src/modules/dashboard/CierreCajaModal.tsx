import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Lock, Loader2, AlertCircle, TrendingUp, TrendingDown, CheckCircle2, Users, ChevronDown } from 'lucide-react';
import ReporteTurno from './ReporteTurno';
import ConteoDenominaciones, { type Conteo } from './caja/ConteoDenominaciones';
import { getPendingPayments } from '../../utils/syncQueue';
import { totalDeConteo } from '../../utils/denominaciones';
import { Modal, Boton, TONOS, cx, type Tono } from '../../ui';

interface CierreCajaModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

/**
 * Estado del arqueo → tono del sistema.
 *
 * Un sobrante también es un descuadre: va en ámbar, no en verde claro. Antes
 * se pintaba `emerald-300` sobre `emerald-300/10` y la cifra era ilegible.
 */
const TONO_ESTADO: Record<string, Tono> = {
    cuadrado: 'crear',
    sobrante: 'editar',
    faltante: 'eliminar',
};

/**
 * Nombre del cliente de una visita abierta.
 *
 * Llega en dos formas: `/visitas/activas` devuelve la relación completa y el 422 de
 * `/caja/cerrar` manda solo el nombre ya resuelto.
 */
const nombreDeVisita = (visita: any): string =>
    (typeof visita.cliente === 'string' ? visita.cliente : visita.cliente?.nombre) || 'Cliente sin registrar';

/** El conteo se teclea como cadenas; al servidor va como enteros. */
const aNumeros = (conteo: Conteo): Record<number, number> =>
    Object.fromEntries(
        Object.entries(conteo).map(([centimos, cantidad]) => [Number(centimos), Number(cantidad) || 0]),
    );

/** Fila del desglose de caja. */
const Fila = ({ etiqueta, valor, clase }: { etiqueta: string; valor: string; clase?: string }) => (
    <div className="flex justify-between items-center text-xs font-bold text-gray-500">
        <span>{etiqueta}</span>
        <span className={cx('font-mono', clase ?? 'text-gray-700')}>{valor}</span>
    </div>
);

const CierreCajaModal = ({ onClose, onSuccess }: CierreCajaModalProps) => {
    const [balance, setBalance] = useState(0);
    const [summary, setSummary] = useState<any>(null);
    const [loadingBalance, setLoadingBalance] = useState(true);
    const [conteo, setConteo] = useState<Conteo>({});
    const [observaciones, setObservaciones] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showReport, setShowReport] = useState(false);
    const [verDesglose, setVerDesglose] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);
    const [forceCloseLocal, setForceCloseLocal] = useState(false);
    const [visitasActivas, setVisitasActivas] = useState<any[]>([]);

    // Obtener balance y resumen FRESCO al abrir el modal (el contexto puede estar desactualizado)
    useEffect(() => {
        setPendingCount(getPendingPayments().length);
        const fetchSummary = async () => {
            try {
                // Las cuentas abiertas se piden aquí y no al contexto: `cuentasActivasCount`
                // se refresca cada 30 s y el cajero necesita ver a quién le falta cobrar,
                // no un número que puede tener medio minuto de retraso.
                const [resumen, visitas] = await Promise.all([
                    api.get('/caja/resumen'),
                    api.get('/visitas/activas'),
                ]);
                setSummary(resumen.data);
                setBalance(resumen.data.saldo_esperado || 0);
                setVisitasActivas(visitas.data || []);
            } catch {
                // si falla, queda en 0
            } finally {
                setLoadingBalance(false);
            }
        };
        fetchSummary();
    }, []);

    // Derivados del conteo. En el cuerpo y no en un useEffect: sincronizar estado con
    // un efecto es justo el antipatrón que sobraba aquí.
    const hayConteo = Object.values(conteo).some(v => v !== '');
    const totalContado = totalDeConteo(conteo);
    const diferencia = totalContado - balance;
    const estadoArqueo = diferencia === 0 ? 'cuadrado' : diferencia > 0 ? 'sobrante' : 'faltante';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Cuentas abiertas: no hay casilla para forzarlo. El backend lo rechaza igual.
        if (visitasActivas.length > 0) {
            setError('Cobra y finaliza las cuentas abiertas antes de cerrar el turno.');
            return;
        }

        if (pendingCount > 0 && !forceCloseLocal) {
            setError('Sincroniza los cobros pendientes o marca la casilla para forzar el cierre.');
            return;
        }

        // Un cajón legítimamente vacío se expresa escribiendo 0 en cualquier celda, así
        // que un total en cero nunca puede ser un descuido.
        if (!hayConteo) {
            setError('Cuenta el efectivo del cajón: escribe cuántos billetes y monedas hay de cada tipo.');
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
                saldo_fisico: totalContado,
                observaciones,
                // El backend recalcula el total desde aquí y lo impone; el saldo de
                // arriba es solo el eco de esta misma grilla.
                desglose_efectivo: aNumeros(conteo),
            });
            setShowReport(true);
        } catch (err: any) {
            setIsConfirming(false);
            // Alguien pudo registrar un ingreso mientras el modal estaba abierto: el 422
            // trae la lista al día, así que se repinta el bloqueo con ella.
            if (err.response?.data?.visitas_activas) {
                setVisitasActivas(err.response.data.visitas_activas);
            }
            setError(err.response?.data?.message || 'Error al cerrar la caja');
        } finally {
            setLoading(false);
        }
    };

    const tonoArqueo = TONO_ESTADO[estadoArqueo] ?? 'neutro';
    const hayCuentasAbiertas = visitasActivas.length > 0;
    const bloqueadoPorPendientes = (pendingCount > 0 && !forceCloseLocal) || hayCuentasAbiertas;

    return (
        <>
            <Modal
                onCerrar={onClose}
                titulo="Cierre de Caja"
                subtitulo="Auditoría operativa del turno"
                icono={<Lock size={20} />}
                tono={isConfirming ? 'eliminar' : 'crear'}
                // `lg` para que el conteo y el resumen quepan en dos columnas: así el
                // arqueo ocupa menos alto que el campo único al que sustituye.
                ancho="lg"
                // Durante la confirmación y el envío no se cierra por Escape ni por
                // clic en el fondo; la X de la cabecera sigue siendo la salida.
                bloqueado={loading || isConfirming}
                pie={
                    <>
                        <Boton
                            tono="neutro"
                            variante="fantasma"
                            onClick={() => (isConfirming ? setIsConfirming(false) : onClose())}
                            disabled={loading}
                        >
                            {isConfirming ? 'Volver / Corregir' : 'Cancelar'}
                        </Boton>
                        <Boton
                            type="submit"
                            form="cierre-caja-form"
                            tono={isConfirming ? 'eliminar' : 'crear'}
                            tamano="lg"
                            cargando={loading}
                            disabled={bloqueadoPorPendientes}
                        >
                            {hayCuentasAbiertas
                                ? 'Hay cuentas abiertas'
                                : isConfirming ? 'Sí, cerrar definitivamente' : 'Finalizar turno y cerrar'}
                        </Boton>
                    </>
                }
            >
                <div className="space-y-5">
                    {hayCuentasAbiertas && (
                        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5">
                            <div className="flex gap-3">
                                <Users className="text-rose-600 shrink-0 mt-0.5" size={20} />
                                <div className="min-w-0">
                                    <h4 className="font-black text-sm text-rose-950">
                                        {visitasActivas.length} cuenta(s) abierta(s) en sala
                                    </h4>
                                    <p className="text-xs font-semibold text-rose-800 mt-1 leading-relaxed">
                                        No se puede cerrar el turno con gente dentro: su consumo sigue creciendo y el
                                        cobro caería en la caja del turno siguiente. Cóbralas y finalízalas desde
                                        Clientes antes de cerrar.
                                    </p>
                                </div>
                            </div>
                            <ul className="mt-4 space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                                {visitasActivas.map((visita: any) => (
                                    <li
                                        key={visita.id}
                                        className="flex items-center justify-between gap-3 bg-white border border-rose-100 rounded-xl px-3 py-2"
                                    >
                                        <span className="text-xs font-black text-rose-950 truncate">
                                            {nombreDeVisita(visita)}
                                        </span>
                                        <span className="text-[10px] font-black uppercase tracking-widest text-rose-400 shrink-0">
                                            Visita #{visita.id}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {loadingBalance ? (
                        <div className="bg-emerald-50 p-8 rounded-2xl border border-emerald-100 flex flex-col items-center text-center">
                            <Loader2 className="animate-spin text-emerald-500" size={32} />
                            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500 mt-3">Cargando balance...</span>
                        </div>
                    ) : (
                        /*
                         * El desglose va plegado: lo que el cajero necesita mientras
                         * cuenta es el esperado, no de dónde sale. El detalle está a un
                         * clic, y el alto que se ahorra es el que ocupa la grilla.
                         */
                        <div className="bg-emerald-50/60 rounded-2xl border border-emerald-100">
                            <div className="flex items-center justify-between gap-3 p-4">
                                <div className="min-w-0">
                                    <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                        Efectivo Físico Esperado
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setVerDesglose(v => !v)}
                                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-emerald-600 transition-colors"
                                    >
                                        {verDesglose ? 'Ocultar' : 'Ver'} desglose
                                        <ChevronDown size={12} className={cx('transition-transform', verDesglose && 'rotate-180')} />
                                    </button>
                                </div>
                                <div className="text-right shrink-0">
                                    <span className="block text-2xl font-black text-emerald-950 font-mono leading-none">
                                        S/ {balance.toFixed(2)}
                                    </span>
                                    {summary?.desglose?.digital > 0 && (
                                        <span className="mt-1 inline-block text-[9px] font-black uppercase tracking-widest text-violet-700">
                                            + S/ {(summary?.desglose?.digital || 0).toFixed(2)} digital
                                        </span>
                                    )}
                                </div>
                            </div>

                            {verDesglose && (
                                <div className="px-4 pb-4 space-y-2 border-t border-emerald-100 pt-3 animate-fade-in">
                                    <Fila
                                        etiqueta="Saldo Inicial (Apertura):"
                                        valor={`S/ ${(summary?.monto_inicial || 0).toFixed(2)}`}
                                    />
                                    <Fila
                                        etiqueta="(+) Ventas Efectivo:"
                                        valor={`+ S/ ${(summary?.desglose?.efectivo || 0).toFixed(2)}`}
                                        clase="text-emerald-600"
                                    />
                                    <Fila
                                        etiqueta="(-) Gastos/Egresos:"
                                        valor={`- S/ ${(summary?.egresos || 0).toFixed(2)}`}
                                        clase="text-rose-600"
                                    />
                                    <Fila
                                        etiqueta="Cobros digitales (no son efectivo):"
                                        valor={`S/ ${(summary?.desglose?.digital || 0).toFixed(2)}`}
                                        clase="text-violet-700"
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    <form id="cierre-caja-form" onSubmit={handleSubmit} className="space-y-5">
                        {pendingCount > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-left">
                                <div className="flex gap-3">
                                    <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={20} />
                                    <div>
                                        <h4 className="font-black text-sm text-amber-950">Pagos sin sincronizar</h4>
                                        <p className="text-xs font-semibold text-amber-800 mt-1 leading-relaxed">
                                            Tienes {pendingCount} cobro(s) guardado(s) localmente. Debes sincronizarlos antes de cerrar caja.
                                        </p>
                                    </div>
                                </div>
                                <label
                                    htmlFor="forceClose"
                                    className="mt-4 flex items-start gap-2.5 bg-white border border-amber-100 rounded-xl p-3 cursor-pointer select-none"
                                >
                                    <input
                                        type="checkbox"
                                        id="forceClose"
                                        checked={forceCloseLocal}
                                        onChange={(e) => setForceCloseLocal(e.target.checked)}
                                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 border-amber-300"
                                    />
                                    <span className="text-[10px] font-black text-amber-950 leading-tight uppercase tracking-wider">
                                        Forzar el cierre local de caja
                                    </span>
                                </label>
                            </div>
                        )}

                        {/* Con cuentas abiertas no se pide el conteo: no hay nada que cerrar todavía. */}
                        {hayCuentasAbiertas ? null : !isConfirming ? (
                            <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-4 items-start">
                                <ConteoDenominaciones
                                    conteo={conteo}
                                    onCambio={(centimos, valor) => {
                                        setConteo(previo => ({ ...previo, [centimos]: valor }));
                                        setError(null);
                                    }}
                                    onLimpiar={() => setConteo({})}
                                    deshabilitado={loading}
                                />

                                {/* El resumen acompaña al conteo: se recuenta mirándolo. */}
                                <div className="space-y-3 md:sticky md:top-0">
                                    <div className="rounded-2xl border border-emerald-100 bg-white p-4">
                                        <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                            Total Contado
                                        </span>
                                        <span className="block text-3xl font-black text-emerald-950 tabular-nums leading-tight mt-1">
                                            S/ {totalContado.toFixed(2)}
                                        </span>
                                    </div>

                                    {hayConteo && (
                                        <div className={cx(
                                            'p-4 rounded-2xl flex items-center gap-3 border animate-fade-in',
                                            TONOS[tonoArqueo].superficie,
                                            TONOS[tonoArqueo].texto,
                                        )}>
                                            {estadoArqueo === 'cuadrado' ? <CheckCircle2 size={22} />
                                                : estadoArqueo === 'sobrante' ? <TrendingUp size={22} />
                                                    : <TrendingDown size={22} />}
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-black uppercase tracking-widest opacity-70">
                                                    {estadoArqueo === 'cuadrado' ? 'Caja Cuadrada' :
                                                        estadoArqueo === 'sobrante' ? 'Saldo Sobrante' : 'Saldo Faltante'}
                                                </p>
                                                <p className="text-xl font-black tabular-nums">
                                                    {diferencia === 0 ? 'Perfecto' : `S/ ${Math.abs(diferencia).toFixed(2)}`}
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-2">
                                        <label className="block text-[10px] font-black uppercase tracking-widest text-emerald-600 ml-1">
                                            Observaciones
                                        </label>
                                        <textarea
                                            className="w-full bg-emerald-50 border border-emerald-100 rounded-2xl p-3 text-sm text-emerald-950 font-bold focus:outline-none focus:ring-4 focus:ring-emerald-600/20 focus:border-emerald-300 transition-all resize-none min-h-[56px] placeholder:text-emerald-300"
                                            placeholder="Notas opcionales..."
                                            value={observaciones}
                                            onChange={e => setObservaciones(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-center">
                                <AlertCircle className="mx-auto text-rose-600 mb-3" size={36} />
                                <h4 className="text-rose-950 font-black text-lg leading-snug">¿Confirmas el cierre definitivo?</h4>
                                <p className="text-rose-600 text-[10px] font-black uppercase tracking-widest mt-2">No se podrán registrar más ventas hoy</p>
                                <div className="mt-5 flex flex-col gap-2 text-left">
                                    <div className="flex justify-between text-xs font-black uppercase tracking-widest text-rose-900/60">
                                        <span>Sistema:</span>
                                        <span className="font-mono">S/ {balance.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-xs font-black uppercase tracking-widest text-rose-950">
                                        <span>Contado:</span>
                                        <span className="font-mono">S/ {totalContado.toFixed(2)}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="flex items-center gap-2 text-rose-600 text-[10px] font-black uppercase tracking-widest justify-center bg-rose-50 p-4 rounded-2xl border border-rose-200">
                                <AlertCircle size={14} /> {error}
                            </div>
                        )}
                    </form>
                </div>
            </Modal>

            {showReport && (
                <ReporteTurno
                    onClose={() => {
                        setShowReport(false);
                        onSuccess();
                    }}
                />
            )}
        </>
    );
};

export default CierreCajaModal;
