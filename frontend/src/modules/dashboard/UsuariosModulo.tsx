import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import api from '../../api/axios';
import { UserPlus, Trash2, Shield, User as UserIcon, Key, Loader2, AlertCircle, CheckCircle2, X, Edit2, Search, Settings2, MoreHorizontal } from 'lucide-react';

interface UserData {
    id: number;
    name: string;
    username: string;
    rol: string;
}

const UsuariosModulo = () => {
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

    const fetchUsers = async () => {
        try {
            const res = await api.get('/users');
            setUsers(res.data);
        } catch (err) {
            console.error('Error fetching users:', err);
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
            setSuccess('Usuario registrado con Ã©xito');
            setFormData({ name: '', username: '', password: '', password_confirmation: '', rol: 'Recepcionista' });
            setShowCreateModal(false);
            fetchUsers();
            setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error al crear el perfil');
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
            fetchUsers();
            setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Error en la actualizaciÃ³n');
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
            setSuccess('âœ… ContraseÃ±a actualizada correctamente. Ya puede ingresar con la nueva clave.');
            setTimeout(() => {
                setShowPasswordModal(null);
                setTimeout(() => setSuccess(''), 3000);
            }, 2500);
        } catch (err: any) {
            setError(err.response?.data?.message || 'No se pudo cambiar la clave');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteUser = async () => {
        if (!showDeleteConfirm) return;
        setSubmitting(true);
        try {
            await api.delete(`/users/${showDeleteConfirm.id}`);
            setShowDeleteConfirm(null);
            fetchUsers();
            setSuccess('Acceso eliminado permanentemente');
            setTimeout(() => setSuccess(''), 3000);
        } catch (err) {
            setError('Fallo al eliminar el registro');
        } finally {
            setSubmitting(false);
        }
    };

    const openEditModal = (user: UserData) => {
        setEditData({ name: user.name, username: user.username, rol: user.rol });
        setShowEditModal(user);
    };

    const filteredUsers = Array.isArray(users) ? users.filter(u => {
        const nameMatch = (u.name || '').toLowerCase().includes(searchTerm.toLowerCase());
        const userMatch = (u.username || '').toLowerCase().includes(searchTerm.toLowerCase());
        return nameMatch || userMatch;
    }) : [];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-6 animate-in fade-in duration-700">
                <div className="relative">
                    <div className="w-16 h-16 border-4 border-white/5 border-t-amber-500 rounded-full animate-spin" />
                    <div className="absolute inset-0 flex items-center justify-center">
                        <UserIcon className="text-amber-500/40" size={24} />
                    </div>
                </div>
                <p className="text-white/20 font-black text-[10px] tracking-[0.4em] uppercase">Sincronizando Usuarios</p>
            </div>
        );
    }

    return (
        <div className="max-w-[1600px] mx-auto space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Professional Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-4 border-b border-white/[0.05]">
                <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20">
                        <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">Panel Administrativo</span>
                    </div>
                    <div>
                        <h1 className="text-4xl lg:text-5xl font-black text-white tracking-tight leading-none">
                            GestiÃ³n de <span className="text-amber-500 italic">Personal.</span>
                        </h1>
                        <p className="mt-4 text-white/40 text-sm max-w-xl leading-relaxed">
                            Control centralizado de identidades, permisos de acceso y llaves de seguridad del ecosistema Sauna Vida.
                        </p>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-amber-600 transition-all drop-shadow-sm" size={18} />
                        <input 
                            type="text" 
                            placeholder="Buscar en el sistema..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full sm:w-80 h-14 bg-white/80  border border-white/20 rounded-2xl pl-12 pr-6 text-slate-900 text-sm font-bold focus:outline-none focus:bg-white focus:border-amber-500/50 transition-all placeholder:text-slate-400 shadow-xl"
                        />
                    </div>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="h-14 px-8 rounded-2xl bg-white text-black font-black text-[11px] uppercase tracking-widest hover:bg-amber-500 hover:text-black transition-all flex items-center justify-center gap-2 shadow-2xl shadow-white/5 active:scale-95"
                    >
                        <UserPlus size={16} />
                        Nuevo Ingreso
                    </button>
                </div>
            </div>

            {/* Success Notification Bar */}
            {success && (
                <div className="flex items-center justify-between p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 animate-in zoom-in-95 duration-300">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                            <CheckCircle2 size={20} />
                        </div>
                        <span className="text-xs font-black uppercase tracking-widest">{success}</span>
                    </div>
                    <button onClick={() => setSuccess('')} className="text-emerald-500/40 hover:text-emerald-400 transition-colors">
                        <X size={18} />
                    </button>
                </div>
            )}

            {/* Modern User Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-8">
                {filteredUsers.map((u) => (
                    <div key={u.id} className="group relative">
                        {/* Light Chromatic Card */}
                        <div className={`h-full border shadow-2xl rounded-[2.5rem] p-8 transition-all duration-500 hover:-translate-y-2 flex flex-col justify-between overflow-hidden relative  ${
                            u.rol === 'Administrador' 
                                ? 'bg-amber-50/90 border-amber-200 shadow-amber-500/10' 
                                : 'bg-sky-50/90 border-sky-200 shadow-sky-500/10'
                        }`}>
                            {/* Accent Background */}
                            <div className={`absolute top-0 right-0 w-32 h-32 blur-3xl rounded-full translate-x-16 -translate-y-16 opacity-20 transition-opacity ${
                                u.rol === 'Administrador' ? 'bg-amber-500' : 'bg-sky-500'
                            }`} />
                            
                            {/* Card Content */}
                            <div>
                                <div className="flex items-start justify-between mb-8">
                                    <div className={`w-20 h-20 rounded-3xl border flex items-center justify-center transition-colors shadow-inner  ${
                                        u.rol === 'Administrador' 
                                            ? 'bg-amber-100 border-amber-200 text-amber-600' 
                                            : 'bg-sky-100 border-sky-200 text-sky-600'
                                    }`}>
                                        <UserIcon size={40} className="group-hover:scale-110 transition-transform duration-500" />
                                    </div>
                                    <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border shadow-sm ${
                                        u.rol === 'Administrador' 
                                            ? 'bg-amber-500 text-white border-amber-400' 
                                            : 'bg-sky-500 text-white border-sky-400'
                                    }`}>
                                        {u.rol}
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <h3 className="text-2xl font-black text-slate-900 tracking-tight leading-tight group-hover:text-amber-600 transition-colors duration-500">{u.name}</h3>
                                    <div className="flex items-center gap-3">
                                        <div className="px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-xl">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">USR</span>
                                            <span className="text-xs font-bold text-slate-600 tracking-tight">@{u.username}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Integrated Actions Row (Highly Visible) */}
                            <div className="mt-10 pt-8 border-t border-slate-200/50 flex items-center justify-end gap-3 transition-all duration-500">
                                <button
                                    onClick={() => openEditModal(u)}
                                    className="w-12 h-12 rounded-2xl bg-sky-500 text-white shadow-lg shadow-sky-500/20 flex items-center justify-center hover:bg-sky-600 transition-all active:scale-95"
                                    title="Editar"
                                >
                                    <Edit2 size={18} />
                                </button>
                                <button
                                    onClick={() => setShowPasswordModal(u)}
                                    className="w-12 h-12 rounded-2xl bg-amber-500 text-white shadow-lg shadow-amber-500/20 flex items-center justify-center hover:bg-amber-600 transition-all active:scale-95"
                                    title="Seguridad"
                                >
                                    <Key size={18} />
                                </button>
                                <button
                                    onClick={() => setShowDeleteConfirm(u)}
                                    className="w-12 h-12 rounded-2xl bg-rose-500 text-white shadow-lg shadow-rose-500/20 flex items-center justify-center hover:bg-rose-600 transition-all active:scale-95"
                                    title="Eliminar"
                                >
                                    <Trash2 size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Empty State */}
            {filteredUsers.length === 0 && (
                <div className="flex flex-col items-center justify-center py-20 bg-white/[0.02] border border-dashed border-white/10 rounded-[3rem] animate-in zoom-in-95 duration-500">
                    <Search className="text-white/10 mb-6" size={48} />
                    <h3 className="text-lg font-black text-white/20 tracking-widest uppercase">Sin Identidades</h3>
                    <p className="text-white/10 text-xs font-bold mt-2">No se encontraron registros activos bajo ese criterio.</p>
                </div>
            )}

            {/* Universal Modal Layout Container */}
            
            {/* Modal Crear Usuario */}
            {showCreateModal && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 lg:p-10">
                    <div className="absolute inset-0 bg-slate-900/60  animate-in fade-in" onClick={() => setShowCreateModal(false)} />
                    <div className="relative w-full max-w-2xl bg-white/95 border border-white rounded-[3.5rem] p-12 lg:p-16 overflow-hidden animate-in zoom-in-95 shadow-[0_0_100px_rgba(0,0,0,0.1)]">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between mb-12">
                                <div className="space-y-2">
                                    <h2 className="text-4xl font-black text-slate-900 tracking-tighter italic">Nueva <span className="text-amber-600">Identidad.</span></h2>
                                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.4em]">Protocolo de Alta en el Sistema</p>
                                </div>
                                <button onClick={() => setShowCreateModal(false)} className="w-14 h-14 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-all hover:rotate-90">
                                    <X size={28} />
                                </button>
                            </div>

                            <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre Completo</label>
                                    <input
                                        type="text" required autoFocus
                                        value={formData.name}
                                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                                        className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl px-6 text-slate-900 text-base font-bold focus:outline-none focus:border-amber-500 transition-all placeholder:text-slate-300 shadow-inner"
                                        placeholder="Juan PÃ©rez"
                                    />
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nickname (ID)</label>
                                    <input
                                        type="text" required
                                        value={formData.username}
                                        onChange={(e) => setFormData({...formData, username: e.target.value})}
                                        className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl px-6 text-slate-900 text-base font-bold focus:outline-none focus:border-amber-500 transition-all placeholder:text-slate-300 shadow-inner"
                                        placeholder="juan.sauna"
                                    />
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">ContraseÃ±a</label>
                                    <input
                                        type="password" required
                                        value={formData.password}
                                        onChange={(e) => setFormData({...formData, password: e.target.value})}
                                        className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl px-6 text-slate-900 text-base font-bold focus:outline-none focus:border-amber-500 transition-all placeholder:text-slate-300 shadow-inner"
                                        placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                                    />
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">VerificaciÃ³n</label>
                                    <input
                                        type="password" required
                                        value={formData.password_confirmation}
                                        onChange={(e) => setFormData({...formData, password_confirmation: e.target.value})}
                                        className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl px-6 text-slate-900 text-base font-bold focus:outline-none focus:border-amber-500 transition-all placeholder:text-slate-300 shadow-inner"
                                        placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                                    />
                                </div>
                                <div className="col-span-full space-y-4 pt-4">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Privilegios de Acceso</label>
                                    <div className="flex gap-4">
                                        {['Recepcionista', 'Administrador'].map(r => (
                                            <button 
                                                key={r} type="button"
                                                onClick={() => setFormData({...formData, rol: r})}
                                                className={`flex-1 h-16 rounded-2xl border font-black text-[11px] uppercase tracking-widest transition-all ${
                                                    formData.rol === r 
                                                    ? 'bg-amber-500 border-amber-400 text-white shadow-lg shadow-amber-500/20' 
                                                    : 'bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300'
                                                }`}
                                            >
                                                {r}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {error && (
                                    <div className="col-span-full p-6 bg-rose-500/10 border border-rose-500/20 rounded-3xl flex items-center gap-4 text-rose-400">
                                        <AlertCircle size={20} />
                                        <p className="text-[10px] font-black uppercase tracking-widest">{error}</p>
                                    </div>
                                )}

                                <button
                                    type="submit" disabled={submitting}
                                    className="col-span-full md:col-start-2 h-20 bg-slate-900 text-white font-black text-[11px] uppercase tracking-[0.34em] rounded-[2rem] hover:bg-amber-600 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-4 mt-4 shadow-2xl"
                                >
                                    {submitting ? <Loader2 className="animate-spin" /> : <>Validar e Ingresar <UserPlus size={20} /></>}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Modal Editar Usuario */}
            {showEditModal && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-white/60  animate-in fade-in" onClick={() => setShowEditModal(null)} />
                    <div className="relative w-full max-w-md bg-white border border-slate-200/80 rounded-[3rem] p-12 overflow-hidden animate-in zoom-in-95 shadow-2xl shadow-slate-300/40">
                        <div className="mb-10 text-center">
                            <h3 className="text-3xl font-black text-slate-800 tracking-tighter italic mb-2">Refinar <span className="text-amber-600">Perfil.</span></h3>
                            <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Ajuste de Credenciales Existentes</p>
                        </div>

                        <form onSubmit={handleUpdateUser} className="space-y-6">
                            <div className="space-y-2 text-center">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Nombre Completo</label>
                                <input
                                    type="text" required value={editData.name}
                                    onChange={(e) => setEditData({...editData, name: e.target.value})}
                                    className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl focus:border-amber-500 text-center text-xl font-bold text-slate-800 transition-all focus:outline-none"
                                />
                            </div>
                            <div className="space-y-2 text-center">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Identificador</label>
                                <input
                                    type="text" required value={editData.username}
                                    onChange={(e) => setEditData({...editData, username: e.target.value})}
                                    className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl focus:border-amber-500 text-center text-xl font-bold text-slate-800 transition-all focus:outline-none"
                                />
                            </div>
                            <div className="pt-6">
                                <button type="submit" disabled={submitting} className="w-full h-16 bg-gradient-to-r from-amber-500 to-amber-600 text-white font-black text-[10px] uppercase tracking-[0.4em] rounded-2xl hover:from-amber-600 hover:to-amber-700 active:scale-95 transition-all shadow-lg shadow-amber-500/30">
                                    {submitting ? 'Sincronizando...' : 'Guardar Identidad'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* Modal Seguridad / ContraseÃ±a */}
            {showPasswordModal && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-white/60  animate-in fade-in" onClick={() => setShowPasswordModal(null)} />
                    <div className="relative w-full max-w-sm bg-white border border-slate-200/80 rounded-[3rem] p-12 space-y-10 animate-in slide-in-from-top-10 shadow-2xl shadow-slate-300/40">
                        <div className="text-center">
                            <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-100">
                                <Key className="text-amber-600" size={36} />
                            </div>
                            <h3 className="text-2xl font-black text-slate-800 tracking-tighter italic">Nueva <span className="text-amber-600">Clave.</span></h3>
                            <p className="text-slate-400 text-[9px] font-black uppercase tracking-[0.3em] mt-2">Protocolo de seguridad dinÃ¡mica</p>
                        </div>

                        <form onSubmit={handleUpdatePassword} className="space-y-4">
                            <input
                                type="password" required autoFocus
                                value={passwordData.password}
                                onChange={(e) => setPasswordData({...passwordData, password: e.target.value})}
                                className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl px-6 text-center text-slate-800 font-bold focus:border-amber-500 outline-none transition-all"
                                placeholder="Escriba Nueva Clave"
                            />
                            <input
                                type="password" required
                                value={passwordData.password_confirmation}
                                onChange={(e) => setPasswordData({...passwordData, password_confirmation: e.target.value})}
                                className="w-full h-16 bg-slate-50 border border-slate-200 rounded-2xl px-6 text-center text-slate-800 font-bold focus:border-amber-500 outline-none transition-all"
                                placeholder="Confirme la Clave"
                            />
                            <button type="submit" disabled={submitting || !!success} className="w-full h-16 bg-gradient-to-r from-amber-500 to-amber-600 text-white font-black text-[9px] uppercase tracking-[0.4em] rounded-2xl mt-4 hover:from-amber-600 hover:to-amber-700 transition-all shadow-lg shadow-amber-500/30">
                                {submitting ? 'Encriptando...' : 'Reestablecer Acceso'}
                            </button>
                        </form>

                        {success && (
                            <div className="mt-6 p-5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5">
                                <CheckCircle2 className="text-emerald-600 shrink-0" size={22} />
                                <p className="text-emerald-700 text-sm font-bold">{success}</p>
                            </div>
                        )}
                        {error && (
                            <div className="mt-6 p-5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5">
                                <AlertCircle className="text-rose-600 shrink-0" size={22} />
                                <p className="text-rose-700 text-sm font-bold">{error}</p>
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            {/* Modal EliminaciÃ³n CrÃ­tica */}
            {showDeleteConfirm && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4 lg:p-10">
                    <div className="absolute inset-0 bg-white/60 backdrop-blur-[50px] animate-in fade-in" onClick={() => setShowDeleteConfirm(null)} />
                    <div className="relative w-full max-w-md bg-white border border-rose-200/80 rounded-[3.5rem] p-12 text-center animate-in zoom-in-95 duration-500 shadow-2xl shadow-rose-200/30">
                        <div className="w-24 h-24 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 border border-rose-100 mx-auto mb-10">
                            <Trash2 size={40} />
                        </div>
                        <h3 className="text-3xl font-black text-slate-800 tracking-tighter italic mb-4">Â¿Revocar <span className="text-rose-600">Acceso?</span></h3>
                        <p className="text-slate-400 text-sm leading-relaxed mb-12">
                            EstÃ¡ a punto de desvincular a <span className="text-rose-600 font-bold">@{showDeleteConfirm.username}</span> de los servicios operativos. Esta acciÃ³n es terminal.
                        </p>

                        <div className="grid gap-4">
                            <button
                                onClick={handleDeleteUser} disabled={submitting}
                                className="h-20 bg-gradient-to-r from-rose-500 to-rose-600 text-white font-black text-[11px] uppercase tracking-[0.3em] rounded-[2rem] hover:from-rose-600 hover:to-rose-700 transition-all active:scale-95 shadow-lg shadow-rose-500/30"
                            >
                                {submitting ? 'Purgando...' : 'Confirmar Purgado'}
                            </button>
                            <button onClick={() => setShowDeleteConfirm(null)} className="h-14 text-slate-400 font-black text-[9px] uppercase tracking-widest hover:text-rose-500 transition-all">
                                Abortar OperaciÃ³n
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default UsuariosModulo;


