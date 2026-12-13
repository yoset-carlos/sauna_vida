import React, { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { User, Lock, Loader2, ChevronLeft, ChevronRight, BarChart3, Boxes, MonitorSmartphone } from 'lucide-react';
import SplitText from '../../components/SplitText';

const promoSlides = [
    {
        image: '/images/promo/sauna1.png',
        eyebrow: 'Gestión integral',
        title: 'Control total de tu negocio',
        subtitle: 'Ventas, caja e inventario conectados en un solo sistema.',
        icon: BarChart3,
        accent: 'from-amber-500 to-amber-600',
    },
    {
        image: '/images/promo/sauna2.png',
        eyebrow: 'Inventario inteligente',
        title: 'Tu stock, siempre bajo control',
        subtitle: 'Consulta existencias, movimientos y alertas para tomar mejores decisiones.',
        icon: Boxes,
        accent: 'from-emerald-500 to-emerald-700',
    },
    {
        image: '/images/promo/sauna3.png',
        eyebrow: 'Tecnología que acompaña',
        title: 'Una plataforma para crecer',
        subtitle: 'Opera tu negocio desde cualquier dispositivo con información clara y oportuna.',
        icon: MonitorSmartphone,
        accent: 'from-rose-500 to-rose-700',
    },
];

const LoginPage: React.FC = () => {
    const [username, setUsername] = useState<string>('');
    const [password, setPassword] = useState<string>('');
    const [error, setError] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);
    const [currentSlide, setCurrentSlide] = useState(0);
    const { login } = useAuth();
    const navigate = useNavigate();

    // Auto-advance carousel
    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentSlide((prev) => (prev + 1) % promoSlides.length);
        }, 5000);
        return () => clearInterval(timer);
    }, []);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await login(username, password);
            navigate('/dashboard');
        } catch (err: any) {
            const estado = err.response?.status;
            setError(estado === 419 ? 'La verificación de acceso venció. Vuelve a intentarlo.'
                : !err.response ? 'No se confirmó el acceso con el servidor. Comprueba tu conexión.'
                : estado >= 500 ? 'El servidor no pudo completar el acceso. Vuelve a intentarlo.'
                : err.response?.data?.errors?.username?.[0] || err.response?.data?.message || 'No se pudo iniciar sesión.');
        } finally {
            setLoading(false);
        }
    };

    const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % promoSlides.length);
    const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + promoSlides.length) % promoSlides.length);

    const slide = promoSlides[currentSlide];
    const SlideIcon = slide.icon;

    return (
        <div className="isolate flex h-dvh overflow-hidden bg-white antialiased">
            
            {/* ═══════ LEFT: CAROUSEL ═══════ */}
            <div className="hidden lg:flex lg:w-[55%] xl:w-[60%] relative overflow-hidden">
                {/* Background Image with Transition */}
                {promoSlides.map((s, i) => (
                    <div
                        key={i}
                        className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
                        style={{ opacity: i === currentSlide ? 1 : 0 }}
                    >
                        <img
                            src={s.image}
                            alt=""
                            className="w-full h-full object-cover"
                        />
                    </div>
                ))}

                {/* Gradient Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent to-black/20" />

                {/* Content Overlay */}
                <div className="relative z-10 flex flex-col justify-between h-full p-10 xl:p-14">
                    {/* Top Badge */}
                    <div className="flex items-center gap-3">
                        <img src="/images/logo.png" alt="Sauna Vida y Salud" className="w-16 h-16 rounded-2xl object-contain bg-white/90 p-1 shadow-lg" />
                        <div>
                            <p className="text-white/90 text-sm font-bold tracking-wide">Sauna Vida y Salud</p>
                            <p className="text-white/50 text-[10px] font-bold uppercase tracking-widest">Centro de Bienestar</p>
                        </div>
                    </div>

                    {/* Bottom Content */}
                    <div className="space-y-8">
                        {/* Text */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-amber-300">
                                <SlideIcon className="size-4 shrink-0" aria-hidden="true" />
                                <p className="font-mono text-xs font-semibold uppercase tracking-widest">{slide.eyebrow}</p>
                            </div>
                            <h2 className="max-w-[30ch] text-4xl xl:text-5xl font-semibold text-white tracking-tight text-balance transition-all duration-500">
                                {slide.title}
                            </h2>
                            <p className="max-w-[48ch] text-base text-white/70 text-pretty">
                                {slide.subtitle}
                            </p>
                            {/* Firma animada — se re-dispara con cada slide */}
                            <div className="overflow-hidden pt-1">
                                <SplitText
                                    text="Desarrollado por MYN Systems"
                                    animationKey={currentSlide}
                                    tag="p"
                                    className="text-[23px] font-bold uppercase tracking-[0.15em] text-amber-400/90 drop-shadow-[0_0_10px_rgba(251,191,36,0.4)]"
                                    delay={45}
                                    duration={0.6}
                                    ease="power3.out"
                                    splitType="chars"
                                    from={{ opacity: 0, y: 14 }}
                                    to={{ opacity: 1, y: 0 }}
                                    textAlign="left"
                                />
                            </div>
                        </div>

                        {/* Navigation Controls */}
                        <div className="flex items-center gap-6">
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={prevSlide}
                                    className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/70 hover:bg-white/20 hover:text-white transition-all active:scale-90"
                                >
                                    <ChevronLeft size={20} />
                                </button>
                                <button
                                    onClick={nextSlide}
                                    className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/70 hover:bg-white/20 hover:text-white transition-all active:scale-90"
                                >
                                    <ChevronRight size={20} />
                                </button>
                            </div>

                            {/* Dots */}
                            <div className="flex items-center gap-2">
                                {promoSlides.map((_, i) => (
                                    <button
                                        key={i}
                                        onClick={() => setCurrentSlide(i)}
                                        className={`h-2 rounded-full transition-all duration-500 ${
                                            i === currentSlide
                                                ? 'w-8 bg-white'
                                                : 'w-2 bg-white/30 hover:bg-white/50'
                                        }`}
                                    />
                                ))}
                            </div>

                            <span className="text-white/30 text-sm font-bold ml-auto">
                                {String(currentSlide + 1).padStart(2, '0')} / {String(promoSlides.length).padStart(2, '0')}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* ═══════ RIGHT: LOGIN FORM ═══════ */}
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-4 sm:p-6 lg:p-12 [@media(min-width:1024px)_and_(max-height:650px)]:items-start [@media(min-width:1024px)_and_(max-height:900px)]:p-6">
                <div className="w-full max-w-md space-y-4 sm:space-y-8 lg:space-y-10 [@media(min-width:1024px)_and_(max-height:900px)]:space-y-5">
                    
                    {/* Brand with Logo */}
                    <div className="space-y-2 text-center sm:space-y-3 lg:space-y-5 lg:text-left [@media(min-width:1024px)_and_(max-height:900px)]:space-y-2">
                        <img src="/images/logo.png" alt="Sauna Vida y Salud" className="mx-auto size-24 object-contain sm:size-32 lg:mx-0 lg:size-40 [@media(min-width:1024px)_and_(max-height:900px)]:size-32" />
                        {/* Título limpio — el protagonismo de marca queda en el carrusel */}
                        <div className="space-y-1">
                            <h1 className="text-2xl font-semibold tracking-tight text-gray-900 text-balance sm:text-3xl [@media(min-width:1024px)_and_(max-height:900px)]:text-2xl">
                                Iniciar sesión
                            </h1>
                            <p className="text-sm font-medium text-gray-400 text-pretty">
                                Ingresa tus credenciales para acceder al panel de control.
                            </p>
                        </div>
                    </div>

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-5 [@media(min-width:1024px)_and_(max-height:900px)]:space-y-3">
                        <div className="space-y-1.5 sm:space-y-2">
                            <label htmlFor="username" className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Usuario</label>
                            <div className="relative">
                                <User className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                                <input
                                    type="text"
                                    id="username"
                                    name="username"
                                    placeholder="Ingrese su usuario"
                                    className="w-full h-12 sm:h-16 bg-white border border-gray-200 rounded-2xl pl-14 pr-6 text-gray-800 font-bold focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all placeholder:text-gray-400 [@media(min-width:1024px)_and_(max-height:900px)]:h-12"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5 sm:space-y-2">
                            <label htmlFor="password" className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Contraseña</label>
                            <div className="relative">
                                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                                <input
                                    type="password"
                                    id="password"
                                    name="password"
                                    placeholder="Ingrese su contraseña"
                                    className="w-full h-12 sm:h-16 bg-white border border-gray-200 rounded-2xl pl-14 pr-6 text-gray-800 font-bold focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all placeholder:text-gray-400 [@media(min-width:1024px)_and_(max-height:900px)]:h-12"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        {error && (
                            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 animate-in slide-in-from-top-5">
                                <div className="w-2 h-2 bg-rose-500 rounded-full shrink-0" />
                                <p className="text-rose-600 text-sm font-bold">{error}</p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 sm:h-16 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-black text-sm uppercase tracking-widest rounded-2xl shadow-lg shadow-emerald-600/30 transition-all active:scale-[0.97] disabled:opacity-60 flex items-center justify-center gap-3 [@media(min-width:1024px)_and_(max-height:900px)]:h-12"
                        >
                            {loading ? (
                                <Loader2 className="w-6 h-6 animate-spin" />
                            ) : (
                                'Iniciar Sesión'
                            )}
                        </button>

                    </form>

                    {/* Footer */}
                    <p className="mx-auto w-4/5 border-t border-gray-900/5 pt-3 text-center text-xs font-medium text-gray-500 sm:pt-6 [@media(min-width:1024px)_and_(max-height:900px)]:pt-3">
                        &copy; 2026 Sauna Vida y Salud. Todos los derechos reservados.
                    </p>
                </div>
            </div>

            {/* Mobile: Background image for small screens */}
            <div className="lg:hidden fixed inset-0 -z-10">
                <img src={promoSlides[0].image} alt="Sauna" className="w-full h-full object-cover opacity-5" />
            </div>
        </div>
    );
};

export default LoginPage;
