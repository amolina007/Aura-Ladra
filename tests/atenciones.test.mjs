import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {PGlite} from '@electric-sql/pglite';
import * as M from '../js/atenciones-modelo.mjs';
import {fechaLocal} from '../js/inicio-modelo.mjs';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const source=await readFile(new URL('../js/atenciones.js',import.meta.url),'utf8');
const migration=await readFile(new URL('../supabase/migrations/20261203133956_ladra_resenas_atenciones_privadas.sql',import.meta.url),'utf8');
const data={fecha:'2026-11-30',tipo:'veterinaria',centro:'Centro de prueba',profesional:'Profesional de prueba',valoracion:4,resena:'Buena atención.\nVolvería.'};
const pet={clase:'animal',ref_id:'pet-1',nombre:'Mascota de prueba',propio:true};
const record=(overrides={})=>({id:'moment-1',tipo:'cuidado',fecha:data.fecha,texto:M.serializarAtencion(data),visibilidad:'privado',participantes:[{animal_id:'pet-1'}],...overrides});
test('atenciones conserva campos, acentos y reseñas multilínea sin confundirse con cuidados diarios',()=>{
 const parsed=M.leerAtencion(record());assert.equal(parsed.profesional,data.profesional);assert.equal(parsed.centro,data.centro);assert.equal(parsed.resena,data.resena);
 assert.equal(M.leerAtencion(record({visibilidad:'compartido'})),null);assert.equal(M.leerAtencion(record({texto:'Cuidado: Comida\nEstado: completado'})),null);
 assert.ok(M.validarAtencion({...data,fecha:'2026-02-30'}));assert.ok(M.validarAtencion({...data,valoracion:6}));assert.ok(M.validarAtencion({...data,centro:'Centro\nProfesional: otra persona'}));
 const maximum=M.serializarAtencion({...data,centro:'a'.repeat(80),profesional:'b'.repeat(80),resena:'c'.repeat(300)});assert.ok(maximum.length<=600);
 const optional=M.leerAtencion(record({texto:M.serializarAtencion({...data,profesional:'',valoracion:null,resena:''}).trimEnd()}));assert.equal(optional.profesional,'');assert.equal(optional.valoracion,null);assert.equal(optional.resena,'');
 assert.equal(M.mascotasDelHistorial({integrantes:[pet,{...pet,ref_id:'memoria',memoria:true},{...pet,ref_id:'ajena',propio:false}]}).length,2);
});
async function setup({rows=[],loseResponse=false,failRead=false,guest=false}={}){
 const dom=new JSDOM(html,{url:'https://dev.convergenciaaura.cl/ladra/#inicio',runScripts:'outside-only'}),w=dom.window;
 w.atencionesModelo=M;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const stored=structuredClone(rows),reviews=[],calls=[],reads=[];let callback,session=guest?null:{user:{id:'owner-1'}};
 const db={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{callback=cb;}},rpc:async(name,args)=>{
  calls.push({name,args});if(name==='mi_arbol')return {data:{integrantes:[pet,{...pet,ref_id:'pet-2',nombre:'Otra mascota'}]}};
  if(name==='arbol_registrar_momento'){const m=record({id:'moment-'+(stored.length+1),fecha:args.p_fecha,texto:args.p_texto,participantes:[{animal_id:args.p_participantes[0].id}]});stored.unshift(m);if(loseResponse){loseResponse=false;return {error:{message:'Respuesta perdida'}};}return {data:m.id};}
  if(name==='arbol_editar_momento'){Object.assign(stored.find(r=>r.id===args.p_id),{fecha:args.p_fecha,texto:args.p_texto});return {data:null};}
  if(name==='publicar_resena_atencion'){let r=reviews.find(r=>r.momento_id===args.p_momento_id);if(!r){r={id:'review-1',momento_id:args.p_momento_id};reviews.push(r);}Object.assign(r,{publicada:args.p_publicar,servicio_id:args.p_servicio_id});return {data:r.id};}
  if(name==='listar_resenas_servicios')return {data:reviews.filter(r=>r.publicada).map(r=>({id:r.id,...M.leerAtencion(stored.find(m=>m.id===r.momento_id)),comentario:M.leerAtencion(stored.find(m=>m.id===r.momento_id)).resena}))};
  throw Error(name);
 }};
 db.from=table=>{
  const q={table,filters:{}};const execute=async()=>{reads.push(structuredClone(q));if(table==='momentos'){if(failRead)return {error:{message:'Sin conexión'}};return {data:structuredClone(stored.slice(q.start||0,(q.end??199)+1))};}if(table==='resenas_atenciones')return {data:structuredClone(reviews)};if(table==='servicios')return {data:[{id:'service-1',titulo:'Consulta veterinaria',prestador:'Centro de prueba'}]};throw Error(table);};
  const chain={select:()=>chain,eq:(key,value)=>{q.filters[key]=value;return chain;},like:()=>chain,order:()=>chain,range:(start,end)=>{q.start=start;q.end=end;return execute();},then:(resolve,reject)=>execute().then(resolve,reject)};return chain;
 };
 w.auraLadraDb=db;await w.eval(source.replace("import('./atenciones-modelo.mjs?v=1')",'Promise.resolve(window.atencionesModelo)'));
 const $=s=>w.document.querySelector(s),flush=()=>new Promise(r=>setTimeout(r,15)),click=async selector=>{$(selector).click();await flush();};
 return {w,$,calls,reads,stored,reviews,flush,click,open:async()=>{await w.auraLadraAtenciones.abrir('pet-1');},changeSession:id=>{session=id?{user:{id}}:null;callback('SIGNED_OUT',session);},close:()=>w.close()};
}
function fill(t){const f=t.$('[data-atenciones-form]');for(const [key,value] of Object.entries(data))f.elements[key].value=value;return f;}
const submit=async(t,f)=>{f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();};
test('guarda atención privada, edita la misma y mantiene aisladas las mascotas',async()=>{
 const t=await setup();try{await t.open();await t.click('[data-atenciones-new]');await submit(t,fill(t));
  assert.equal(t.stored.length,1);assert.equal(t.calls.find(c=>c.name==='arbol_registrar_momento').args.p_visibilidad,'privado');assert.equal(t.calls.filter(c=>c.name==='publicar_resena_atencion').length,0);
  assert.match(t.$('[data-atenciones-list]').textContent,/Profesional de prueba/);assert.match(t.$('[data-atenciones-message]').textContent,/guardada/);
  await t.click('[data-atencion-edit]');const f=fill(t);f.elements.resena.value='Reseña corregida';await submit(t,f);assert.equal(t.stored.length,1);assert.equal(t.calls.filter(c=>c.name==='arbol_editar_momento').length,1);
  t.$('[data-atenciones-pet]').value='pet-2';t.$('[data-atenciones-pet]').dispatchEvent(new t.w.Event('change'));await t.flush();assert.doesNotMatch(t.$('[data-atenciones-list]').textContent,/Centro de prueba/);
  assert.ok(t.reads.filter(r=>r.table==='momentos').every(r=>r.filters.autor_id==='owner-1'&&r.filters.visibilidad==='privado'));
 }finally{t.close();}
});
test('una respuesta perdida no duplica la atención y recupera cambios del formulario',async()=>{
 const t=await setup({loseResponse:true});try{await t.open();await t.click('[data-atenciones-new]');const f=fill(t);await submit(t,f);assert.equal(t.stored.length,1);assert.equal(f.hidden,false);
  f.elements.resena.value='Comentario ajustado al reintentar';await submit(t,f);assert.equal(t.stored.length,1);assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,1);assert.match(t.stored[0].texto,/Comentario ajustado/);
 }finally{t.close();}
});
test('lee todo el historial con paginación y deja reintentar fallos sin perder datos',async()=>{
 const rows=Array.from({length:205},(_,i)=>record({id:'record-'+i})),t=await setup({rows});try{await t.open();assert.equal(t.$('[data-atenciones-list]').children.length,205);assert.equal(t.reads.filter(r=>r.table==='momentos').length,2);}finally{t.close();}
 const failed=await setup({failRead:true});try{await failed.open();assert.equal(failed.$('[data-atenciones-new]').disabled,true);assert.equal(failed.$('[data-atenciones-retry]').hidden,false);}finally{failed.close();}
});
test('publicar exige vista previa y permite retirar sin borrar el historial',async()=>{
 const t=await setup({rows:[record()]});try{await t.open();await t.click('[data-atencion-share]');assert.equal(t.$('[data-atenciones-public]').hidden,false);
  const preview=t.$('[data-atenciones-public-preview]').textContent;assert.match(preview,/Centro de prueba/);assert.doesNotMatch(preview,/Profesional de prueba|2026|Mascota de prueba/);
  assert.equal(t.calls.filter(c=>c.name==='publicar_resena_atencion').length,0);assert.match(t.$('[data-atenciones-service]').textContent,/Consulta veterinaria/);
  t.$('[data-atenciones-service]').value='service-1';await submit(t,t.$('[data-atenciones-public]'));assert.equal(t.reviews[0].publicada,true);assert.equal(t.stored.length,1);
  const args=t.calls.find(c=>c.name==='publicar_resena_atencion').args;assert.equal(args.p_texto_esperado,record().texto);assert.equal(args.p_servicio_id,'service-1');
  await t.click('[data-atencion-unshare]');assert.equal(t.reviews[0].publicada,false);assert.equal(t.stored.length,1);
 }finally{t.close();}
});
test('visitantes no ven historial privado y el cierre de sesión limpia la ficha y el borrador',async()=>{
 const guest=await setup({guest:true});try{await guest.open();assert.equal(guest.$('[data-atenciones-new]').disabled,true);assert.equal(guest.calls.length,0);}finally{guest.close();}
 const t=await setup({rows:[record({texto:M.serializarAtencion({...data,centro:'<img src=x onerror=alert(1)>'})})]});try{await t.open();assert.equal(t.$('[data-atenciones-list] img'),null);
  await t.click('[data-atencion-edit]');t.changeSession(null);assert.equal(t.$('[data-atenciones-dialog]').open,false);assert.equal(t.$('[data-atenciones-list]').textContent,'');assert.equal(t.$('[data-atenciones-form]').elements.centro.value,'');
 }finally{t.close();}
});
test('SQL separa reseña pública e historial, comprueba autor y conserva una sola publicación',async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema ladra;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth,ladra to anon,authenticated;
   create table auth.users(id uuid primary key);create table ladra.momentos(id uuid primary key,autor_id uuid,tipo text,fecha date,texto text,visibilidad text);
   create table ladra.servicios(id uuid primary key,publicado boolean);`);
  await db.exec(migration);
  const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333',service='44444444-4444-4444-8444-444444444444';
  await db.query('insert into auth.users values($1),($2)',[owner,other]);await db.query('insert into ladra.servicios values($1,true)',[service]);
  await db.query("insert into ladra.momentos values($1,$2,'cuidado',$3,$4,'privado')",[id,owner,data.fecha,M.serializarAtencion(data)]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  assert.equal((await db.query('select * from ladra.listar_resenas_servicios()')).rows.length,0,'guardar privado no publica');
  const publish=async(text=M.serializarAtencion(data),yes=true)=>db.query('select ladra.publicar_resena_atencion($1,$2,$3,$4) id',[id,text,service,yes]);
  const first=(await publish()).rows[0].id;assert.equal((await publish()).rows[0].id,first);assert.equal((await db.query('select * from ladra.resenas_atenciones')).rows.length,1);
  await assert.rejects(db.query("update ladra.resenas_atenciones set publicada=false"),/permission denied/i);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);assert.equal((await db.query('select * from ladra.resenas_atenciones')).rows.length,0);
  await assert.rejects(publish(),/privada no disponible/);
  await db.exec('reset role');const revised=M.serializarAtencion({...data,resena:'Una nota privada diferente'});await db.query('update ladra.momentos set texto=$1 where id=$2',[revised,id]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  assert.equal((await db.query('select * from ladra.listar_resenas_servicios()')).rows[0].comentario,data.resena,'editar privado no actualiza copia pública');
  await assert.rejects(publish(),/atención cambió/);await publish(revised);
  await db.exec('set role anon');await db.query("select set_config('request.jwt.claim.sub','',false)");const visible=(await db.query('select * from ladra.listar_resenas_servicios()')).rows[0];
  assert.deepEqual(Object.keys(visible).sort(),['id','servicio_id','centro','tipo','valoracion','comentario'].sort());assert.equal(visible.comentario,'Una nota privada diferente');assert.equal(JSON.stringify(visible).includes(data.profesional),false);
  await assert.rejects(db.query('select * from ladra.resenas_atenciones'),/permission denied/i);await assert.rejects(publish(revised),/permission denied/i);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await publish(revised,false);
  assert.equal((await db.query('select * from ladra.listar_resenas_servicios()')).rows.length,0);assert.equal((await db.query('select * from ladra.resenas_atenciones')).rows[0].publicada,false);
  await db.exec('reset role');assert.equal((await db.query('select count(*) total from ladra.momentos')).rows[0].total,1);
 }finally{await db.close();}
});
