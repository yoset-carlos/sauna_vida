import React, { useState, useRef, useEffect } from 'react';
import { Search, Plus, TrendingUp, History, Columns, X } from 'lucide-react';
import VisitasActivas from './VisitasActivas';
import VisitasFinalizadas from './VisitasFinalizadas';
import useDebounce from '../../hooks/useDebounce';
import useLocalStorageState from '../../hooks/useLocalStorageState';
import { useCaja } from '../../context/CajaContext';
import { usePermissions } from '../../hooks/usePermissions';

interface ClientesModuloProps {
    onNuevoIngreso?: () => void;
    /** Contador: cada incremento (F6) vuelve a enfocar el buscador. */
    focoBuscador?: number;
}

const OPCIONES_COLUMNAS = [2, 3, 4];

const ClientesModulo = ({ onNuevoIngreso, focoBuscador }: ClientesModuloProps) => {
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearchTerm = useDebounce(searchTerm, 500);
    const [activeTab, setActiveTab] = useState<'activas' | 'finalizadas'>('activas');
    const [columnas, setColumnas] = useLocalStorageState<number>('saunavida_pref_columnas_clientes', 4);
    // Ambos conteos los mantiene CajaContext, no hace falta pedirlos de nuevo.
    const { visitasActivasCount, cuentasActivasCount } = useCaja();
    const { can } = usePermissions();

    const inputRef = useRef<HTMLInputElement>(null);

    // Corre al montar (entrar a Clientes por el menu o por F6) y en cada F6 estando ya aqui.
    // El cajero llega escribiendo el numero de llave, sin pasar por el mouse. En pantallas
    // tactiles no se enfoca: levantaria el teclado virtual tapando las tarjetas.
    useEffect(() => {
        setActiveTab('activas');
        if (window.matchMedia?.('(pointer: coarse)').matches) return;
        inputRef.current?.focus();
        inputRef.current?.select();
    }, [focoBuscador]);

    // Enter no puede esperar al debounce de 500 ms: se aplica el termino tal cual y el
    // debounce lo alcanza despues, momento en el que `terminoForzado` vuelve a null.
    const [terminoForzado, setTerminoForzado] = useState<string | null>(null);
    const termino = terminoForzado ?? debouncedSearchTerm;
    const [cobroSignal, setCobroSignal] = useState(0);

    useEffect(() => {
        if (terminoForzado !== null && debouncedSearchTerm === terminoForzado) setTerminoForzado(null);
    }, [debouncedSearchTerm, terminoForzado]);

    const handleBuscadorKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Escape') { setSearchTerm(''); return; }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        // React agrupa ambos estados: la lista ya esta filtrada cuando llega la senal de cobro.
        setTerminoForzado(searchTerm);
        setCobroSignal(n => n + 1);
    };

    return (
        <div className="space-y-3 animate-slide-up">
            {/* Cabecera compacta: el titulo identifica la pantalla y las acciones van a la
                derecha en la misma linea, para que las tarjetas entren sin scroll. */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-emerald-200">
                <h1 className="text-3xl lg:text-4xl font-black text-emerald-950 tracking-tight leading-none">
                    Directorio de <span className="text-emerald-500 italic">Socios.</span>
                </h1>

                <div className="flex flex-col sm:flex-row gap-3 items-center w-full lg:w-auto">
                    <div className="relative group w-full sm:w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-500 group-focus-within:text-emerald-600 transition-all pointer-events-none" size={18} />
                        <input
                            ref={inputRef}
                            type="text"
                            placeholder="Buscar por nombre o N.° de llave..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyDown={handleBuscadorKeyDown}
                            className="w-full h-11 bg-white border-2 border-emerald-200 rounded-2xl pl-11 pr-24 text-emerald-950 text-sm font-bold focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 transition-all placeholder:text-gray-400 shadow-sm"
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchTerm('');
                                        inputRef.current?.focus();
                                    }}
                                    aria-label="Limpiar búsqueda"
                                    className="w-6 h-6 rounded-lg bg-gray-100 hover:bg-rose-50 text-gray-500 hover:text-rose-600 flex items-center justify-center transition-colors"
                                >
                                    <X size={13} strokeWidth={2.5} />
                                </button>
                            )}
                            {/* Con una sola coincidencia en Cuentas Activas, Enter abre el cobro directamente. */}
                            {searchTerm && activeTab === 'activas' && (
                                <kbd className="pointer-events-none text-[9px] font-black uppercase bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5 text-emerald-700">
                                    Enter
                                </kbd>
                            )}
                        </div>
                    </div>
                    {onNuevoIngreso && can('visitas.registrar') && (
                        <button
                            onClick={onNuevoIngreso}
                            className="w-full sm:w-auto h-11 px-7 rounded-2xl bg-emerald-600 text-white font-black text-[11px] uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-emerald-600/15 active:scale-95 whitespace-nowrap"
                        >
                            <Plus size={16} />
                            Ingreso Rápido
                        </button>
                    )}
                </div>
            </div>

            {/* Navigation Tabs + selector de columnas */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex overflow-x-auto custom-scrollbar bg-emerald-50/50 p-1.5 rounded-[2rem] border border-emerald-100 max-w-full md:w-max gap-1.5 shrink-0">
                    {[
                        { id: 'activas', label: 'Cuentas Activas', icon: <TrendingUp size={20} />, visible: true },
                        { id: 'finalizadas', label: 'Visitas Recientes', icon: <History size={20} />, visible: can('clientes.ver_historial') }
                    ].filter(t => t.visible).map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`flex items-center gap-3 px-6 sm:px-8 py-2.5 rounded-2xl text-sm font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
                                activeTab === tab.id
                                ? 'bg-emerald-600 text-white shadow-md'
                                : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100'
                            }`}
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-3">
                    {/* Monitoreo en tiempo real: vive aqui en vez de ocupar una franja propia.
                        Se muestran los dos numeros porque no son el mismo dato: las cuentas
                        coinciden con las tarjetas de abajo y las personas son el aforo real. */}
                    {activeTab === 'activas' && (
                        <div className="flex items-center gap-2 px-4 py-2.5 rounded-[2rem] bg-emerald-50/50 border border-emerald-100 shrink-0">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-[10px] font-black text-emerald-700 uppercase tracking-widest whitespace-nowrap">
                                {cuentasActivasCount} Cuentas / {visitasActivasCount} Personas
                            </span>
                        </div>
                    )}

                    {/* Cuántas tarjetas por fila (solo aplica a Cuentas Activas). Se recuerda entre sesiones. */}
                    {activeTab === 'activas' && (
                        <div className="hidden md:flex items-center gap-1.5 bg-emerald-50/50 p-1.5 rounded-[2rem] border border-emerald-100 shrink-0">
                            <Columns size={18} className="text-emerald-600 ml-2" />
                            <span className="text-[10px] font-black text-emerald-700 uppercase tracking-widest mr-1">Columnas</span>
                            {OPCIONES_COLUMNAS.map((opcion) => (
                                <button
                                    key={opcion}
                                    onClick={() => setColumnas(opcion)}
                                    aria-label={`Ver en ${opcion} columnas`}
                                    aria-pressed={columnas === opcion}
                                    className={`w-9 h-9 flex items-center justify-center rounded-2xl text-sm font-black transition-all ${
                                        columnas === opcion
                                        ? 'bg-emerald-600 text-white shadow-md'
                                        : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100'
                                    }`}
                                >
                                    {opcion}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Sin piso fijo: un min-h obligaba a 400 px aunque las tarjetas midieran menos,
                y esos pixeles muertos eran los que forzaban el scroll con una sola fila. */}
            <div>
                {activeTab === 'activas' && <VisitasActivas searchTerm={termino} columnas={columnas} cobroSignal={cobroSignal} />}
                {activeTab === 'finalizadas' && can('clientes.ver_historial') && <VisitasFinalizadas searchTerm={termino} />}
            </div>
        </div>
    );
};

export default ClientesModulo;

