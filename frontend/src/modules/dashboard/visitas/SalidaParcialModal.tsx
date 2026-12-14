import { useRef, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { LogOut } from 'lucide-react';
import api from '../../../api/axios';
import { Boton, Campo, Modal } from '../../../ui';

interface Props {
    visitaId: number;
    titular: string;
    adultosPresentes: number;
    ninosPresentes: number;
    llaves: Array<{ id: number; numero: number; estado: string }>;
    onCerrar: () => void;
    onExito: () => void;
}

export default function SalidaParcialModal({
    visitaId, titular, adultosPresentes, ninosPresentes, llaves, onCerrar, onExito,
}: Props) {
    const [adultos, setAdultos] = useState('0');
    const [ninos, setNinos] = useState('0');
    const [devueltas, setDevueltas] = useState<number[]>([]);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const operacion = useRef<string>();
    const enviando = useRef(false);
    const totalSalen = Number(adultos) + Number(ninos);
    const quedan = adultosPresentes + ninosPresentes - totalSalen;
    const valido = Number.isInteger(Number(adultos)) && Number(adultos) >= 0 && Number(adultos) <= adultosPresentes
        && Number.isInteger(Number(ninos)) && Number(ninos) >= 0 && Number(ninos) <= ninosPresentes
        && totalSalen > 0 && quedan > 0;

    const guardar = async (evento: FormEvent<HTMLFormElement>) => {
        evento.preventDefault();
        if (!valido || enviando.current) return;
        enviando.current = true;
        setGuardando(true);
        setError('');
        try {
            operacion.current ??= crypto.randomUUID();
            await api.post(`/visitas/${visitaId}/salidas-parciales`, {
                operacion_id: operacion.current,
                adultos: Number(adultos),
                ninos: Number(ninos),
                llaves_ids: devueltas,
            });
            onExito();
        } catch (fallo) {
            setError(isAxiosError(fallo) && fallo.response?.data?.message
                ? fallo.response.data.message
                : 'No se pudo confirmar la salida. Reintenta el registro.');
        } finally {
            enviando.current = false;
            setGuardando(false);
        }
    };

    const llavesEnUso = llaves.filter((llave) => llave.estado === 'en uso');

    return (
        <Modal titulo="Registrar salida parcial" subtitulo={titular} icono={<LogOut size={20} />}
            ancho="sm" tono="editar" onCerrar={onCerrar} bloqueado={guardando}
            pie={<>
                <Boton tono="neutro" variante="suave" onClick={onCerrar} disabled={guardando}>Volver</Boton>
                <Boton type="submit" form="salida-parcial" tono="editar" disabled={!valido} cargando={guardando}>
                    Registrar salida
                </Boton>
            </>}
        >
            <form id="salida-parcial" onSubmit={guardar} className="space-y-5">
                <div className="grid grid-cols-2 gap-3">
                    <Campo etiqueta="Adultos que salen" type="number" min={0} max={adultosPresentes} step={1}
                        value={adultos} onChange={(evento) => setAdultos(evento.target.value)}
                        disabled={guardando || adultosPresentes === 0} ayuda={`${adultosPresentes} en sala`} />
                    <Campo etiqueta="Niños que salen" type="number" min={0} max={ninosPresentes} step={1}
                        value={ninos} onChange={(evento) => setNinos(evento.target.value)}
                        disabled={guardando || ninosPresentes === 0} ayuda={`${ninosPresentes} en sala`} />
                </div>
                {llavesEnUso.length > 0 && (
                    <fieldset disabled={guardando} className="space-y-2">
                        <legend className="etiqueta">Llaves devueltas</legend>
                        <p className="text-sm">Marca solo las llaves que recibiste físicamente.</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-2">
                            {llavesEnUso.map((llave) => (
                                <label key={llave.id} className="inline-flex items-center gap-2 text-sm font-semibold">
                                    <input type="checkbox" checked={devueltas.includes(llave.id)}
                                        onChange={(evento) => {
                                            const seleccionada = evento.target.checked;
                                            setDevueltas((previas) => seleccionada
                                                ? [...previas, llave.id]
                                                : previas.filter((id) => id !== llave.id));
                                        }} />
                                    Llave {llave.numero}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                )}
                <p className="text-sm" aria-live="polite">
                    {quedan === 0 ? 'Registra la última salida desde el cierre de la visita.'
                        : valido ? `Quedarán ${quedan} en sala. El importe de la cuenta se conserva.` : ''}
                </p>
                {error && <div role="alert" className="text-sm font-semibold">{error}</div>}
            </form>
        </Modal>
    );
}
