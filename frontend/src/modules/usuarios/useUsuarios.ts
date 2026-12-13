import type { UserData } from './types';
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';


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

export const useUsuarios = () => {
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
    const [confirmacionPassword, setConfirmacionPassword] = useState('');
    const [usuarioPermisos, setUsuarioPermisos] = useState<{ usuario: UserData; modo: 'permisos' | 'reactivar' } | null>(null);
    const [errorCarga, setErrorCarga] = useState('');
    const [sesionPorCerrar, setSesionPorCerrar] = useState<UserData | null>(null);

    useEffect(() => { setConfirmacionPassword(''); }, [showCreateModal, showPasswordModal?.id, showEditModal?.id, showDeleteConfirm?.id]);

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
            await api.post('/users', { ...formData, confirmacion_password: confirmacionPassword });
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
            await api.put(`/users/${showEditModal.id}`, { ...editData, confirmacion_password: confirmacionPassword });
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
            await api.put(`/users/${showPasswordModal.id}`, { ...passwordData, confirmacion_password: confirmacionPassword });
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
            await api.delete(`/users/${showDeleteConfirm.id}`, { data: { confirmacion_password: confirmacionPassword } });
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

    const handleRestoreUser = (usuario: UserData) => setUsuarioPermisos({ usuario, modo: 'reactivar' });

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
    const hayModal = showCreateModal || showEditModal || showPasswordModal || showDeleteConfirm || sesionPorCerrar || usuarioPermisos;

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

    return { showCreateModal, setShowCreateModal, showPasswordModal, setShowPasswordModal, showEditModal, setShowEditModal, showDeleteConfirm, setShowDeleteConfirm, formData, setFormData, editData, setEditData, passwordData, setPasswordData, submitting, error, setError, success, setSuccess, sesionPorCerrar, setSesionPorCerrar, confirmacionPassword, setConfirmacionPassword, handleCreateUser, handleUpdateUser, handleUpdatePassword, handleDeleteUser, cerrarSesionRemota, usuarioActual, users, filteredUsers, activos, hayModal, loading, setLoading, errorCarga, searchTerm, setSearchTerm, fetchUsers, openEditModal, handleRestoreUser, usuarioPermisos, setUsuarioPermisos };
};
