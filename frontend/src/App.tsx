import { MotionConfig } from 'framer-motion';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './api/queryClient';
import { Toaster } from 'react-hot-toast';
import { Router } from './Router';
import ErrorBoundary from './components/ErrorBoundary';
import { ProveedorConfirmacion } from './components/ui';

/**
 * Configuración de React Query.
 *
 * Antes era `new QueryClient()` a secas, con todos los valores por defecto. El
 * más costoso de ellos es `staleTime: 0`: marca cada consulta como caducada en
 * cuanto llega, así que **cualquier remontaje de un componente vuelve a pedir los
 * mismos datos**. Y el Header actualiza su reloj cada segundo, lo que provoca
 * remontajes constantes.
 *
 * Medido en el dashboard, en reposo y sin tocar nada: **32 peticiones por
 * minuto**, con `/dashboard/metrics` repitiéndose 13 veces y `/productos` 11.
 * Datos que no cambian de un segundo a otro.
 *
 * Lo que sí necesita frescura la pide explícitamente con `refetchInterval`
 * —temporizadores, caja, checkout—, y eso sigue funcionando igual: el intervalo
 * es independiente de `staleTime`. Y las mutaciones invalidan sus consultas con
 * `invalidateQueries`, que fuerza la recarga sin importar este valor.
 */
function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        {/**
          * Quien pide menos movimiento tampoco lo recibe de Motion.
          *
          * El bloque `prefers-reduced-motion` de `index.css` lleva
          * `!important`, pero solo alcanza a `transition` y `animation` de
          * CSS: Motion escribe `transform` por su cuenta, fotograma a
          * fotograma, y se lo salta entero. Esto es lo único que lo apaga, y
          * va aquí arriba porque ya había seis pantallas animando sin
          * respetar la preferencia.
          */}
        <MotionConfig reducedMotion="user">
          {/**
            * Las confirmaciones de acciones peligrosas se piden desde aquí, no
            * al navegador. `window.confirm` no puede pedir el motivo que exige
            * la ficha de principios, y bloquea el hilo: mientras está abierto
            * no llega ni el refresco de cuentas ni el aviso de un temporizador
            * vencido. Ver `ui/DialogoConfirmacion`.
            */}
          <ProveedorConfirmacion>
            <Router />
          </ProveedorConfirmacion>
        </MotionConfig>
        {/**
          * Los avisos se tematizan con `var()` y no con un hook a propósito:
          * react-hot-toast escribe estos colores en la propiedad `style` del
          * DOM, donde `var()` sí resuelve, así que el aviso cambia de tema sin
          * que `App` tenga que suscribirse ni volver a renderizar.
          *
          * `secondary` es el color del icono DENTRO del círculo de color, por
          * eso es `on-accent`: en oscuro tiene que ser oscuro sobre verde claro.
          *
          * `print:hidden` porque un aviso abierto durante el `window.print()` de
          * `BoletaModal` se colaría en el papel del ticket.
          */}
        <Toaster
          position="top-right"
          gutter={8}
          containerClassName="print:hidden"
          toastOptions={{
            duration: 4000,
            style: {
              background: 'var(--color-sauna-elevated)',
              color: 'var(--color-sauna-ink)',
              border: '1px solid var(--color-sauna-border)',
              borderRadius: 'var(--radius-card)',
              boxShadow: 'var(--sauna-sombra-menu)',
              fontFamily: 'var(--font-sans)',
              fontSize: 'var(--text-sm)',
              fontWeight: 500,
              maxWidth: '22rem',
            },
            success: {
              iconTheme: {
                primary: 'var(--color-sauna-green)',
                secondary: 'var(--color-sauna-on-accent)',
              },
            },
            error: {
              iconTheme: {
                primary: 'var(--color-sauna-danger)',
                secondary: 'var(--color-sauna-on-accent)',
              },
            },
            loading: {
              iconTheme: {
                primary: 'var(--color-sauna-ink-muted)',
                secondary: 'var(--color-sauna-surface)',
              },
            },
          }}
        />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
