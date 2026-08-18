/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                // Identidad del sistema. El tema es claro: fondo verde muy suave,
                // superficies blancas y texto verde oscuro. La escala emerald de
                // Tailwind es la marca (ya son ~870 usos en la app), y estos alias
                // existen para nombrar los roles sin memorizar el número de tono.
                superficie: {
                    DEFAULT: '#ffffff',   // tarjetas, paneles de modal, tablas
                    suave: '#f0fdf4',     // fondo de la app (emerald-50)
                    tenue: '#ecfdf5',     // cabeceras de tabla, contenedores de tabs
                },
                borde: {
                    DEFAULT: '#d1fae5',   // emerald-100
                    fuerte: '#a7f3d0',    // emerald-200
                },
            },
            fontFamily: {
                // Inter se carga por <link> en index.html. Registrarla aquí evita
                // el style={{fontFamily}} inline que traía DashboardPage.
                sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
            },
            zIndex: {
                // Escala con nombre: antes había 14 valores manuales sueltos
                // (z-50, z-[120], z-[350], z-[2000], z-[9999]...) y el orden de
                // apilamiento de los modales dependía de acertar el número.
                panel: '100',      // paneles fijos dentro de una pantalla
                modal: '200',      // modal normal
                modalAlto: '300',  // modal abierto desde otro modal
                alerta: '400',     // avisos que deben tapar cualquier modal
            },
            animation: {
                'fade-in': 'fadeIn 0.5s ease-out',
                'slide-up': 'slideUp 0.4s ease-out',
                'zoom-in': 'zoomIn 0.2s ease-out',
            },
            keyframes: {
                fadeIn: {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
                slideUp: {
                    '0%': { transform: 'translateY(10px)', opacity: '0' },
                    '100%': { transform: 'translateY(0)', opacity: '1' },
                },
                zoomIn: {
                    '0%': { transform: 'scale(0.95)', opacity: '0' },
                    '100%': { transform: 'scale(1)', opacity: '1' },
                },
            }
        },
    },
    plugins: [],
}
