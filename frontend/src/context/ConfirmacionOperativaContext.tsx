import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Boton, Campo, Modal } from '../ui';

interface Solicitud {
    titulo: string;
    descripcion: string;
    reposicion?: boolean;
}

interface Resultado {
    motivo: string;
    reposicion_fisica: boolean;
}

type Confirmar = (solicitud: Solicitud) => Promise<Resultado | null>;

const Contexto = createContext<Confirmar | null>(null);

/** Un solo diálogo en memoria. Cambiar de trabajador cancela la confirmación pendiente. */
export function ConfirmacionOperativaProvider({ children }: { children: ReactNode }) {
    const [solicitud, setSolicitud] = useState<Solicitud | null>(null);
    const [motivo, setMotivo] = useState('');
    const [reposicion, setReposicion] = useState(false);
    const resolver = useRef<((resultado: Resultado | null) => void) | null>(null);

    const confirmar = useCallback<Confirmar>((datos) => {
        if (resolver.current) return Promise.resolve(null);
        setMotivo('');
        setReposicion(false);
        setSolicitud(datos);
        return new Promise((resolve) => {
            resolver.current = resolve;
        });
    }, []);

    const terminar = (resultado: Resultado | null) => {
        const pendiente = resolver.current;
        resolver.current = null;
        setSolicitud(null);
        setMotivo('');
        pendiente?.(resultado);
    };

    useEffect(() => () => {
        resolver.current?.(null);
        resolver.current = null;
    }, []);

    return (
        <Contexto.Provider value={confirmar}>
            {children}
            {solicitud && (
                <Modal prioritario titulo={solicitud.titulo} tono="editar" onCerrar={() => terminar(null)} ancho="sm">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (motivo.trim().length >= 5) {
                                terminar({ motivo: motivo.trim(), reposicion_fisica: reposicion });
                            }
                        }}
                        className="space-y-5"
                    >
                        <p className="text-sm leading-relaxed text-gray-500">{solicitud.descripcion}</p>
                        <Campo
                            etiqueta="Motivo de la operación"
                            autoFocus
                            required
                            minLength={5}
                            maxLength={500}
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                            ayuda="Se registrará junto con tu usuario y la fecha."
                        />
                        {solicitud.reposicion && (
                            <label className="flex items-start gap-3 text-sm text-gray-600">
                                <input
                                    type="checkbox"
                                    className="mt-1 h-4 w-4 shrink-0"
                                    checked={reposicion}
                                    onChange={(e) => setReposicion(e.target.checked)}
                                />
                                <span>El producto regresó físicamente. Reponer las unidades al stock.</span>
                            </label>
                        )}
                        <div className="flex flex-wrap justify-end gap-3">
                            <Boton tono="neutro" variante="suave" onClick={() => terminar(null)}>
                                Cancelar
                            </Boton>
                            <Boton tono="editar" type="submit" disabled={motivo.trim().length < 5}>
                                Confirmar operación
                            </Boton>
                        </div>
                    </form>
                </Modal>
            )}
        </Contexto.Provider>
    );
}

export function useConfirmarOperacion(): Confirmar {
    const contexto = useContext(Contexto);
    if (!contexto) throw new Error('La confirmación operativa requiere su proveedor.');
    return contexto;
}
