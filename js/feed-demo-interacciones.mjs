// Reutiliza las publicaciones y conversaciones demo registradas en Core.
// No crea otra identidad ni copia comentarios a cuentas reales.
const claveValida=v=>/^demo-post-demo-(?:0[1-9]|1[0-9]|2[0-4])(?:-(?:0[2-9]|[1-9][0-9]))?$/.test(v||'');
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v||'');
const registros=new WeakMap();
const acciones={feed_toggle_me_gusta:'like',feed_comentar:'comentar',feed_comentarios:'comentarios',feed_comentario_eliminar:'eliminar',feed_comentario_restaurar:'restaurar'};
async function publicacion(db,item,uid){
 if(!claveValida(item.demo_clave))throw {code:'22023',message:'Publicación demo no disponible.'};
 let entrada=registros.get(db);
 if(!entrada||entrada.uid!==uid){
  entrada={uid};registros.set(db,entrada);
  entrada.listo=(async()=>{
   const r=await db.schema('core').from('demo_feed_publicaciones_dev').select('id,clave');
   if(r.error)throw {...r.error,status:r.status ?? r.error.status};
   return new Map((r.data||[]).filter(p=>claveValida(p.clave)&&uuid(p.id)).map(p=>[p.clave,p.id]));
  })().catch(error=>{if(registros.get(db)===entrada)registros.delete(db);throw error;});
 }
 const id=(await entrada.listo).get(item.demo_clave);
 if(!id)throw {code:'42501',message:'Publicación demo no disponible.'};
 return id;
}
export async function estadoDemo(db,item,uid){
 const id=await publicacion(db,item,uid);
 const r=await db.schema('core').rpc('demo_feed_interaccion_dev',{p_publicacion_id:id,p_accion:'estado'});
 if(r.error)throw {...r.error,status:r.status ?? r.error.status};return r.data;
}
export function clienteDemo(db,item,getUid){return {async rpc(nombre,p={}){
 try{
  if(!Object.hasOwn(acciones,nombre))throw {code:'22023'};
  const uid=getUid()||null,id=await publicacion(db,item,uid);
  if(uid!==(getUid()||null))throw {code:'42501'};
  return await db.schema('core').rpc('demo_feed_interaccion_dev',{
   p_publicacion_id:id,p_accion:acciones[nombre],
   ...(nombre==='feed_toggle_me_gusta'?{p_activo:p.p_activo}:{}),
   ...(nombre==='feed_comentar'?{p_contenido:p.p_contenido}:{}),
   ...(['feed_comentario_eliminar','feed_comentario_restaurar'].includes(nombre)?{p_comentario_id:p.p_comentario_id}:{})
  });
 }catch(error){return {data:null,error};}
}};}
