import { useState } from 'react';
import {
    CheckCircle2,
    Edit2,
    Key,
    Loader2,
    LogOut,
    RotateCcw,
    Search,
    Shield,
    ShieldCheck,
    UserCheck,
    UserPlus,
    Users,
    UserX,
    X,
} from 'lucide-react';
import { Boton, BotonIcono, Campo, Insignia, Tabs, Tarjeta, TONOS, cx } from '../../ui';
import { useUsuarios } from '../usuarios/useUsuarios';
import { DialogosUsuario } from '../usuarios/DialogosUsuario';
import { PermisosUsuarioModal } from '../usuarios/PermisosUsuarioModal';

const inicialesDe = (nombre: string) => {
    const partes = (nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
};

const UsuariosModulo = () => {
    const gestion = useUsuarios();
    const {
        setShowCreateModal,
        setShowPasswordModal,
        setShowDeleteConfirm,
        setPasswordData,
        submitting,
        error,
        setError,
        success,
        setSuccess,
        setSesionPorCerrar,
        usuarioActual,
        users,
        filteredUsers,
        activos,
        hayModal,
        loading,
        setLoading,
        errorCarga,
        searchTerm,
        setSearchTerm,
        fetchUsers,
        openEditModal,
        handleRestoreUser,
        usuarioPermisos,
        setUsuarioPermisos,
    } = gestion;

    const [estadoFiltro, setEstadoFiltro] = useState<'todos' | 'activos' | 'inactivos'>('todos');

    const administradores = users.filter((u) => !u.deleted_at && ['Administrador', 'Admin'].includes(u.rol)).length;
    const recepcionistas = users.filter((u) => !u.deleted_at && !['Administrador', 'Admin'].includes(u.rol)).length;
    const inactivos = users.length - activos;

    const usuariosVisibles = filteredUsers.filter((u) => {
        if (estadoFiltro === 'activos') return !u.deleted_at;
        if (estadoFiltro === 'inactivos') return !!u.deleted_at;
        return true;
    });

    const tarjetas = [
        {
            etiqueta: 'Equipo registrado',
            valor: String(users.length),
            nota: `${inactivos} sin acceso`,
            icono: <Users size={20} />,
            fondo: 'from-sky-50',
            borde: 'hover:border-sky-300',
            chip: 'bg-sky-100 text-sky-700',
            texto: 'text-sky-800',
            sombra: 'hover:shadow-sky-900/10',
        },
        {
            etiqueta: 'Con acceso activo',
            valor: String(activos),
            nota: 'Pueden iniciar sesión',
            icono: <UserCheck size={20} />,
            fondo: 'from-emerald-50',
            borde: 'hover:border-emerald-300',
            chip: 'bg-emerald-100 text-emerald-700',
            texto: 'text-emerald-800',
            sombra: 'hover:shadow-emerald-900/10',
        },
        {
            etiqueta: 'Administradores',
            valor: String(administradores),
            nota: 'Control total del sistema',
            icono: <Shield size={20} />,
            fondo: 'from-violet-50',
            borde: 'hover:border-violet-300',
            chip: 'bg-violet-100 text-violet-700',
            texto: 'text-violet-800',
            sombra: 'hover:shadow-violet-900/10',
        },
        {
            etiqueta: 'Recepción',
            valor: String(recepcionistas),
            nota: 'Permisos delegables',
            icono: <ShieldCheck size={20} />,
            fondo: 'from-amber-50',
            borde: 'hover:border-amber-300',
            chip: 'bg-amber-100 text-amber-700',
            texto: 'text-amber-800',
            sombra: 'hover:shadow-amber-900/10',
        },
    ];

    const avisoError = error && (
        <p role="alert" className={cx('rounded-xl border p-3 text-sm', TONOS.eliminar.insignia)}>
            {error}
        </p>
    );

    return (
        <div className="w-full min-w-0 space-y-6 animate-fade-in pb-8">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-emerald-950 flex items-center gap-3">
                        <Users className="text-emerald-600" size={30} />
                        Usuarios y permisos
                    </h1>
                    <p className="mt-1 text-sm font-medium text-gray-500">
                        Administra el acceso del equipo y delega permisos con seguridad. El historial de cada trabajador se conserva.
                    </p>
                </div>
                <Boton
                    icono={<UserPlus size={18} aria-hidden="true" />}
                    onClick={() => {
                        setError('');
                        setSuccess('');
                        setShowCreateModal(true);
                    }}
                >
                    Nuevo usuario
                </Boton>
            </header>

            {success && (
                <div role="status" className={cx('flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm animate-fade-in', TONOS.crear.insignia)}>
                    <CheckCircle2 size={18} aria-hidden="true" className="shrink-0" />
                    <span className="flex-1 normal-case tracking-normal font-medium">{success}</span>
                    <BotonIcono titulo="Cerrar aviso" tono="crear" icono={<X size={16} />} onClick={() => setSuccess('')} />
                </div>
            )}
            {!hayModal && avisoError}

            {/* Resumen del equipo */}
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                {tarjetas.map((t, i) => (
                    <div
                        key={t.etiqueta}
                        style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'backwards' }}
                        className={cx(
                            'group animate-slide-up rounded-2xl border border-gray-100 bg-gradient-to-br to-white p-5 shadow-sm cursor-default',
                            'transition-all duration-300 hover:-translate-y-1 hover:shadow-xl',
                            t.fondo,
                            t.borde,
                            t.sombra,
                        )}
                    >
                        <div className="mb-3 flex items-center gap-3">
                            <div className={cx('flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6', t.chip)}>
                                {t.icono}
                            </div>
                            <p className="text-sm font-bold text-gray-600">{t.etiqueta}</p>
                        </div>
                        <p className={cx('text-2xl font-black tracking-tight tabular-nums', t.texto)}>{t.valor}</p>
                        <p className="mt-1 text-xs font-medium text-gray-500">{t.nota}</p>
                    </div>
                ))}
            </div>

            <Tarjeta sinRelleno clase="!rounded-3xl">
                <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="w-full lg:max-w-sm">
                        <Campo
                            id="buscar-usuarios"
                            aria-label="Buscar usuarios"
                            type="search"
                            icono={<Search size={18} aria-hidden="true" />}
                            placeholder="Buscar por nombre o usuario"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Tabs
                            pestanas={[
                                { id: 'todos', etiqueta: 'Todos', conteo: filteredUsers.length },
                                { id: 'activos', etiqueta: 'Activos', conteo: filteredUsers.filter((u) => !u.deleted_at).length, tono: 'crear' },
                                { id: 'inactivos', etiqueta: 'Sin acceso', conteo: filteredUsers.filter((u) => !!u.deleted_at).length, tono: 'neutro' },
                            ]}
                            activa={estadoFiltro}
                            onCambiar={setEstadoFiltro}
                        />
                    </div>
                </div>

                <div
                    aria-hidden="true"
                    className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_130px_252px] items-center gap-4 border-y border-emerald-100 bg-emerald-50/40 px-6 py-3 text-xs font-bold uppercase tracking-wider text-gray-500 lg:grid"
                >
                    <span>Trabajador</span>
                    <span>Rol</span>
                    <span>Estado</span>
                    <span className="text-right">Acciones</span>
                </div>

                {loading ? (
                    <div role="status" className="flex items-center justify-center gap-3 px-6 py-16 text-sm text-gray-500">
                        <Loader2 size={20} className="animate-spin text-emerald-600" aria-hidden="true" />
                        Cargando usuarios…
                    </div>
                ) : errorCarga ? (
                    <div role="alert" className="space-y-4 p-8 text-center">
                        <p className="text-sm text-gray-500">{errorCarga}</p>
                        <Boton
                            tono="neutro"
                            variante="suave"
                            icono={<RotateCcw size={16} />}
                            onClick={() => {
                                setLoading(true);
                                void fetchUsers();
                            }}
                        >
                            Volver a intentar
                        </Boton>
                    </div>
                ) : usuariosVisibles.length ? (
                    <ul aria-label="Lista de usuarios" className="divide-y divide-emerald-100/70">
                        {usuariosVisibles.map((u, i) => {
                            const esAdmin = ['Administrador', 'Admin'].includes(u.rol);
                            const desactivado = !!u.deleted_at;
                            return (
                                <li
                                    key={u.id}
                                    style={{ animationDelay: `${Math.min(i, 10) * 35}ms`, animationFillMode: 'backwards' }}
                                    className="group animate-slide-up grid grid-cols-1 items-center gap-3 px-4 py-4 transition-colors hover:bg-emerald-50/40 sm:px-5 md:grid-cols-[minmax(0,1fr)_252px] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_130px_252px] lg:gap-4 lg:px-6 lg:py-3.5"
                                >
                                    <div className="flex min-w-0 items-center gap-3.5">
                                        <div
                                            aria-hidden="true"
                                            className={cx(
                                                'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border text-sm font-black transition-transform duration-300 group-hover:scale-105',
                                                desactivado
                                                    ? 'border-gray-200 bg-gray-100 text-gray-500'
                                                    : esAdmin
                                                        ? 'border-violet-200 bg-violet-100 text-violet-700'
                                                        : 'border-emerald-200 bg-emerald-100 text-emerald-700',
                                            )}
                                        >
                                            {inicialesDe(u.name)}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h2 className="min-w-0 truncate text-sm font-bold leading-6 text-emerald-950">
                                                    {u.name}
                                                </h2>
                                                {u.id === usuarioActual?.id && (
                                                    <Insignia tono="stock" tamano="sm" clase="shrink-0 normal-case tracking-normal">
                                                        Tú
                                                    </Insignia>
                                                )}
                                            </div>
                                            <p className="truncate text-xs font-semibold text-gray-500">@{u.username}</p>
                                            <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">
                                                <Insignia
                                                    tono={esAdmin ? 'historial' : 'stock'}
                                                    tamano="sm"
                                                    clase="normal-case tracking-normal"
                                                >
                                                    {u.rol}
                                                </Insignia>
                                                <Insignia
                                                    punto
                                                    tono={desactivado ? 'neutro' : 'crear'}
                                                    tamano="sm"
                                                    clase="normal-case tracking-normal"
                                                >
                                                    {desactivado ? 'Sin acceso' : 'Activo'}
                                                </Insignia>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="hidden lg:block">
                                        <Insignia
                                            tono={esAdmin ? 'historial' : 'stock'}
                                            clase="normal-case tracking-normal"
                                        >
                                            {u.rol}
                                        </Insignia>
                                    </div>

                                    <div className="hidden lg:block">
                                        <Insignia
                                            punto
                                            tono={desactivado ? 'neutro' : 'crear'}
                                            clase="normal-case tracking-normal"
                                        >
                                            {desactivado ? 'Sin acceso' : 'Activo'}
                                        </Insignia>
                                    </div>

                                    <div
                                        role="group"
                                        aria-label={`Acciones de ${u.name}`}
                                        className="grid grid-cols-5 items-center gap-2 justify-self-start md:justify-self-end"
                                    >
                                        <BotonIcono
                                            titulo={`Editar a ${u.name}`}
                                            tono="editar"
                                            clase="!h-11 !w-11 shrink-0"
                                            icono={<Edit2 size={17} aria-hidden="true" />}
                                            disabled={submitting || desactivado}
                                            onClick={() => openEditModal(u)}
                                        />
                                        <BotonIcono
                                            titulo={`Cambiar contraseña de ${u.name}`}
                                            tono="neutro"
                                            clase="!h-11 !w-11 shrink-0"
                                            icono={<Key size={17} aria-hidden="true" />}
                                            disabled={submitting || desactivado}
                                            onClick={() => {
                                                setError('');
                                                setSuccess('');
                                                setPasswordData({ password: '', password_confirmation: '' });
                                                setShowPasswordModal(u);
                                            }}
                                        />
                                        <BotonIcono
                                            titulo={`Permisos de ${u.name}`}
                                            tono="historial"
                                            clase="!h-11 !w-11 shrink-0"
                                            icono={<ShieldCheck size={17} aria-hidden="true" />}
                                            disabled={submitting}
                                            onClick={() => setUsuarioPermisos({ usuario: u, modo: 'permisos' })}
                                        />
                                        {!desactivado ? (
                                            <BotonIcono
                                                titulo={`Cerrar sesión de ${u.name}`}
                                                tono="stock"
                                                clase="!h-11 !w-11 shrink-0"
                                                icono={<LogOut size={17} aria-hidden="true" />}
                                                disabled={submitting}
                                                onClick={() => {
                                                    setError('');
                                                    setSesionPorCerrar(u);
                                                }}
                                            />
                                        ) : (
                                            <span aria-hidden="true" />
                                        )}
                                        {desactivado ? (
                                            <BotonIcono
                                                titulo={`Reactivar a ${u.name}`}
                                                tono="crear"
                                                clase="!h-11 !w-11 shrink-0"
                                                icono={<RotateCcw size={17} aria-hidden="true" />}
                                                disabled={submitting}
                                                onClick={() => handleRestoreUser(u)}
                                            />
                                        ) : u.id !== usuarioActual?.id ? (
                                            <BotonIcono
                                                titulo={`Desactivar a ${u.name}`}
                                                tono="eliminar"
                                                clase="!h-11 !w-11 shrink-0"
                                                icono={<UserX size={17} aria-hidden="true" />}
                                                disabled={submitting}
                                                onClick={() => {
                                                    setError('');
                                                    setShowDeleteConfirm(u);
                                                }}
                                            />
                                        ) : (
                                            <span aria-hidden="true" />
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <div className="px-6 py-16 text-center">
                        <Search size={24} className="mx-auto mb-3 text-gray-400" aria-hidden="true" />
                        <h2 className="text-base font-semibold text-emerald-950">
                            {searchTerm || estadoFiltro !== 'todos'
                                ? 'No encontramos coincidencias'
                                : 'Todavía no hay usuarios'}
                        </h2>
                        <p className="mt-1 text-sm text-gray-500">
                            {searchTerm || estadoFiltro !== 'todos'
                                ? 'Prueba con otro nombre, usuario o filtro.'
                                : 'Agrega un usuario para darle acceso al sistema.'}
                        </p>
                        {(searchTerm || estadoFiltro !== 'todos') && (
                            <Boton
                                tono="neutro"
                                variante="fantasma"
                                clase="mt-4"
                                onClick={() => {
                                    setSearchTerm('');
                                    setEstadoFiltro('todos');
                                }}
                            >
                                Limpiar filtros
                            </Boton>
                        )}
                    </div>
                )}
            </Tarjeta>

            <p className="text-xs leading-relaxed text-gray-500">
                Cerrar sesión exige volver a ingresar. Desactivar quita el acceso hasta que reactives al usuario.
            </p>

            <DialogosUsuario gestion={gestion} />
            {usuarioPermisos && (
                <PermisosUsuarioModal
                    usuario={usuarioPermisos.usuario}
                    modo={usuarioPermisos.modo}
                    onCerrar={() => setUsuarioPermisos(null)}
                    onExito={() => {
                        setUsuarioPermisos(null);
                        setSuccess('Acceso actualizado. El trabajador debe volver a ingresar.');
                        void fetchUsers();
                    }}
                />
            )}
        </div>
    );
};

export default UsuariosModulo;
