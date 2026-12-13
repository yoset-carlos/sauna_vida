import { Boton, Campo, Modal, TONOS, cx } from '../../ui';
import { UserPlus, Edit2, Key, UserX, LogOut } from 'lucide-react';
import type { useUsuarios } from './useUsuarios';

export function DialogosUsuario({ gestion }: { gestion: ReturnType<typeof useUsuarios> }) {
    const { showCreateModal, setShowCreateModal, showPasswordModal, setShowPasswordModal, showEditModal, setShowEditModal, showDeleteConfirm, setShowDeleteConfirm, formData, setFormData, editData, setEditData, passwordData, setPasswordData, submitting, error, setError, success, setSuccess, sesionPorCerrar, setSesionPorCerrar, confirmacionPassword, setConfirmacionPassword, handleCreateUser, handleUpdateUser, handleUpdatePassword, handleDeleteUser, cerrarSesionRemota } = gestion;
    const avisoError = error && <p role="alert" className={cx('rounded-xl border p-3 text-sm', TONOS.eliminar.insignia)}>{error}</p>;
    return <>
            {showCreateModal && <Modal prioritario titulo="Nuevo usuario" subtitulo="Datos de acceso del trabajador" icono={<UserPlus size={20} />} bloqueado={submitting} onCerrar={() => { setError(''); setShowCreateModal(false); }}>
                <form onSubmit={handleCreateUser} className="space-y-5">
                    <Campo etiqueta="Nombre completo" required autoFocus maxLength={255} autoComplete="name" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Nombre y apellidos" />
                    <Campo etiqueta="Usuario" required maxLength={255} autoComplete="off" autoCapitalize="none" spellCheck={false} value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} placeholder="Ej. juan.sauna" />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Campo etiqueta="Contraseña" type="password" required minLength={8} autoComplete="new-password" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} ayuda="Al menos 8 caracteres." />
                        <Campo etiqueta="Confirmar contraseña" type="password" required minLength={8} autoComplete="new-password" value={formData.password_confirmation} onChange={e => setFormData({ ...formData, password_confirmation: e.target.value })} />
                    </div>
                    <ElegirRol valor={formData.rol} onCambiar={rol => setFormData({ ...formData, rol })} />
                    {formData.rol === 'Administrador' && <Campo etiqueta="Tu contraseña actual" type="password" autoComplete="current-password" value={confirmacionPassword} onChange={e => setConfirmacionPassword(e.target.value)} ayuda="Confirma como administrador. No se guardará esta contraseña." />}
                    {avisoError}
                    <div className="flex flex-wrap justify-end gap-3 pt-2"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setShowCreateModal(false); }}>Cancelar</Boton><Boton type="submit" cargando={submitting}>Crear usuario</Boton></div>
                </form>
            </Modal>}

            {showEditModal && <Modal prioritario titulo="Editar usuario" subtitulo={`@${showEditModal.username}`} tono="editar" icono={<Edit2 size={20} />} bloqueado={submitting} onCerrar={() => { setError(''); setShowEditModal(null); }}>
                <form onSubmit={handleUpdateUser} className="space-y-5">
                    <Campo etiqueta="Nombre completo" autoFocus required maxLength={255} value={editData.name} onChange={e => setEditData({ ...editData, name: e.target.value })} />
                    <Campo etiqueta="Usuario" required maxLength={255} autoCapitalize="none" spellCheck={false} value={editData.username} onChange={e => setEditData({ ...editData, username: e.target.value })} />
                    <ElegirRol valor={editData.rol} tono="editar" onCambiar={rol => setEditData({ ...editData, rol })} />
                    {(editData.rol !== showEditModal.rol || editData.username !== showEditModal.username) && <Campo etiqueta="Tu contraseña actual" type="password" autoComplete="current-password" value={confirmacionPassword} onChange={e => setConfirmacionPassword(e.target.value)} ayuda="Confirma como administrador. No se guardará esta contraseña." />}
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
                    <Campo etiqueta="Tu contraseña actual" type="password" autoComplete="current-password" value={confirmacionPassword} onChange={e => setConfirmacionPassword(e.target.value)} ayuda="Confirma como administrador. No se guardará esta contraseña." />
                    {avisoError}
                    {success && <p role="status" className={cx('rounded-xl border p-3 text-sm normal-case tracking-normal', TONOS.crear.insignia)}>{success}</p>}
                    <div className="flex flex-wrap justify-end gap-3 pt-2"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setSuccess(''); setShowPasswordModal(null); setPasswordData({ password: '', password_confirmation: '' }); }}>Cancelar</Boton><Boton tono="editar" type="submit" cargando={submitting} disabled={!!success}>Guardar contraseña</Boton></div>
                </form>
            </Modal>}

            {showDeleteConfirm && <Modal prioritario titulo="Desactivar usuario" subtitulo={showDeleteConfirm.name} tono="eliminar" icono={<UserX size={20} />} ancho="sm" bloqueado={submitting} onCerrar={() => { setError(''); setShowDeleteConfirm(null); }}>
                <p className="mb-5 text-sm leading-relaxed text-gray-500"><strong className="font-semibold text-emerald-950">@{showDeleteConfirm.username}</strong> dejará de tener acceso. Su historial de cajas y ventas se conserva. Puedes reactivar su cuenta después.</p>
                <Campo etiqueta="Tu contraseña actual" type="password" autoComplete="current-password" value={confirmacionPassword} onChange={e => setConfirmacionPassword(e.target.value)} ayuda="Confirma como administrador. No se guardará esta contraseña." />
                {avisoError}
                <div className="mt-6 flex flex-wrap justify-end gap-3"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setShowDeleteConfirm(null); }}>Cancelar</Boton><Boton tono="eliminar" cargando={submitting} onClick={handleDeleteUser}>Desactivar</Boton></div>
            </Modal>}

            {sesionPorCerrar && <Modal prioritario titulo="Cerrar sesión del trabajador" subtitulo={sesionPorCerrar.name} tono="historial" icono={<LogOut size={20} />} ancho="sm" bloqueado={submitting} onCerrar={() => { setError(''); setSesionPorCerrar(null); }}>
                <p className="mb-5 text-sm leading-relaxed text-gray-500">Tendrá que ingresar nuevamente. Su cuenta seguirá activa y la caja permanecerá abierta.</p>
                {avisoError}
                <div className="mt-6 flex flex-wrap justify-end gap-3"><Boton tono="neutro" variante="suave" disabled={submitting} onClick={() => { setError(''); setSesionPorCerrar(null); }}>Cancelar</Boton><Boton tono="historial" cargando={submitting} onClick={cerrarSesionRemota}>Cerrar sesión</Boton></div>
            </Modal>}
    </>;
}

function ElegirRol({ valor, onCambiar, tono = 'crear' }: { valor: string; onCambiar: (rol: string) => void; tono?: 'crear' | 'editar' }) {
    return <fieldset className="space-y-2"><legend className="etiqueta">Rol</legend><div className="grid grid-cols-2 gap-3">{['Recepcionista', 'Administrador'].map(rol => <Boton key={rol} tono={valor === rol ? tono : 'neutro'} variante={valor === rol ? 'suave' : 'fantasma'} aria-pressed={valor === rol} onClick={() => onCambiar(rol)} clase="!px-2 !text-[10px]">{rol}</Boton>)}</div></fieldset>;
}

