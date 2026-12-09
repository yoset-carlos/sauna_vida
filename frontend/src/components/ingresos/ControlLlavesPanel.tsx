import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios.config';
import toast from 'react-hot-toast';
import { Button, Input } from '../ui';
import { SelectorLlaves } from './SelectorLlaves';
import { useControlLlaves, nuevaOperacion, mensajeLlaves, type AsignacionLlave } from '../../hooks/useControlLlaves';
export function ControlLlavesPanel({ingreso,onFinalizada}: {onFinalizada?:()=>void; ingreso: {id: number; estado: string; modalidad_llaves?: string; llaves_entregadas: number; llaves_devueltas: number; llaves_asignadas?: AsignacionLlave[]}}) {
    const qc=useQueryClient();
    const {data:config}=useControlLlaves();
    const [entregar,setEntregar]=useState(false);
    const [ids,setIds]=useState<number[]>([]);
    const [seleccion,setSeleccion]=useState<number[]>([]);
    const [cantidad,setCantidad]=useState(1);
    const [nota,setNota]=useState('');
    const operation=useRef<{hash:string; id:string}|null>(null);
    const numerada=ingreso.modalidad_llaves==='NUMERACION';
    const pendientes=(ingreso.llaves_asignadas||[]).filter(a=>!a.resuelta_at);
    const mutate=useMutation({mutationFn: async (tipo: 'entregar'|'devolver'|'perdida')=>{
        const payload={ingreso_id:ingreso.id, llave_ids:tipo==='entregar'?ids:[], asignacion_ids:tipo!=='entregar'?seleccion:[], cantidad: numerada?0:cantidad, observaciones:nota};
        const hash=JSON.stringify([tipo,payload]);
        if(operation.current?.hash!==hash) operation.current={hash,id:nuevaOperacion()};
        return (await api.post('/llaves/'+tipo,{...payload,operacion_id:operation.current.id})).data.data;
    },onSuccess: async data=>{
        operation.current=null; setIds([]);setSeleccion([]);setNota('');setEntregar(false);
        await Promise.all([qc.invalidateQueries({queryKey:['activos']}),qc.invalidateQueries({queryKey:['llaves','catalogo']})]);
        if(data.estado==='FINALIZADO') onFinalizada?.();
        toast.success(data.cobro_bloqueado ? 'Pérdida registrada. El cargo posterior al cobro requiere revisión administrativa.' : 'Control de llaves actualizado');
    },onError:e=>toast.error(mensajeLlaves(e))});
    return <section className="space-y-3 rounded-xl border border-sauna-border bg-sauna-control/50 p-3 text-sauna-ink">
        <h3 className="font-bold">Control de llaves y candados</h3>
        {numerada ? <div className="flex flex-wrap gap-2">{pendientes.length===0 && <p>Sin llaves pendientes.</p>}{pendientes.map(a=><label className="p-2 rounded-lg border border-sauna-border flex gap-2" key={a.id}><input type="checkbox" checked={seleccion.includes(a.id)} onChange={e=>setSeleccion(e.target.checked?[...seleccion,a.id]:seleccion.filter(id=>id!==a.id))}/><span>{a.codigo}</span></label>)}</div> : <p>{Math.max(0,ingreso.llaves_entregadas-ingreso.llaves_devueltas)} candados pendientes</p>}
        {numerada && (ingreso.llaves_asignadas||[]).some(a=>a.resuelta_at) && <details><summary className="cursor-pointer text-sm">Entregas y devoluciones de esta visita</summary><ul className="text-sm mt-2 space-y-1">{ingreso.llaves_asignadas?.map(a=><li key={a.id}>{a.codigo} · {a.resolucion || 'PENDIENTE'}</li>)}</ul></details>}
        {!numerada && <Input id={'cantidad-candados-'+ingreso.id} label="Cantidad a entregar o devolver" type="number" min="1" max="10000" value={cantidad} onChange={e=>setCantidad(Number(e.target.value))}/>}
        <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" disabled={mutate.isPending || (numerada ? !seleccion.length : ingreso.llaves_entregadas<=ingreso.llaves_devueltas)} onClick={()=>mutate.mutate('devolver')}>Devolver seleccionadas</Button>
            {ingreso.estado!=='PENDIENTE_DEVOLUCION' && <Button type="button" variant="secondary" onClick={()=>setEntregar(v=>!v)}>{entregar?'Cancelar entrega':'Entregar más llaves'}</Button>}
        </div>
        {entregar && <div className="space-y-3">{numerada && <SelectorLlaves value={ids} onChange={setIds} focusId={'adicional-'+ingreso.id}/>}<Button type="button" disabled={mutate.isPending || (numerada&&!ids.length)} onClick={()=>mutate.mutate('entregar')}>Confirmar entrega</Button></div>}
        {numerada && config?.permisos.includes('PERDIDA') && <details><summary className="cursor-pointer text-sm">Registrar pérdida</summary><div className="space-y-2 mt-2"><p className="text-sm">Seleccione una llave y describa lo ocurrido. {config.penalidad_activa ? 'Penalidad configurada: S/ '+config.penalidad_importe : 'Sin penalidad.'} Si ya se cobró la visita, se registra la incidencia sin modificar el comprobante.</p><Input id={'perdida-'+ingreso.id} label="Observaciones de la pérdida" maxLength={2000} value={nota} onChange={e=>setNota(e.target.value)}/><Button type="button" variant="secondary" disabled={mutate.isPending || seleccion.length!==1 || !nota.trim()} onClick={()=>mutate.mutate('perdida')}>Confirmar pérdida de la llave seleccionada</Button></div></details>}
    </section>;
}
