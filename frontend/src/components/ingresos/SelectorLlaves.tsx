import { useEffect, useRef, useState } from 'react';
import { useCatalogoLlaves } from '../../hooks/useControlLlaves';
import { Button, Input } from '../ui';
export function SelectorLlaves({value, onChange, focusId}: {value: number[]; onChange: (ids: number[])=>void; focusId?: string}) {
    const [texto, setTexto] = useState('');
    const [buscar, setBuscar] = useState('');
    const [page, setPage] = useState(1);
    const names = useRef(new Map<number,string>());
    useEffect(()=>{const timer=setTimeout(()=>{setBuscar(texto); setPage(1);},200); return ()=>clearTimeout(timer);},[texto]);
    const q=useCatalogoLlaves(true,buscar,page);
    q.data?.data.forEach(l=>names.current.set(l.id,l.codigo));
    return <fieldset className="space-y-3 min-w-0">
        <legend className="text-sm font-bold text-sauna-ink">Llaves numeradas</legend>
        <Input id={focusId || 'buscar-llave'} label="Buscar código de llave" value={texto} onChange={e=>setTexto(e.target.value)} placeholder="05, A-01, VIP-01…" autoComplete="off" />
        <p className="text-xs text-sauna-ink-secondary" aria-live="polite">{value.length ? 'Seleccionadas: ' + value.map(id=>names.current.get(id)||id).join(', ') : 'Sin llaves. Puede registrar al cliente así.'}</p>
        <div className="flex flex-wrap gap-2 max-h-48 overflow-auto">
            {q.data?.data.map(l=><label key={l.id} className="rounded-lg border border-sauna-border p-2 text-sm flex items-center gap-2 text-sauna-ink">
                <input type="checkbox" checked={value.includes(l.id)} disabled={l.disponibilidad!=='DISPONIBLE' && !value.includes(l.id)} onChange={e=>onChange(e.target.checked?[...value,l.id]:value.filter(id=>id!==l.id))} />
                <span>{l.codigo} <small className="block text-sauna-ink-secondary">{l.disponibilidad}</small></span>
            </label>)}
        </div>
        {q.isLoading && <p role="status">Cargando llaves…</p>}
        {q.isError && <p role="alert">No se pudo consultar las llaves. <button type="button" onClick={()=>q.refetch()}>Reintentar</button></p>}
        {q.data?.total===0 && <p>No hay llaves con ese código.</p>}
        {(q.data?.last_page||1)>1 && <div className="flex items-center gap-3"><Button type="button" variant="secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>{page} / {q.data?.last_page}</span><Button type="button" variant="secondary" disabled={page===(q.data?.last_page||1)} onClick={()=>setPage(p=>p+1)}>Siguiente</Button></div>}
    </fieldset>;
}
