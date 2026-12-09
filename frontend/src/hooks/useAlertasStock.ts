import { useQuery } from '@tanstack/react-query';
import api from '../api/axios.config';
import { useAuthStore } from '../store/useAuthStore';
import { esCocina } from '../components/layout/navegacion';

export function useAlertasStock() {
    const { user, currentRole } = useAuthStore();
    return useQuery({
        queryKey: ['low-stock-alerts', user?.id],
        queryFn: async ({ signal }) => (await api.get('/productos/alertas', { signal })).data.data as Array<{ id: number; nombre: string; stock: number; stock_minimo: number }>,
        enabled: !!user && !esCocina(currentRole?.nombre),
        refetchInterval: 60000,
    });
}
