import type { ReactNode } from 'react';
import { usePermissions } from '../hooks/usePermissions';
import type { PermissionCode } from '../types/permisos';

/** Visibilidad de la función; el backend autoriza cada solicitud por separado. */
export function Permitir({ permiso, children, cualquiera = false }: { permiso: PermissionCode | PermissionCode[]; children: ReactNode; cualquiera?: boolean }) {
    const { can, canAny } = usePermissions();
    return (cualquiera ? canAny : can)(...(Array.isArray(permiso) ? permiso : [permiso])) ? <>{children}</> : null;
}
