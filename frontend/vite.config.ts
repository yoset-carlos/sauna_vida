import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        host: true
    },
    build: {
        rollupOptions: {
            output: {
                // Solo se agrupa a mano lo que SI se usa en el arranque (React y gsap): asi
                // conservan su hash entre despliegues y el navegador los reutiliza, que aqui
                // el ZIP se sube a mano y la conexion es mala.
                //
                // recharts y jspdf NO van aqui a proposito: solo los usan ReportesModulo y
                // ActaCierreModal, que se cargan con lazy(), y Rollup ya los separa en chunks
                // asincronos. Al listarlos como chunk manual, Vite les agrega un
                // <link rel="modulepreload"> en index.html y volverian a bajarse en el login.
                manualChunks: {
                    vendor: ['react', 'react-dom', 'react-router-dom'],
                    gsap: ['gsap', '@gsap/react'],
                }
            }
        }
    }
})
