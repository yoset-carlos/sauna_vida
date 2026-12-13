import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { Boton, BotonIcono, Campo, Insignia, Modal, Tarjeta, TONOS, cx } from '../../ui';
import { useAuth } from '../../context/AuthContext';
import { UserPlus, UserX, Key, Loader2, CheckCircle2, X, Edit2, Search, LogOut, RotateCcw } from 'lucide-react';

interface UserData {
    id: number;
    name: string;
    username: string;
    rol: string;
    /** Con fecha = dado de baja. El backend usa borrado suave para conservar el historial. */
    deleted_at?: string | null;
}

/**
 * Extrae el mensaje de un error de la API. Laravel devuelve `message` y, en los 422,
 * un objeto `errors` con el detalle por campo; sin leerlo, fallos como un usuario
 * repetido o un rol inválido quedaban invisibles.
 */
const mensajeDeError = (err: any, porDefecto: string): string => {
    const errores = err?.response?.data?.errors;
    if (errores && typeof errores === 'object') {
        const primero = Object.values(errores)[0];
        if (Array.isArray(primero) && primero.length) return String(primero[0]);
    }
    return err?.response?.data?.message || porDefecto;
};

const UsuariosModulo = () => {
    const { user: usuarioActual } = useAuth();
    const [users, setUsers] = useState<UserData[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState<UserData | null>(null);
    const [showEditModal, setShowEditModal] = useState<UserData | null>(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState<UserData | null>(null);
    
    const [formData, setFormData] = useState({
        name: '',
        username: '',
        password: '',
        password_confirmation: '',
        rol: 'Recepcionista'
    });
    
    const [editData, setEditData] = useState({
        name: '',
        username: '',
        rol: ''
    });

    const [passwordData, setPasswordData] = useState({
        password: '',
        password_confirmation: ''
    });

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [errorCarga, setErrorCarga] = useState('');
    const [sesionPorCerrar, setSesionPorCerrar] = useState<UserData | null>(null);

    const fetchUsers = async () => {
        setErrorCarga('');
        try {
            const res = await api.get('/users');
            setUsers(res.data);
        } catch (err) {
            setErrorCarga('No se pudo cargar la lista. Comprueba la conexión y vuelve a intentar.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(''); setSuccess(''); setSubmitting(true);
        try {
            await api.post('/users', formData);
            setSuccess('Usuario registrado con éxito');
            setFormData({ name: '', username: '', password: '', password_confirmation: '', rol: 'Recepcionista' });
            setShowCreateModal(false);
            await fetchUsers();
            setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
            setError(mensajeDeError(err, 'Error al crear el perfil'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!showEditModal) return;
        setError(''); setSuccess(''); setSubmitting(true);
        try {
            await api.put(`/users/${showEditModal.id}`, editData);
            setSuccess('Datos actualizados correctamente');
            setShowEditModal(null);
            await fetchUsers();
            setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
            setError(mensajeDeError(err, 'Error en la actualización'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!showPasswordModal) return;
        setError(''); setSuccess(''); setSubmitting(true);
        try {
            await api.put(`/users/${showPasswordModal.id}`, passwordData);
            setPasswordData({ password: '', password_confirmation: '' });
            setSuccess('Contraseña actualizada correctamente. Ya puede ingresar con la nueva clave.');
            setTimeout(() => {
                setShowPasswordModal(null);
                setTimeout(() => setSuccess(''), 3000);
            }, 2500);
        } catch (err: any) {
            setError(mensajeDeError(err, 'No se pudo cambiar la clave'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteUser = async () => {
        if (!showDeleteConfirm) return;
        setError(''); setSubmitting(true);
        try {
            await api.delete(`/users/${showDeleteConfirm.id}`);
            setShowDeleteConfirm(null);
            await fetchUsers();
            setSuccess('Usuario desactivado. Su historial se conserva.');
            setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
            setError(mensajeDeError(err, 'No se pudo desactivar el usuario'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleRestoreUser = async (user: UserData) => {
        setError(''); setSubmitting(true);
        try {
            await api.post(`/users/${user.id}/restaurar`);
            await fetchUsers();
            setSuccess(`${user.name} vuelve a tener acceso`);
            setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
            setError(mensajeDeError(err, 'No se pudo reactivar el usuario'));
        } finally {
            setSubmitting(false);
        }
    };

    const openEditModal = (user: UserData) => {
        setEditData({ name: user.name, username: user.username, rol: user.rol });
        setError('');
        setShowEditModal(user);
    };

    const filteredUsers = Array.isArray(users) ? users.filter(u => {
        const nameMatch = (u.name || '').toLowerCase().includes(searchTerm.trim().toLowerCase());
        const userMatch = (u.username || '').toLowerCase().includes(searchTerm.trim().toLowerCase());
        return nameMatch || userMatch;
    }) : [];

    const activos = users.filter(u => !u.deleted_at).length;
    const hayModal = showCreateModal || showEditModal || showPasswordModal || showDeleteConfirm || sesionPorCerrar;
    const avisoError = error && <p role="alert" className={cx('rounded-xl border p-3 text-sm', TONOS.eliminar.insignia)}>{error}</p>;

    const cerrarSesionRemota = async () => {
        if (!sesionPorCerrar || submitting) return;
        setError(''); setSubmitting(true);
        try {
            await api.post(`/usuarios/${sesionPorCerrar.id}/cerrar-sesion`);
            setSesionPorCerrar(null);
            setSuccess('Sesión cerrada. La cuenta sigue activa y la caja permanece abierta.');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo cerrar la sesión.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="w-full min-w-0 space-y-5 animate-fade-in">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-black tracking-tight text-emerald-950">Usuarios</h1>
                    <p className="mt-1 text-sm text-gray-500">Gestiona el acceso del equipo. El historial de cada trabajador se conserva.</p>
                </div>
                <Boton icono={<UserPlus size={18} aria-hidden="true" />} onClick={() => { setError(''); setSuccess(''); setShowCreateModal(true); }}>Nuevo usuario</Boton>
            </header>

            {success && <div role="status" className={cx('flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm', TONOS.crear.insignia)}>
                <CheckCircle2 size={18} aria-hidden="true" className="shrink-0" />
                <span className="flex-1 normal-case tracking-normal font-medium">{success}</span>
                <BotonIcono titulo="Cerrar aviso" tono="crear" icono={<X size={16} />} onClick={() => setSuccess('')} />
            </div>}
            {!hayModal && avisoError}

            <Tarjeta sinRelleno clase="!rounded-2xl">
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="w-full sm:max-w-sm">
                        <Campo id="buscar-usuarios" aria-label="Buscar usuarios" type="search" icono={<Search size={18} aria-hidden="true" />} placeholder="Buscar por nombre o usuario" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                    </div>
                    <p className="text-sm text-gray-500 tabular-nums" aria-live="polite">
                        <span className="font-semibold text-emerald-950">{filteredUsers.length} {filteredUsers.length === 1 ? 'usuario' : 'usuarios'}</span>
                        <span className="mx-2" aria-hidden="true">·</span>{activos} con acceso
                    </p>
                </div>

                <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_120px_200px] items-center gap-4 border-y border-emerald-100 bg-emerald-50/40 px-6 py-3 text-xs font-semibold text-gray-500 lg:grid">
                    <span>Nombre y usuario</span><span>Rol</span><span>Estado</span><span className="text-right">Acciones</span>
                </div>

                {loading ? <div role="status" className="flex items-center justify-center gap-3 px-6 py-16 text-sm text-gray-500"><Loader2 size={20} className="animate-spin" aria-hidden="true" />Cargando usuarios…</div>
                : errorCarga ? <div role="alert" className="space-y-4 p-8 text-center"><p className="text-sm text-gray-500">{errorCarga}</p><Boton tono="neutro" variante="suave" icono={<RotateCcw size={16} />} onClick={() => { setLoading(true); void fetchUsers(); }}>Volver a intentar</Boton></div>
                : filteredUsers.length ? <ul aria-label="Lista de usuarios" className="divide-y divide-emerald-100/70">
                    {filteredUsers.map(u => (
                        <li key={u.id} className="grid grid-cols-1 items-center gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_208px] sm:px-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_120px_200px] lg:gap-4 lg:px-6 lg:py-3">
                            <div className="min-w-0">
                                <div className="flex items-start gap-2">
                                    <h2 className="min-w-0 break-words text-sm font-semibold leading-6 text-emerald-950">{u.name}</h2>
                                    {u.id === usuarioActual?.id && <Insignia tono="neutro" tamano="sm" clase="mt-0.5 shrink-0 normal-case tracking-normal">Tú</Insignia>}
                                </div>
                                <p className="break-all text-sm text-gray-500">@{u.username}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">
                                    <span className="text-xs text-gray-500">{u.rol}</span>
                                    <Insignia punto tono={u.deleted_at ? 'neutro' : 'crear'} tamano="sm" clase="normal-case tracking-normal">{u.deleted_at ? 'Sin acceso' : 'Activo'}</Insignia>
                                </div>
                            </div>
                            <p className="hidden text-sm text-gray-600 lg:block">{u.rol}</p>
                            <div className="hidden lg:block"><Insignia punto tono={u.deleted_at ? 'neutro' : 'crear'} clase="normal-case tracking-normal">{u.deleted_at ? 'Sin acceso' : 'Activo'}</Insignia></div>
                            <div role="group" aria-label={`Acciones de ${u.name}`} className="grid grid-cols-4 items-center gap-2 justify-self-start sm:justify-self-end">
                                <BotonIcono titulo={`Editar a ${u.name}`} tono="editar" clase="!h-11 !w-11 shrink-0" icono={<Edit2 size={17} aria-hidden="true" />} disabled={submitting || !!u.deleted_at} onClick={() => openEditModal(u)} />
                                <BotonIcono titulo={`Cambiar contraseña de ${u.name}`} tono="neutro" clase="!h-11 !w-11 shrink-0" icono={<Key size={17} aria-hidden="true" />} disabled={submitting || !!u.deleted_at} onClick={() => { setError(''); setSuccess(''); setPasswordData({ password: '', password_confirmation: '' }); setShowPasswordModal(u); }} />
                                {!u.deleted_at ? <BotonIcono titulo={`Cerrar sesión de ${u.name}`} tono="historial" clase="!h-11 !w-11 shrink-0" icono={<LogOut size={17} aria-hidden="true" />} disabled={submitting} onClick={() => { setError(''); setSesionPorCerrar(u); }} /> : <span aria-hidden="true" />}
                                {u.deleted_at
                                    ? <BotonIcono titulo={`Reactivar a ${u.name}`} tono="crear" clase="!h-11 !w-11 shrink-0" icono={<RotateCcw size={17} aria-hidden="true" />} disabled={submitting} onClick={() => handleRestoreUser(u)} />
                                    : u.id !== usuarioActual?.id ? <BotonIcono titulo={`Desactivar a ${u.name}`} tono="eliminar" clase="!h-11 !w-11 shrink-0" icono={<UserX size={17} aria-hidden="true" />} disabled={submitting} onClick={() => { setError(''); setShowDeleteConfirm(u); }} /> : <span aria-hidden="true" />}
                            </div>
                        </li>
                    ))}
                </ul>
                : <div className="px-6 py-16 text-center">
                    <Search size={24} className="mx-auto mb-3 text-gray-400" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-emerald-950">{searchTerm ? 'No encontramos coincidencias' : 'Todavía no hay usuarios'}</h2>
                    <p className="mt-1 text-sm text-gray-500">{searchTerm ? 'Prueba con otro nombre o usuario.' : 'Agrega un usuario para darle acceso al sistema.'}</p>
                    {searchTerm && <Boton tono="neutro" variante="fantasma" clase="mt-4" onClick={() => setSearchTerm('')}>Limpiar búsqueda</Boton>}
                </div>}
            </Tarjeta>
            <p className="text-xs leading-relaxed text-gray-500">Cerrar sesión exige volver a ingresar. Desactivar quita el acceso hasta que reactives al usuario.</p>

            {showCreateModal && <Modal prioritario titulo="Nuevo usuario" subtitulo="Datos de acceso del trabajador" icono={<UserPlus size={20} />} bloqueado={submitting} onCerrar={() => { setError(''); setShowCreateModal(false); }}>
                <form onSubmit={handleCreateUser} className="space-y-5">
                    <Campo etiqueta="Nombre completo" required autoFocus maxLength={255} autoComplete="name" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Nombre y apellidos" />
                    <Campo etiqueta="Usuario" required maxLength={255} autoComplete="off" autoCapitalize="none" spellCheck={false} value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} placeholder="Ej. juan.sauna" />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Campo etiqueta="Contraseña" type="password" required minLength={8} autoComplete="new-password" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} ayuda="Al menos 8 caracteres." />
                        <Campo etiqueta="Confirmar contraseña" type="password" required minLength={8} autoComplete="new-password" value={formData.password_confirmation} onChange={e => setFormData({ ...formData, password_confirmation: e.target.value })} />
                    </div>
                    <ElegirRol valor={formData.rol} onCambiar={rol => setFormData({ ...formData, rol })} />
                    {avisoError}
                    <div className="flex flex-wrap justify-end gap-3 pt-2"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setShowCreateModal(false); }}>Cancelar</Boton><Boton type="submit" cargando={submitting}>Crear usuario</Boton></div>
                </form>
            </Modal>}

            {showEditModal && <Modal prioritario titulo="Editar usuario" subtitulo={`@${showEditModal.username}`} tono="editar" icono={<Edit2 size={20} />} bloqueado={submitting} onCerrar={() => { setError(''); setShowEditModal(null); }}>
                <form onSubmit={handleUpdateUser} className="space-y-5">
                    <Campo etiqueta="Nombre completo" autoFocus required maxLength={255} value={editData.name} onChange={e => setEditData({ ...editData, name: e.target.value })} />
                    <Campo etiqueta="Usuario" required maxLength={255} autoCapitalize="none" spellCheck={false} value={editData.username} onChange={e => setEditData({ ...editData, username: e.target.value })} />
                    <ElegirRol valor={editData.rol} tono="editar" onCambiar={rol => setEditData({ ...editData, rol })} />
                    <p className="text-sm leading-relaxed text-gray-500">Cambiar el usuario o el rol cerrará su sesión. Cambiar solo el nombre mantiene su sesión.</p>
                    {avisoError}
                    <div className="flex flex-wrap justify-end gap-3 pt-2"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setShowEditModal(null); }}>Cancelar</Boton><Boton tono="editar" type="submit" cargando={submitting}>Guardar cambios</Boton></div>
                </form>
            </Modal>}

            {showPasswordModal && <Modal prioritario titulo="Cambiar contraseña" subtitulo={showPasswordModal.name} tono="editar" icono={<Key size={20} />} ancho="sm" bloqueado={submitting} onCerrar={() => { setError(''); setSuccess(''); setPasswordData({ password: '', password_confirmation: '' }); setShowPasswordModal(null); }}>
                <form onSubmit={handleUpdatePassword} className="space-y-5">
                    <p className="text-sm leading-relaxed text-gray-500">El trabajador tendrá que ingresar nuevamente con la nueva contraseña.</p>
                    <Campo etiqueta="Nueva contraseña" autoFocus type="password" required minLength={8} autoComplete="new-password" value={passwordData.password} onChange={e => setPasswordData({ ...passwordData, password: e.target.value })} ayuda="Al menos 8 caracteres." />
                    <Campo etiqueta="Confirmar nueva contraseña" type="password" required minLength={8} autoComplete="new-password" value={passwordData.password_confirmation} onChange={e => setPasswordData({ ...passwordData, password_confirmation: e.target.value })} />
                    {avisoError}
                    {success && <p role="status" className={cx('rounded-xl border p-3 text-sm normal-case tracking-normal', TONOS.crear.insignia)}>{success}</p>}
                    <div className="flex flex-wrap justify-end gap-3 pt-2"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setSuccess(''); setShowPasswordModal(null); setPasswordData({ password: '', password_confirmation: '' }); }}>Cancelar</Boton><Boton tono="editar" type="submit" cargando={submitting} disabled={!!success}>Guardar contraseña</Boton></div>
                </form>
            </Modal>}

            {showDeleteConfirm && <Modal prioritario titulo="Desactivar usuario" subtitulo={showDeleteConfirm.name} tono="eliminar" icono={<UserX size={20} />} ancho="sm" bloqueado={submitting} onCerrar={() => { setError(''); setShowDeleteConfirm(null); }}>
                <p className="mb-5 text-sm leading-relaxed text-gray-500"><strong className="font-semibold text-emerald-950">@{showDeleteConfirm.username}</strong> dejará de tener acceso. Su historial de cajas y ventas se conserva. Puedes reactivar su cuenta después.</p>
                {avisoError}
                <div className="mt-6 flex flex-wrap justify-end gap-3"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setShowDeleteConfirm(null); }}>Cancelar</Boton><Boton tono="eliminar" cargando={submitting} onClick={handleDeleteUser}>Desactivar</Boton></div>
            </Modal>}

            {sesionPorCerrar && <Modal prioritario titulo="Cerrar sesión del trabajador" subtitulo={sesionPorCerrar.name} tono="historial" icono={<LogOut size={20} />} ancho="sm" bloqueado={submitting} onCerrar={() => { setError(''); setSesionPorCerrar(null); }}>
                <p className="mb-5 text-sm leading-relaxed text-gray-500">Tendrá que ingresar nuevamente. Su cuenta seguirá activa y la caja permanecerá abierta.</p>
                {avisoError}
                <div className="mt-6 flex flex-wrap justify-end gap-3"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setSesionPorCerrar(null); }}>Cancelar</Boton><Boton tono="historial" cargando={submitting} onClick={cerrarSesionRemota}>Cerrar sesión</Boton></div>
            </Modal>}
        </div>
    );
};

function ElegirRol({ valor, onCambiar, tono = 'crear' }: { valor: string; onCambiar: (rol: string) => void; tono?: 'crear' | 'editar' }) {
    return <fieldset className="space-y-2"><legend className="etiqueta">Rol</legend><div className="grid grid-cols-2 gap-3">{['Recepcionista', 'Administrador'].map(rol => <Boton key={rol} tono={valor === rol ? tono : 'neutro'} variante={valor === rol ? 'suave' : 'fantasma'} aria-pressed={valor === rol} onClick={() => onCambiar(rol)} clase="!px-2 !text-[10px]">{rol}</Boton>)}</div></fieldset>;
}

export default UsuariosModulo;
