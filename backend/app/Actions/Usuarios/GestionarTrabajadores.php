<?php

namespace App\Actions\Usuarios;

use App\Authorization\AuditoriaPermisos;
use App\Authorization\BloqueoAdministrativo;
use App\Authorization\ConfirmarAccionCritica;
use App\Enums\RolUsuario;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class GestionarTrabajadores
{
    public function __construct(
        private BloqueoAdministrativo $bloqueo,
        private ConfirmarAccionCritica $confirmacion,
        private AsignarPermisos $permisos,
        private AuditoriaPermisos $auditoria,
    ) {}

    public function crear(User $actor, array $datos): User
    {
        return $this->bloqueo->ejecutar($actor, null, 'usuarios.crear', function (User $actual) use ($datos) {
            if ($datos['rol'] === RolUsuario::Administrador->value || !empty($datos['permisos'])) $this->confirmacion->verificar($actual, $datos['confirmacion_password'] ?? null);
            $usuario = User::create(array_intersect_key($datos, array_flip(['name', 'username', 'password', 'rol'])));
            $this->permisos->ejecutar($actual, $usuario, $datos['rol'] === RolUsuario::Administrador->value ? [] : ($datos['permisos'] ?? []));
            $this->auditoria->registrar($actual->id, $usuario->id, 'crear_usuario', null, $this->auditoria->estado($usuario), $datos['motivo'] ?? 'Alta de trabajador');
            return $usuario;
        });
    }

    public function actualizar(User $actor, int $id, array $datos): User
    {
        return $this->bloqueo->ejecutar($actor, $id, 'usuarios.editar', function (User $actual, User $usuario) use ($datos) {
            $antes = $this->auditoria->estado($usuario);
            $cambiaRol = isset($datos['rol']) && $datos['rol'] !== $usuario->rol;
            $cambiaUsuario = isset($datos['username']) && $datos['username'] !== $usuario->username;
            if ($cambiaRol) Gate::forUser($actual)->authorize('usuarios.cambiar_rol');
            if (isset($datos['password'])) Gate::forUser($actual)->authorize('usuarios.cambiar_password');
            if (array_key_exists('permisos', $datos)) Gate::forUser($actual)->authorize('usuarios.gestionar_permisos');
            if ($cambiaRol || $cambiaUsuario || isset($datos['password']) || array_key_exists('permisos', $datos)) $this->confirmacion->verificar($actual, $datos['confirmacion_password'] ?? null);
            if ($cambiaRol && $datos['rol'] !== RolUsuario::Administrador->value) $this->protegerUltimoAdministrador($usuario);
            $usuario->update(array_intersect_key($datos, array_flip(['name', 'username', 'password', 'rol'])));
            if (array_key_exists('permisos', $datos) || $cambiaRol) $this->permisos->ejecutar($actual, $usuario, $usuario->rol === RolUsuario::Administrador->value ? [] : ($datos['permisos'] ?? []));
            $this->auditoria->registrar($actual->id, $usuario->id, 'actualizar_usuario', $antes, $this->auditoria->estado($usuario), $datos['motivo'] ?? 'Actualización de trabajador');
            return $usuario;
        });
    }

    public function desactivar(User $actor, int $id, array $datos): void
    {
        $this->bloqueo->ejecutar($actor, $id, 'usuarios.desactivar', function (User $actual, User $usuario) use ($datos) {
            abort_if($actual->id === $usuario->id, 422, 'No puedes darte de baja a ti mismo.');
            $this->confirmacion->verificar($actual, $datos['confirmacion_password'] ?? null);
            $this->protegerUltimoAdministrador($usuario);
            $antes = $this->auditoria->estado($usuario);
            $usuario->delete();
            $this->auditoria->registrar($actual->id, $usuario->id, 'desactivar_usuario', $antes, $this->auditoria->estado($usuario), $datos['motivo'] ?? 'Baja de trabajador');
        });
    }

    public function reactivar(User $actor, int $id, array $datos): User
    {
        return $this->bloqueo->ejecutar($actor, $id, 'usuarios.reactivar', function (User $actual, User $usuario) use ($datos) {
            abort_unless($usuario->trashed(), 422, 'Este usuario ya está activo.');
            $this->confirmacion->verificar($actual, $datos['confirmacion_password'] ?? null);
            if (!array_key_exists('permisos', $datos)) throw ValidationException::withMessages(['permisos' => 'Revisa expresamente los permisos antes de reactivar.']);
            $antes = $this->auditoria->estado($usuario);
            $usuario->restore();
            $this->permisos->ejecutar($actual, $usuario, $usuario->rol === RolUsuario::Administrador->value ? [] : $datos['permisos']);
            $this->auditoria->registrar($actual->id, $usuario->id, 'reactivar_usuario', $antes, $this->auditoria->estado($usuario), $datos['motivo'] ?? 'Reactivación con permisos revisados');
            return $usuario;
        });
    }

    private function protegerUltimoAdministrador(User $usuario): void
    {
        if (!$usuario->trashed() && RolUsuario::normalizar($usuario->rol) === RolUsuario::Administrador
            && !User::whereKeyNot($usuario->id)->whereRaw("LOWER(TRIM(rol)) IN ('administrador', 'admin')")->exists()) {
            throw ValidationException::withMessages(['rol' => 'No se puede retirar al último Administrador activo.']);
        }
    }
}
