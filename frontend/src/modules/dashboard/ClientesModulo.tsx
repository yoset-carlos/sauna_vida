import React, { useState } from 'react';
import { Search, Plus, TrendingUp, History } from 'lucide-react';
import VisitasActivas from './VisitasActivas';
import VisitasFinalizadas from './VisitasFinalizadas';
import useDebounce from '../../hooks/useDebounce';

interface ClientesModuloProps {
    onNuevoIngreso?: () => void;
}

const ClientesModulo = ({ onNuevoIngreso }: ClientesModuloProps) => {
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearchTerm = useDebounce(searchTerm, 500);
    const [activeTab, setActiveTab] = useState<'activas' | 'finalizadas'>('activas');

    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500 min-h-screen bg-[#f1f5f3] -m-8 p-8">
            {/* Professional Header */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-6 border-b border-emerald-200">
                <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">Base de Datos de Clientes</span>
                    </div>
                    <div>
                        <h1 className="text-4xl lg:text-5xl font-black text-emerald-950 tracking-tight leading-none">
                            Directorio de <span className="text-emerald-500 italic">Socios.</span>
                        </h1>
                        <p className="mt-4 text-emerald-800/70 text-sm max-w-xl leading-relaxed font-medium">
                            Gestión centralizada de perfiles, historial de consumo y fidelización del ecosistema Sauna Vida.
                        </p>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-center w-full lg:w-auto">
                    <div className="relative group w-full sm:w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-400 group-focus-within:text-emerald-600 transition-all" size={18} />
                        <input 
                            type="text" 
                            placeholder="Buscar por DNI o Nombre..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-14 bg-white border border-emerald-200 rounded-2xl pl-12 pr-6 text-emerald-900 text-sm font-bold focus:outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-200/20 transition-all placeholder:text-gray-400"
                        />
                    </div>
                    {onNuevoIngreso && (
                        <button
                            onClick={onNuevoIngreso}
                            className="w-full sm:w-auto h-14 px-8 rounded-2xl bg-emerald-600 text-white font-black text-[11px] uppercase tracking-widest hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-sm active:scale-95 whitespace-nowrap"
                        >
                            <Plus size={16} />
                            Ingreso Rápido
                        </button>
                    )}
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex overflow-x-auto custom-scrollbar bg-emerald-50/50 p-2 rounded-[2rem] border border-emerald-100 w-full max-w-full md:w-max gap-1.5 shrink-0">
                {[
                    { id: 'activas', label: 'Cuentas Activas', icon: <TrendingUp size={20} /> },
                    { id: 'finalizadas', label: 'Visitas Recientes', icon: <History size={20} /> }
                ].map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`flex items-center gap-3 px-8 sm:px-10 py-4 rounded-2xl text-sm font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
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

            {/* Dynamic Content Sections */}
            <div className="min-h-[400px]">
                {activeTab === 'activas' && <VisitasActivas searchTerm={debouncedSearchTerm} />}
                {activeTab === 'finalizadas' && <VisitasFinalizadas searchTerm={debouncedSearchTerm} />}
            </div>
        </div>
    );
};

export default ClientesModulo;

