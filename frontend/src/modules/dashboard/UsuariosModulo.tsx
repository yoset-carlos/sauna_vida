import { Boton, BotonIcono, Campo, Insignia, Tarjeta, TONOS, cx } from '../../ui';
import { UserPlus, UserX, Key, Loader2, CheckCircle2, X, Edit2, Search, LogOut, RotateCcw, ShieldCheck } from 'lucide-react';
import { useUsuarios } from '../usuarios/useUsuarios';
import { DialogosUsuario } from '../usuarios/DialogosUsuario';
import { PermisosUsuarioModal } from '../usuarios/PermisosUsuarioModal';

const UsuariosModulo = () => {
    const gestion = useUsuarios();
    const { showCreateModal, setShowCreateModal, showPasswordModal, setShowPasswordModal, showEditModal, setShowEditModal, showDeleteConfirm, setShowDeleteConfirm, formData, setFormData, editData, setEditData, passwordData, setPasswordData, submitting, error, setError, success, setSuccess, sesionPorCerrar, setSesionPorCerrar, confirmacionPassword, setConfirmacionPassword, handleCreateUser, handleUpdateUser, handleUpdatePassword, handleDeleteUser, cerrarSesionRemota, usuarioActual, users, filteredUsers, activos, hayModal, loading, setLoading, errorCarga, searchTerm, setSearchTerm, fetchUsers, openEditModal, handleRestoreUser, usuarioPermisos, setUsuarioPermisos } = gestion;
    const avisoError = error && <p role="alert" className={cx('rounded-xl border p-3 text-sm', TONOS.eliminar.insignia)}>{error}</p>;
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

                <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_110px_252px] items-center gap-4 border-y border-emerald-100 bg-emerald-50/40 px-6 py-3 text-xs font-semibold text-gray-500 lg:grid">
                    <span>Nombre y usuario</span><span>Rol</span><span>Estado</span><span className="text-right">Acciones</span>
                </div>

                {loading ? <div role="status" className="flex items-center justify-center gap-3 px-6 py-16 text-sm text-gray-500"><Loader2 size={20} className="animate-spin" aria-hidden="true" />Cargando usuarios…</div>
                : errorCarga ? <div role="alert" className="space-y-4 p-8 text-center"><p className="text-sm text-gray-500">{errorCarga}</p><Boton tono="neutro" variante="suave" icono={<RotateCcw size={16} />} onClick={() => { setLoading(true); void fetchUsers(); }}>Volver a intentar</Boton></div>
                : filteredUsers.length ? <ul aria-label="Lista de usuarios" className="divide-y divide-emerald-100/70">
                    {filteredUsers.map(u => (
                        <li key={u.id} className="grid grid-cols-1 items-center gap-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_252px] sm:px-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_110px_252px] lg:gap-4 lg:px-6 lg:py-3">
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
                            <div role="group" aria-label={`Acciones de ${u.name}`} className="grid grid-cols-5 items-center gap-2 justify-self-start md:justify-self-end">
                                <BotonIcono titulo={`Editar a ${u.name}`} tono="editar" clase="!h-11 !w-11 shrink-0" icono={<Edit2 size={17} aria-hidden="true" />} disabled={submitting || !!u.deleted_at} onClick={() => openEditModal(u)} />
                                <BotonIcono titulo={`Cambiar contraseña de ${u.name}`} tono="neutro" clase="!h-11 !w-11 shrink-0" icono={<Key size={17} aria-hidden="true" />} disabled={submitting || !!u.deleted_at} onClick={() => { setError(''); setSuccess(''); setPasswordData({ password: '', password_confirmation: '' }); setShowPasswordModal(u); }} />
                                <BotonIcono titulo={`Permisos de ${u.name}`} tono="historial" clase="!h-11 !w-11 shrink-0" icono={<ShieldCheck size={17} aria-hidden="true" />} disabled={submitting} onClick={() => setUsuarioPermisos({ usuario: u, modo: 'permisos' })} />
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

            <DialogosUsuario gestion={gestion} />
            {usuarioPermisos && <PermisosUsuarioModal usuario={usuarioPermisos.usuario} modo={usuarioPermisos.modo} onCerrar={() => setUsuarioPermisos(null)} onExito={() => { setUsuarioPermisos(null); setSuccess('Acceso actualizado. El trabajador debe volver a ingresar.'); void fetchUsers(); }} />}
        </div>
    );
};

export default UsuariosModulo;
