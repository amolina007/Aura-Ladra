import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {crearClienteInteracciones,cargarContadores} from '../js/feed-interacciones-api.mjs';
const usuario='00000000-0000-4000-8000-000000000001',publicacion='10000000-0000-4000-8000-000000000001';
const demo={sitio:'ladra',publicacion_id:'demo-post-demo-19-03',demo_clave:'demo-post-demo-19-03'};
function base(){
 const s={registro:0,llamadas:[],likes:6,mio:false,comentarios:[{id:publicacion,alias:'paulita_n',contenido:'Gala tiene su puesto para mirar el barrio.',creado_en:'2026-11-29T18:00:00Z',propio:false}],nativos:[]};
 const db={auth:{getSession:async()=>({data:{session:{user:{id:usuario}}}}),onAuthStateChange:()=>{}},schema:esquema=>({
  from:tabla=>{
   if(tabla==='demo_feed_publicaciones_dev'){assert.equal(esquema,'core');return {select:async()=>{s.registro++;return {data:[{id:publicacion,clave:demo.demo_clave}]};}};}
   if(tabla==='perfiles')return {select:()=>({in:async()=>({data:[]})})};
   assert.equal(esquema,'ladra');assert.equal(tabla,'comentarios_feed');
   const q={filtros:[],select(cols,opts){this.opts=opts;return this;},eq(k,v){this.filtros.push([k,v]);return this;},order(){return this;},limit(){return this;},insert(v){s.llamadas.push({esquema,tabla,valores:v});const c={id:usuario,texto:v.texto,autor_id:v.autor_id,creado_en:'2026-11-30T20:00:00Z'};s.nativos.push(c);this.insertado=c;return this;},then(resolve){resolve(this.insertado?{data:[this.insertado]}:this.opts?.head?{count:s.nativos.length}:{data:s.nativos});}};return q;
  },
  rpc:async(nombre,p)=>{
   assert.equal(esquema,'core');s.llamadas.push({nombre,p});
   if(nombre==='feed_compartido_dev')return {data:{me_gusta:2,me_gusta_mio:false,comentarios:s.nativos.length}};
   assert.equal(nombre,'demo_feed_interaccion_dev');assert.equal(p.p_publicacion_id,publicacion);
   if(p.p_accion==='estado')return {data:{me_gusta:s.likes,me_gusta_mio:s.mio,comentarios:s.comentarios.filter(c=>!c.eliminado).length}};
   if(p.p_accion==='like'){s.mio=p.p_activo;s.likes=p.p_activo?7:6;return {data:{me_gusta:s.mio,conteo:s.likes}};}
   if(p.p_accion==='comentarios')return {data:s.comentarios.filter(c=>!c.eliminado)};
   if(p.p_accion==='comentar'){const c={id:usuario,alias:'Tú',contenido:p.p_contenido,propio:true,creado_en:'2026-11-30T20:00:00Z'};s.comentarios.push(c);return {data:c};}
   if(p.p_accion==='eliminar'){s.comentarios.find(c=>c.id===p.p_comentario_id).eliminado=true;return {data:{ok:true}};}
   if(p.p_accion==='restaurar'){const c=s.comentarios.find(c=>c.id===p.p_comentario_id);c.eliminado=false;return {data:c};}
   throw Error('Acción inesperada');
  }
 })};return {db,s};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function esperar(condicion){for(let i=0;i<100;i++){if(condicion())return;await tick();}assert.fail('La interfaz no terminó de actualizarse');}
const fuente=(await readFile(new URL('../js/feed-interacciones-ui.mjs',import.meta.url),'utf8')).replace(/^import[^\n]+\n/gm,'').replaceAll('export ','').replaceAll('import.meta.url',JSON.stringify('https://dev.convergenciaaura.cl/ladra/js/feed-interacciones-ui.mjs'))+'\nwindow.probarSocial={crearInteracciones,montarInteracciones};';
function pagina(t,db,{contadores=cargarContadores,observador}={}){
 const dom=new JSDOM('<div id="social"></div>',{url:'https://dev.convergenciaaura.cl/ladra/#feed-ladra',runScripts:'outside-only'});t.after(()=>dom.window.close());
 const w=dom.window;w.participantesEnDev=()=>false;w.crearClienteInteracciones=crearClienteInteracciones;w.cargarContadores=contadores;if(observador)w.IntersectionObserver=observador;w.eval(fuente);
 return {w,d:w.document,db};
}
test('Demo usa el UUID del registro y comparte un solo catálogo entre consultas',async()=>{
 const {db,s}=base(),c=crearClienteInteracciones(db,demo,()=>usuario);
 await Promise.all(Array.from({length:12},()=>c.rpc('feed_comentarios')));assert.equal(s.registro,1);
 await c.rpc('feed_comentar',{p_sitio:'otro',p_publicacion_id:usuario,p_autor_id:usuario,p_contenido:'¡Qué linda Gala!'});
 assert.deepEqual(s.llamadas.at(-1).p,{p_publicacion_id:publicacion,p_accion:'comentar',p_contenido:'¡Qué linda Gala!'});
 const ausente=crearClienteInteracciones(db,{...demo,demo_clave:'demo-post-demo-01'},()=>usuario);
 assert.equal((await ausente.rpc('feed_comentar',{p_contenido:'No publicar'})).error.code,'42501');
});
test('Comentarios reales conservan su tabla, autor de sesión y destino de foto o publicación',async()=>{
 for(const medio of [false,true]){
  const {db,s}=base(),item={sitio:'ladra',publicacion_id:publicacion,origen_medio:medio};
  const r=await crearClienteInteracciones(db,item,()=>usuario).rpc('feed_comentar',{p_contenido:'Leia en el parque'});assert.equal(r.error,null);
  assert.deepEqual(s.llamadas.at(-1).valores,{[medio?'medio_id':'publicacion_id']:publicacion,autor_id:usuario,texto:'Leia en el parque'});
  assert.equal((await cargarContadores(db,[item],usuario))[0].comentarios,1);
  assert.equal((await crearClienteInteracciones(db,item,()=>null).rpc('feed_comentar',{p_contenido:'Sin sesión'})).error.code,'42501');
 }
});
test('Demo permite leer, comentar, dar Me gusta, recargar y deshacer una eliminación',async t=>{
 const {db,s}=base(),{w,d}=pagina(t,db);const item={...demo,interacciones:(await cargarContadores(db,[demo],usuario))[0]};
 let n=w.probarSocial.crearInteracciones(item,()=>usuario,db);d.querySelector('#social').append(n);
 n.querySelector('.feed-accion-like').click();await esperar(()=>s.mio);assert.match(n.textContent,/Te gusta · 7/);
 n.querySelector('.feed-accion-comentarios').click();await esperar(()=>n.querySelector('.feed-comentario-texto'));assert.match(n.textContent,/paulita_n/);
 const campo=n.querySelector('textarea');campo.value='¡Qué linda Gala!';n.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await esperar(()=>n.textContent.includes('Comentario publicado.'));assert.equal(s.comentarios.length,2);
 n=w.probarSocial.crearInteracciones({...demo,interacciones:(await cargarContadores(db,[demo],usuario))[0]},()=>usuario,db);d.querySelector('#social').replaceChildren(n);assert.match(n.textContent,/Te gusta · 7/);
 n.querySelector('.feed-accion-comentarios').click();await esperar(()=>n.querySelector('[aria-label="Eliminar mi comentario"]'));
 n.querySelector('[aria-label="Eliminar mi comentario"]').click();await esperar(()=>[...n.querySelectorAll('button')].some(b=>b.textContent==='Deshacer'));
 [...n.querySelectorAll('button')].find(b=>b.textContent==='Deshacer').click();await esperar(()=>n.textContent.includes('Comentario restaurado.'));assert.equal(s.comentarios[1].eliminado,false);
});
test('Cargar contadores no borra el comentario escrito y solo consulta tarjetas visibles, de dos en dos',async t=>{
 const {db}=base(),pendientes=[],instancias=[];let activas=0,maximo=0;
 class Observador{constructor(fn){this.fn=fn;this.nodos=[];instancias.push(this);}observe(n){this.nodos.push(n);}unobserve(){} }
 const {w,d}=pagina(t,db,{observador:Observador,contadores:async(_db,[item])=>{activas++;maximo=Math.max(maximo,activas);return new Promise(r=>pendientes.push(()=>{activas--;r([{...item,me_gusta:6,comentarios:1}]);}));}});
 const tarjetas=Array.from({length:4},()=>{const n=d.createElement('article');n.className='fd-post';d.body.append(n);return n;});
 const nodos=tarjetas.map(n=>n.appendChild(d.createElement('div')));
 await Promise.all(nodos.map(n=>w.probarSocial.montarInteracciones(n,{...demo},db)));assert.equal(pendientes.length,0);
 assert.equal(instancias[0].nodos[0],tarjetas[0],'Consulta al ver la foto, antes de llegar a los botones');
 instancias[0].fn(tarjetas.map(target=>({target,isIntersecting:true})));await tick();assert.equal(pendientes.length,2);
 const texto=nodos[0].querySelector('textarea');texto.value='Sigo escribiendo';pendientes.shift()();await tick();assert.equal(nodos[0].querySelector('textarea'),texto);assert.equal(texto.value,'Sigo escribiendo');assert.match(nodos[0].textContent,/Me gusta · 6/);
 while(activas){pendientes.shift()();await tick();}assert.equal(maximo,2);
});
test('Visitar sin sesión permite leer comentarios y pide entrar al intentar publicar',async t=>{
 const {db,s}=base(),{w,d}=pagina(t,db);const n=w.probarSocial.crearInteracciones({...demo,interacciones:{me_gusta:6,comentarios:1}},()=>null,db);d.body.append(n);
 n.querySelector('.feed-accion-comentarios').click();await esperar(()=>n.textContent.includes('paulita_n'));
 n.querySelector('textarea').value='Sin sesión';n.querySelector('form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.match(n.textContent,/Inicia sesión para participar/);assert.equal(s.comentarios.length,1);assert.equal(n.querySelector('a').getAttribute('href'),'https://dev.convergenciaaura.cl/core/mi-perfil.html');
});
test('Renovar la misma sesión conserva comentarios y borrador; cambiar de cuenta los retira',async t=>{
 const {db}=base();let notificar;db.auth.onAuthStateChange=fn=>{notificar=fn;};
 const {w,d}=pagina(t,db),host=d.querySelector('#social');await w.probarSocial.montarInteracciones(host,{...demo},db);
 await esperar(()=>host.textContent.includes('Me gusta · 6'));host.querySelector('.feed-accion-comentarios').click();await esperar(()=>host.textContent.includes('paulita_n'));
 const campo=host.querySelector('textarea');campo.value='Borrador que quiero conservar';
 for(const evento of ['TOKEN_REFRESHED','SIGNED_IN']){notificar(evento,{user:{id:usuario}});await tick();assert.equal(host.querySelector('textarea'),campo);assert.equal(campo.value,'Borrador que quiero conservar');assert.equal(host.querySelector('.feed-comentarios-panel').hidden,false);}
 notificar('SIGNED_OUT',null);await tick();assert.notEqual(host.querySelector('textarea'),campo);assert.equal(host.querySelector('textarea').value,'');assert.equal(host.querySelector('.feed-comentarios-panel').hidden,true);
});

test('Una falla temporal al abrir el Feed se recupera sin pulsar Reintentar', async t => {
 const {db} = base();
 let reacciones = 0;
 let comentarios = 0;
 const api = db.schema;
 db.schema = esquema => {
  const client = api(esquema);
  if (esquema === 'core') return {...client, rpc: async () => {
   reacciones++;
   if (reacciones === 1) return {status:503,error:{message:'Servicio temporalmente no disponible'}};
   return {data:{me_gusta:2,me_gusta_mio:true,comentarios:0}};
  }};
  return {from: () => ({select: () => ({eq: async () => {
   comentarios++;
   return {count:3};
  }})})};
 };
 const {w,d} = pagina(t, db);
 const host = d.querySelector('#social');
 await w.probarSocial.montarInteracciones(host,{sitio:'ladra',publicacion_id:publicacion},db);
 assert.equal(host.querySelector('.feed-accion-like').disabled,true);
 for (let i=0;i<75 && !host.textContent.includes('Te gusta · 2');i++) {
  await new Promise(resolve => setTimeout(resolve,20));
 }
 assert.match(host.textContent,/Te gusta · 2/);
 assert.match(host.textContent,/Comentar · 3/);
 assert.doesNotMatch(host.textContent,/Reintentar/);
 assert.equal(reacciones,2);
 assert.equal(comentarios,1);
});

test('Una consulta de comentarios denegada conserva el contador exacto de Me gusta', async t => {
 const {db,s} = base();
 const api = db.schema;
 let consultas = 0;
 db.schema = esquema => esquema === 'core' ? api(esquema) : ({
  from: () => ({select: () => ({eq: async () => {
   consultas++;
   return {status:403,error:{code:'42501',message:'Permiso denegado'}};
  }})}),
 });
 const {w,d} = pagina(t, db);
 const host = d.querySelector('#social');
 await w.probarSocial.montarInteracciones(host,{sitio:'ladra',publicacion_id:publicacion},db);
 await esperar(()=>host.textContent.includes('Me gusta · 2'));
 assert.equal(host.querySelector('.feed-accion-like').disabled,false);
 assert.equal(host.querySelector('.feed-accion-comentarios').textContent,'Comentar · …');
 assert.equal(consultas,1);
 assert.equal(s.llamadas.filter(c=>c.nombre==='feed_compartido_dev').length,1);
});
