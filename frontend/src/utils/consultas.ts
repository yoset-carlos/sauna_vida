import { QueryClient } from '@tanstack/react-query';

// Caché exclusivo de la sesión en memoria; nunca se persiste en el navegador.
export const consultas = new QueryClient({
    defaultOptions: {
        queries: { retry: false, gcTime: 300_000, staleTime: 0, refetchOnWindowFocus: false },
        mutations: { retry: false },
    },
});
