import React, { useState } from 'react';
import { Search, Plus, TrendingUp, History, Columns } from 'lucide-react';
import VisitasActivas from './VisitasActivas';
import VisitasFinalizadas from './VisitasFinalizadas';
import useDebounce from '../../hooks/useDebounce';
import useLocalStorageState from '../../hooks/useLocalStorageState';
import { useCaja } from '../../context/CajaContext';

interface ClientesModuloProps {
    onNuevoIngreso?: () => void;
}

const OPCIONES_COLUMNAS = [2, 3, 4];

const ClientesModulo = ({ onNuevoIngreso }: ClientesModuloProps) => {
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearchTerm = useDebounce(searchTerm, 500);
    const [activeTab, setActiveTab] = useState<'activas' | 'finalizadas'>('activas');
    const [columnas, setColumnas] = useLocalStorageState<number>('saunavida_pref_columnas_clientes', 4);
    // Ambos conteos los mantiene CajaContext, no hace falta pedirlos de nuevo.
    const { visitasActivasCount, cuentasActivasCount } = useCaja();

    return (
        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Cabecera compacta: el titulo identifica la pantalla y las acciones van a la
                derecha en la misma linea, para que las tarjetas entren sin scroll. */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-emerald-200">
                <h1 className="text-3xl lg:text-4xl font-black text-emerald-950 tracking-tight leading-none">
                    Directorio de <span className="text-emerald-500 italic">Socios.</span>
                </h1>

                <div className="flex flex-col sm:flex-row gap-3 items-center w-full lg:w-auto">
                    <div className="relative group w-full sm:w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-400 group-focus-within:text-emerald-600 transition-all" size={18} />
                        <input
                            type="text"
                            placeholder="Buscar por DNI o Nombre..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-12 bg-white border border-emerald-200 rounded-2xl pl-12 pr-6 text-emerald-900 text-sm font-bold focus:outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 transition-all placeholder:text-gray-400"
                        />
                    </div>
                    {onNuevoIngreso && (
                        <button
                            onClick={onNuevoIngreso}
                            className="w-full sm:w-auto h-12 px-8 rounded-2xl bg-emerald-600 text-white font-black text-[11px] uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-sm active:scale-95 whitespace-nowrap"
                        >
                            <Plus size={16} />
                            Ingreso Rápido
                        </button>
                    )}
                </div>
            </div>

            {/* Navigation Tabs + selector de columnas */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex overflow-x-auto custom-scrollbar bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100 max-w-full md:w-max gap-1.5 shrink-0">
                    {[
                        { id: 'activas', label: 'Cuentas Activas', icon: <TrendingUp size={20} /> },
                        { id: 'finalizadas', label: 'Visitas Recientes', icon: <History size={20} /> }
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`flex items-center gap-3 px-6 sm:px-8 py-3 rounded-2xl text-sm font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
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

                    {/* Cuántas tarjetas por fila. Se recuerda entre sesiones. */}
                    <div className="hidden md:flex items-center gap-1.5 bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100 shrink-0">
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
                </div>
            </div>

            {/* Dynamic Content Sections */}
            <div className="min-h-[400px]">
                {activeTab === 'activas' && <VisitasActivas searchTerm={debouncedSearchTerm} columnas={columnas} />}
                {activeTab === 'finalizadas' && <VisitasFinalizadas searchTerm={debouncedSearchTerm} columnas={columnas} />}
            </div>
        </div>
    );
};

export default ClientesModulo;

