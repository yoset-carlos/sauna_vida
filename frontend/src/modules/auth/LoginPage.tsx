import React, { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { User, Lock, Loader2, ChevronLeft, ChevronRight, Droplets, Flame, Heart } from 'lucide-react';

const promoSlides = [
    {
        image: '/images/promo/sauna1.png',
        title: 'Relájate en Nuestro Sauna',
        subtitle: 'Cabinas de vapor premium con aromaterapia natural',
        icon: Flame,
        accent: 'from-amber-500 to-orange-600',
    },
    {
        image: '/images/promo/sauna2.png',
        title: 'Espacios de Bienestar',
        subtitle: 'Piscinas temperadas y zonas de relajación total',
        icon: Droplets,
        accent: 'from-cyan-500 to-blue-600',
    },
    {
        image: '/images/promo/sauna3.png',
        title: 'Terapias Restauradoras',
        subtitle: 'Masajes con piedras calientes y tratamientos exclusivos',
        icon: Heart,
        accent: 'from-rose-500 to-pink-600',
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
            setError(err.response?.data?.message || 'Error al iniciar sesión');
        } finally {
            setLoading(false);
        }
    };

    const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % promoSlides.length);
    const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + promoSlides.length) % promoSlides.length);

    const slide = promoSlides[currentSlide];
    const SlideIcon = slide.icon;

    return (
        <div className="min-h-screen flex bg-slate-50">
            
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
                            alt={s.title}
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
                        <div className="space-y-3 max-w-lg">
                            <h2 className="text-4xl xl:text-5xl font-black text-white tracking-tight leading-tight transition-all duration-500">
                                {slide.title}
                            </h2>
                            <p className="text-white/60 text-lg font-medium leading-relaxed">
                                {slide.subtitle}
                            </p>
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
            <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
                <div className="w-full max-w-md space-y-10">
                    
                    {/* Brand with Logo */}
                    <div className="text-center lg:text-left space-y-5">
                        <img src="/images/logo.png" alt="Sauna Vida y Salud" className="w-40 h-40 object-contain mx-auto lg:mx-0" />
                        <p className="text-slate-400 text-sm font-medium">
                            Ingrese sus credenciales para acceder al panel de control
                        </p>
                    </div>

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Usuario</label>
                            <div className="relative">
                                <User className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300" size={20} />
                                <input
                                    type="text"
                                    placeholder="Ingrese su usuario"
                                    className="w-full h-16 bg-white border border-slate-200 rounded-2xl pl-14 pr-6 text-slate-800 font-bold focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all placeholder:text-slate-300"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Contraseña</label>
                            <div className="relative">
                                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-300" size={20} />
                                <input
                                    type="password"
                                    placeholder="Ingrese su contraseña"
                                    className="w-full h-16 bg-white border border-slate-200 rounded-2xl pl-14 pr-6 text-slate-800 font-bold focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all placeholder:text-slate-300"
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
                            className="w-full h-16 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-sm uppercase tracking-widest rounded-2xl shadow-lg shadow-amber-500/30 transition-all active:scale-[0.97] disabled:opacity-60 flex items-center justify-center gap-3"
                        >
                            {loading ? (
                                <Loader2 className="w-6 h-6 animate-spin" />
                            ) : (
                                'Iniciar Sesión'
                            )}
                        </button>
                    </form>

                    {/* Footer */}
                    <p className="text-center text-slate-300 text-xs font-medium">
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
