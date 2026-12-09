import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios.config';
import { Button, Input } from '../ui';
import { useControlLlaves, useCatalogoLlaves, mensajeLlaves, type ConfigLlaves, type Pagina } from '../../hooks/useControlLlaves';
import toast from 'react-hot-toast';
export function ControlLlavesSettings() {
    const qc=useQueryClient();
    const q=useControlLlaves();
    const [draft,setDraft]=useState<ConfigLlaves|null>(null);
    const c=draft||q.data;
    const [codigo,setCodigo]=useState('');
    const [prefijo,setPrefijo]=useState('');
    const [desde,setDesde]=useState(1);
    const [hasta,setHasta]=useState(20);
    const [ceros,setCeros]=useState(2);
    const [preview,setPreview]=useState<string[]>([]);
    const [buscar,setBuscar]=useState('');
    const [page,setPage]=useState(1);
    const [historia,setHistoria]=useState<number|null>(null);
    const [histPage,setHistPage]=useState(1);
    const [nota,setNota]=useState('');
    const [usuario,setUsuario]=useState('');
    const [permisos,setPermisos]=useState<string[]>([]);
    const catalogo=useCatalogoLlaves(q.data?.modalidad==='NUMERACION',buscar,page);
    const history=useQuery<Pagina<{id:number;tipo:string;created_at:string;usuario_id:number;ingreso_id:number|null;observaciones:string;penalidad:string|null}>>({queryKey:['llaves','historial',historia,histPage], queryFn:async()=>(await api.get('/llaves/historial',{params:{llave_id:historia,page:histPage}})).data.data,enabled:historia!==null});
    const mutation=useMutation({mutationFn:async({url,payload}: {url:string;payload:unknown})=>(await api.post('/llaves/'+url,payload)).data.data,
        onSuccess:async(data,vars)=>{
            if(vars.url==='catalogo' && (vars.payload as {vista_previa?:boolean}).vista_previa) {setPreview(data.codigos);return;}
            if(vars.url==='config') setDraft(null);
            setPreview([]);
            await qc.invalidateQueries({queryKey:['llaves']});
            toast.success('Cambios guardados');
        },onError:e=>toast.error(mensajeLlaves(e))});
    const users=useQuery<{id:number;nombre_completo:string}[]>({queryKey:['admin','users','llaves'],queryFn:async()=>(await api.get('/admin/users')).data.data,enabled:q.data?.modalidad==='NUMERACION'});
    const range=()=>({desde,hasta,ceros,prefijo});
    if(q.isLoading) return <p role="status">Cargando control de llaves…</p>;
    if(!c) return <p role="alert">No se pudo consultar la configuración. <button type="button" onClick={()=>q.refetch()}>Reintentar</button></p>;
    return <section className="rounded-2xl border border-sauna-border bg-sauna-surface p-4 sm:p-6 space-y-5 text-sauna-ink">
        <h2 className="font-bold text-lg">Control de llaves y candados</h2>
        <label className="block space-y-2"><span>Modalidad de control</span><select className="w-full p-3 rounded-lg border border-sauna-border bg-sauna-control" value={c.modalidad} onChange={e=>setDraft({...c,modalidad:e.target.value as ConfigLlaves['modalidad']})}><option value="CANTIDAD">Por cantidad de candados</option><option value="NUMERACION">Por número de llave</option></select></label>
        <p className="text-sm text-sauna-ink-secondary">Para cambiar la modalidad, cierre las cuentas y resuelva las devoluciones pendientes. Los ingresos antiguos conservan su modalidad e historial.</p>
        <label className="flex gap-2 items-center"><input type="checkbox" checked={!!c.penalidad_activa} onChange={e=>setDraft({...c,penalidad_activa:e.target.checked})}/>Aplicar penalidad por pérdida de llave</label>
        {!!c.penalidad_activa && <Input id="penalidad-llave" label="Penalidad por llave (S/)" type="number" min="0.01" step="0.01" value={c.penalidad_importe||''} onChange={e=>setDraft({...c,penalidad_importe:e.target.value})}/>}
        <Button type="button" disabled={!draft||mutation.isPending} onClick={()=>mutation.mutate({url:'config',payload:c})}>Guardar control de llaves</Button>
        {q.data?.modalidad==='NUMERACION' && <div className="space-y-5 border-t border-sauna-border pt-5">
            <h3 className="font-bold">Administración de llaves</h3>
            <div className="flex flex-wrap items-end gap-2"><div className="flex-1"><Input id="codigo-nueva-llave" label="Código individual" value={codigo} maxLength={32} onChange={e=>setCodigo(e.target.value)} placeholder="A-01"/></div><Button type="button" disabled={mutation.isPending||!codigo.trim()} onClick={()=>mutation.mutate({url:'catalogo',payload:{codigo}})}>Registrar llave</Button></div>
            <details><summary className="cursor-pointer font-semibold">Generar llaves por rango</summary><div className="space-y-3 mt-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3"><Input id="prefijo-llaves" label="Prefijo" value={prefijo} onChange={e=>{setPrefijo(e.target.value);setPreview([]);}}/><Input id="desde-llaves" label="Desde" type="number" min="0" value={desde} onChange={e=>{setDesde(Number(e.target.value));setPreview([]);}}/><Input id="hasta-llaves" label="Hasta" type="number" min="0" value={hasta} onChange={e=>{setHasta(Number(e.target.value));setPreview([]);}}/><Input id="ceros-llaves" label="Dígitos mínimos" type="number" min="1" max="8" value={ceros} onChange={e=>{setCeros(Number(e.target.value));setPreview([]);}}/></div>
                <p className="text-sm">Hasta 500 llaves por operación. Si existe un código repetido, no se registra ninguna.</p>
                <Button type="button" variant="secondary" disabled={mutation.isPending} onClick={()=>mutation.mutate({url:'catalogo',payload:{...range(),vista_previa:true}})}>Ver códigos antes de crear</Button>
                {preview.length>0 && <div className="space-y-2"><p className="text-sm break-words max-h-32 overflow-auto">{preview.join(', ')}</p><Button type="button" disabled={mutation.isPending} onClick={()=>mutation.mutate({url:'catalogo',payload:range()})}>Crear {preview.length} llaves</Button></div>}
            </div></details>
            <Input id="buscar-catalogo-llaves" label="Buscar código" value={buscar} onChange={e=>{setBuscar(e.target.value);setPage(1);}}/>
            <Input id="nota-estado-llave" label="Motivo para mantenimiento, desactivación o recuperación" value={nota} onChange={e=>setNota(e.target.value)} maxLength={2000}/>
            <ul className="space-y-2">{catalogo.data?.data.map(l=><li key={l.id} className="flex flex-wrap items-center gap-2 border border-sauna-border rounded-xl p-3"><strong>{l.codigo}</strong><span className="text-xs flex-1">{l.disponibilidad}</span><Button type="button" variant="secondary" onClick={()=>{setHistoria(l.id);setHistPage(1);}}>Historial {l.codigo}</Button><select aria-label={'Estado de '+l.codigo} className="bg-sauna-control rounded-lg p-2 border border-sauna-border" value={l.estado_operativo} disabled={mutation.isPending||l.disponibilidad==='OCUPADA'||!nota.trim()} onChange={e=>mutation.mutate({url:'estado',payload:{llave_id:l.id,estado_operativo:e.target.value,observaciones:nota}})}><option value="ACTIVA">Activa / recuperada</option><option value="MANTENIMIENTO">Mantenimiento</option><option value="DESACTIVADA">Desactivada</option>{l.estado_operativo==='PERDIDA'&&<option value="PERDIDA">Perdida</option>}</select></li>)}</ul>
            {catalogo.isError && <p role="alert">No se pudo cargar el catálogo.</p>}
            <div className="flex gap-3 items-center"><Button type="button" variant="secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span>{page} / {catalogo.data?.last_page||1}</span><Button type="button" variant="secondary" disabled={page>=(catalogo.data?.last_page||1)} onClick={()=>setPage(p=>p+1)}>Siguiente</Button></div>
            {historia!==null && <section className="space-y-2" aria-label="Historial de llave"><h4 className="font-bold">Historial de asignaciones y operaciones</h4>{history.data?.data.map(e=><p className="text-sm border-b border-sauna-border py-2" key={e.id}>{e.created_at} · {e.tipo} · Cuenta {e.ingreso_id||'—'} · Trabajador {e.usuario_id} · {e.observaciones}{e.penalidad && ' · S/ '+e.penalidad}</p>)}{history.isError&&<p role="alert">No se pudo consultar el historial.</p>}<div className="flex gap-2"><Button type="button" variant="secondary" disabled={histPage===1} onClick={()=>setHistPage(p=>p-1)}>Anterior historial</Button><Button type="button" variant="secondary" disabled={histPage>=(history.data?.last_page||1)} onClick={()=>setHistPage(p=>p+1)}>Siguiente historial</Button><Button type="button" variant="secondary" onClick={()=>setHistoria(null)}>Cerrar historial</Button></div></section>}
            <details><summary className="cursor-pointer font-semibold">Permisos especiales de trabajadores</summary><div className="space-y-3 mt-3"><label className="block space-y-2"><span>Trabajador</span><select className="w-full p-3 border border-sauna-border bg-sauna-control rounded-lg" value={usuario} onChange={async e=>{const id=e.target.value;setUsuario(id);setPermisos([]);if(id){try{setPermisos((await api.get('/llaves/permisos',{params:{usuario_id:id}})).data.data);}catch(err){toast.error(mensajeLlaves(err));}}}}><option value="">Seleccione un trabajador</option>{users.data?.map(u=><option key={u.id} value={u.id}>{u.nombre_completo}</option>)}</select></label><p className="text-sm">Guardar sustituye todos sus permisos especiales de llaves. El administrador conserva acceso completo.</p>{['PERDIDA','RECUPERACION','HISTORIAL'].map(p=><label key={p} className="flex gap-2"><input type="checkbox" checked={permisos.includes(p)} onChange={e=>setPermisos(e.target.checked?[...permisos,p]:permisos.filter(x=>x!==p))}/>{p}</label>)}<Button type="button" disabled={mutation.isPending||!usuario} onClick={()=>mutation.mutate({url:'permisos',payload:{usuario_id:Number(usuario),permisos}})}>Guardar permisos del trabajador</Button></div></details>
        </div>}
    </section>;
}
