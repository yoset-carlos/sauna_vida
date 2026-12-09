import { useQuery } from '@tanstack/react-query';
import api from '../api/axios.config';
export type ModalidadLlaves = 'CANTIDAD' | 'NUMERACION';
export interface ConfigLlaves { modalidad: ModalidadLlaves; version: number; penalidad_activa: boolean; penalidad_importe: string | null; permisos: string[] }
export interface Llave { id: number; codigo: string; estado_operativo: string; disponibilidad: string; ingreso_id: number | null }
export interface AsignacionLlave { id: number; llave_id: number; codigo: string; resuelta_at: string | null; resolucion: string | null }
export interface Pagina<T> { data: T[]; current_page: number; last_page: number; total: number }
export const mensajeLlaves = (e: unknown): string => (e as { response?: {data?: {error?: {message?: string}}}})?.response?.data?.error?.message || 'No se pudo completar la operación';
export const nuevaOperacion = () => globalThis.crypto?.randomUUID?.() || 'llave-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
export function useControlLlaves() {
    return useQuery<ConfigLlaves>({queryKey: ['llaves', 'config'], queryFn: async () => (await api.get('/llaves/config')).data.data, staleTime: 30_000});
}
export function useCatalogoLlaves(enabled: boolean, buscar: string, page: number) {
    return useQuery<Pagina<Llave>>({queryKey: ['llaves', 'catalogo', buscar, page], queryFn: async () => (await api.get('/llaves/catalogo', {params:{buscar, page}})).data.data, enabled, staleTime: 4000, refetchInterval: enabled ? 5000 : false});
}
