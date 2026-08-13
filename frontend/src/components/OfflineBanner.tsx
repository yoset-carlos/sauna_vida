import React from 'react';
import { useOffline } from '../hooks/useOffline';
import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
    const isOffline = useOffline();

    if (!isOffline) return null;

    return (
        <div className="bg-amber-600 text-white px-4 py-2.5 text-center text-xs font-black uppercase tracking-widest animate-pulse flex items-center justify-center gap-2 shadow-md z-50 sticky top-0">
            <WifiOff size={16} className="shrink-0" />
            <span>⚠️ Modo Contingencia Activado (Sin Conexión a Internet - Operando Localmente)</span>
        </div>
    );
}
