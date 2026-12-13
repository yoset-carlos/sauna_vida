export interface UserData {
    id: number;
    name: string;
    username: string;
    rol: string;
    /** Con fecha = dado de baja. El backend usa borrado suave para conservar el historial. */
    deleted_at?: string | null;
}

