import { useAuth } from '../context/AuthContext';
import type { PermissionCode } from '../types/permisos';

/** Solo adapta la interfaz. Gates y Policies de Laravel siguen siendo la autoridad. */
export function usePermissions() {
    const { user } = useAuth();
    const permisos = new Set<PermissionCode>(user?.permissions ?? []);
    return {
        can: (...codigos: PermissionCode[]) => codigos.every(codigo => permisos.has(codigo)),
        canAny: (...codigos: PermissionCode[]) => codigos.some(codigo => permisos.has(codigo)),
    };
}
