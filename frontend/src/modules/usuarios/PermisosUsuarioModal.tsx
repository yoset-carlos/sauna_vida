import { useEffect, useState } from 'react';
import { ShieldCheck, History, Loader2 } from 'lucide-react';
import api from '../../api/axios';
import { Boton, Campo, Insignia, Modal, TONOS, cx } from '../../ui';
import type { PermissionCode } from '../../types/permisos';

interface Usuario { id: number; name: string; rol: string }
interface Definicion { nombre: string; modulo: string; tipo: 'base' | 'adicional' | 'reservado' }
interface Evento { id: number; actor_user_id: number | null; event_type: string; before: string | null; after: string; reason: string; created_at: string }
interface Props { usuario: Usuario; modo: 'permisos' | 'reactivar'; onCerrar: () => void; onExito: () => void }

/** El catálogo decide qué es delegable; nunca se aceptan capacidades creadas en la UI. */
export function PermisosUsuarioModal({ usuario, modo, onCerrar, onExito }: Props) {
    const [catalogo, setCatalogo] = useState<Record<string, Definicion>>({});
    const [seleccionados, setSeleccionados] = useState<PermissionCode[]>([]);
    const [iniciales, setIniciales] = useState<PermissionCode[]>([]);
    const [clave, setClave] = useState('');
    const [motivo, setMotivo] = useState('');
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [historial, setHistorial] = useState<Evento[] | null>(null);
    const administrador = ['Administrador', 'Admin'].includes(usuario.rol);

    useEffect(() => {
        const control = new AbortController();
        Promise.all([
            api.get<{ catalogo: Record<string, Definicion> }>('/permisos/catalogo', { signal: control.signal }),
            api.get<{ permisos: PermissionCode[] }>(`/users/${usuario.id}/permisos`, { signal: control.signal }),
        ]).then(([definiciones, actuales]) => {
            if (control.signal.aborted) return;
            setCatalogo(definiciones.data.catalogo);
            setIniciales(actuales.data.permisos);
            // Reactivar exige revisión nueva: no se restauran concesiones antiguas.
            setSeleccionados(modo === 'reactivar' ? [] : actuales.data.permisos);
        }).catch(() => { if (!control.signal.aborted) setError('No se pudo consultar el catálogo. Cierra y vuelve a intentar.'); })
            .finally(() => { if (!control.signal.aborted) setCargando(false); });
        return () => control.abort();
    }, [usuario.id, modo]);

    const alternar = (codigo: PermissionCode) => setSeleccionados(actuales => actuales.includes(codigo) ? actuales.filter(c => c !== codigo) : [...actuales, codigo]);
    const guardar = async () => {
        setGuardando(true); setError('');
        try {
            const datos = { permisos: administrador ? [] : seleccionados, motivo, confirmacion_password: clave };
            if (modo === 'reactivar') await api.post(`/users/${usuario.id}/restaurar`, datos);
            else await api.put(`/users/${usuario.id}/permisos`, datos);
            setClave(''); onExito();
        } catch (fallo: unknown) {
            const respuesta = fallo as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
            setError(Object.values(respuesta.response?.data?.errors ?? {})[0]?.[0] ?? respuesta.response?.data?.message ?? 'No se confirmó el cambio. Revisa el estado antes de intentar otra vez.');
        } finally { setGuardando(false); setClave(''); }
    };
    const consultarHistorial = async () => {
        setError('');
        try { setHistorial((await api.get<{ eventos: Evento[] }>(`/users/${usuario.id}/permisos/historial`)).data.eventos); }
        catch { setError('No se pudo consultar el historial.'); }
    };
    const sinCambios = [...seleccionados].sort().join(',') === [...iniciales].sort().join(',');
    const grupos = [...new Set(Object.values(catalogo).map(p => p.modulo))];

    return <>
        <Modal prioritario titulo={modo === 'reactivar' ? 'Reactivar y revisar permisos' : 'Permisos del trabajador'} subtitulo={usuario.name} icono={<ShieldCheck size={20} />} tono="historial" ancho="lg" bloqueado={guardando || !!historial} onCerrar={onCerrar} pie={<><Boton tono="neutro" variante="suave" disabled={guardando} onClick={onCerrar}>Cancelar</Boton>{(!administrador || modo === 'reactivar') && <Boton tono={modo === 'reactivar' ? 'crear' : 'historial'} cargando={guardando} disabled={cargando || !Object.keys(catalogo).length || !clave || motivo.trim().length < 5 || (modo === 'permisos' && sinCambios)} onClick={guardar}>{modo === 'reactivar' ? 'Reactivar usuario' : 'Guardar permisos'}</Boton>}</>}>
            {cargando ? <p role="status" className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={18} className="animate-spin" />Cargando permisos…</p> : <div className="space-y-5">
                <p className="text-sm leading-relaxed text-gray-500">{administrador ? 'El Administrador dispone de las capacidades conocidas del catálogo, respetando las reglas del negocio. No necesita permisos individuales.' : 'Recepción hereda los permisos base. Puedes añadir capacidades delegables; los costos, ganancias y controles administrativos permanecen reservados.'}</p>
                {modo === 'reactivar' && <p className={cx('rounded-xl border p-3 text-sm normal-case tracking-normal', TONOS.editar.insignia)}>La selección empieza sin permisos adicionales. Revisa cada uno antes de reactivar. No se recuperará su sesión anterior.</p>}
                <div className="flex flex-wrap items-center justify-between gap-3"><Insignia tono="historial">{administrador ? 'Administrador' : `${seleccionados.length} adicionales`}</Insignia><Boton tono="neutro" variante="fantasma" tamano="sm" icono={<History size={16} />} onClick={consultarHistorial}>Historial de cambios</Boton></div>
                <div className="divide-y divide-emerald-100">
                    {grupos.map(modulo => <details key={modulo} className="py-3" open={grupos.length < 3 ? true : undefined}>
                        <summary className="cursor-pointer py-1 text-sm font-semibold text-emerald-950">{modulo}</summary>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {Object.entries(catalogo).filter(([, p]) => p.modulo === modulo).map(([codigo, definicion]) => {
                                const editable = !administrador && definicion.tipo === 'adicional';
                                const marcado = administrador || definicion.tipo === 'base' || seleccionados.includes(codigo as PermissionCode);
                                return <label key={codigo} className={cx('flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-sm', TONOS.neutro.superficie)}>
                                    <input type="checkbox" checked={marcado} disabled={!editable || guardando} onChange={() => alternar(codigo as PermissionCode)} className={cx('h-4 w-4 shrink-0', TONOS.crear.texto)} style={{ accentColor: 'currentColor' }} />
                                    <span className="min-w-0 flex-1"><span className="block text-emerald-950">{definicion.nombre}</span><span className="block text-xs text-gray-500">{definicion.tipo === 'base' ? 'Heredado' : definicion.tipo === 'reservado' ? 'Solo administrador' : 'Adicional'}</span></span>
                                </label>;
                            })}
                        </div>
                    </details>)}
                </div>
                {(!administrador || modo === 'reactivar') && <div className="space-y-4 border-t border-emerald-100 pt-5">
                    <Campo etiqueta="Motivo del cambio" value={motivo} onChange={e => setMotivo(e.target.value)} minLength={5} maxLength={500} placeholder="Responsabilidad o ajuste autorizado" />
                    <Campo etiqueta="Tu contraseña actual" type="password" autoComplete="current-password" value={clave} onChange={e => setClave(e.target.value)} ayuda="Confirma como administrador. El trabajador tendrá que volver a ingresar." />
                </div>}
            </div>}
            {error && <p role="alert" className={cx('mt-4 rounded-xl border p-3 text-sm', TONOS.eliminar.insignia)}>{error}</p>}
        </Modal>
        {historial && <Modal prioritario titulo="Historial de permisos y acceso" subtitulo={usuario.name} nivel="modalAlto" ancho="lg" onCerrar={() => setHistorial(null)}>
            {historial.length ? <ol className="space-y-4">{historial.map(evento => <li key={evento.id} className="space-y-2 border-b border-emerald-100 pb-4 text-sm"><p className="font-semibold text-emerald-950">{evento.event_type.replaceAll('_', ' ')}</p><p className="text-gray-500">{evento.created_at} · {evento.actor_user_id === null ? 'Proceso de migración autorizado' : `Responsable #${evento.actor_user_id}`}</p><p className="text-gray-600">{evento.reason}</p><details><summary className="cursor-pointer text-xs text-gray-500">Ver antes y después</summary><pre className="mt-2 whitespace-pre-wrap break-all text-xs text-gray-600">{`Antes: ${evento.before ?? 'Sin registro anterior'}\nDespués: ${evento.after}`}</pre></details></li>)}</ol> : <p className="text-sm text-gray-500">No hay cambios registrados para este trabajador.</p>}
        </Modal>}
    </>;
}
