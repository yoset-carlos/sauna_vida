import { useEffect, useState } from 'react';
import api from '../api/axios';
import { Modal, Boton } from '../ui';
import { getPendingPayments, removePendingPayment, PendingPayment } from '../utils/syncQueue';
import { purgarCacheHeredado } from '../utils/localCache';
export function ConciliacionPendientes({ administrador, cerrar }: {
    administrador: boolean;
    cerrar: () => Promise<void>;
}) {
    const [pendientes, setPendientes] = useState<PendingPayment[]>([]);
    const [ilegible, setIlegible] = useState(false);
    const [coincidencias, setCoincidencias] = useState<any[] | null>(null);
    const [seleccionado, setSeleccionado] = useState<PendingPayment | null>(null);
    const [error, setError] = useState('');
    useEffect(() => {
        try {
            setPendientes(getPendingPayments());
        }
        catch {
            setIlegible(true);
        }
    }, []);
    if (!pendientes.length && !ilegible)
        return null;
    const revisar = async (pago: PendingPayment) => {
        setError('');
        setCoincidencias(null);
        setSeleccionado(pago);
        try {
            const res = await api.get('/sesion/conciliacion', { params: { visita_id: pago.visita_id } });
            setCoincidencias(res.data.pagos);
        }
        catch {
            setError('No se pudo consultar el servidor. No retires este pago de la cola.');
        }
    };
    const confirmar = () => {
        if (!seleccionado || !coincidencias?.length || !window.confirm('Confirma que revisaste el historial, identificaste este cobro en el servidor y que no necesita volver a registrarse.'))
            return;
        removePendingPayment(seleccionado.id);
        setPendientes(getPendingPayments());
        setSeleccionado(null);
        setCoincidencias(null);
        purgarCacheHeredado();
    };
    return <Modal prioritario titulo="Pagos anteriores pendientes de conciliación" bloqueado nivel="alerta" onCerrar={() => { }}>
        <p>Se conservó la cola antigua. No se reenviará ningún cobro. Un Administrador debe comparar cada uno con el historial antes de continuar.</p>
        <Boton tono="neutro" onClick={cerrar}>Cerrar sesión para cambiar de responsable</Boton>
        {ilegible && <p role="alert">La cola no se puede leer. Debe revisarse su copia local de forma privada; no fue borrada.</p>}
        {pendientes.map(p => <div key={p.id} className="flex gap-3 items-center my-3"><span>{p.cliente_nombre} · S/ {Number(p.monto_total).toFixed(2)} · {p.fecha}</span>{administrador && <Boton tono="historial" onClick={() => revisar(p)}>Revisar</Boton>}</div>)}
        {error && <p role="alert">{error}</p>}
        {seleccionado && coincidencias && <div><p>Pagos de esta visita registrados en el servidor:</p>{coincidencias.map(p => <p key={p.id}>#{p.id} · S/ {p.monto_total} · {p.medio_pago} · {p.created_at}</p>)}<p>Si el resultado es incierto o no hay coincidencias, conserva la cola y consulta al responsable. Este control no registra pagos nuevos.</p><Boton onClick={confirmar} disabled={!coincidencias.length}>Confirmar conciliación y retirar este pendiente local</Boton></div>}
    </Modal>;
}
