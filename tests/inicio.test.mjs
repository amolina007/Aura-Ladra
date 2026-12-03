import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import * as M from '../js/inicio-modelo.mjs';
const source = await readFile(new URL('../js/inicio.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const animal = { clase:'animal', ref_id:'pet-1', nombre:'Leia', propio:true, foto_url:'https://example.com/leia.jpg' };
const moment = (props = {}) => ({ id:'moment-1', tipo:'paseo', fecha:M.fechaLocal(), creado_en:new Date().toISOString(), texto:'Duración: 25 min\nLugar: Plaza\nSocializó con otros perros: Sí', es_mio:true, participantes:[{clave:'animal:pet-1',nombre:'Leia'}], ...props });
test('cuidados y constancia se calculan por mascota y excluyen pendientes y registros ajenos', () => {
 const state = {integrantes:[animal,{...animal,ref_id:'memorial',memoria:true},{...animal,ref_id:'ajeno',propio:false}],momentos:[moment(),moment({id:'pendiente',tipo:'cuidado',texto:'Cuidado: Comida\nEstado: pendiente'}),moment({id:'ajeno',es_mio:false})]};
 assert.equal(M.mascotasDisponibles(state).length,1);
 assert.equal(M.registros(state,'pet-1').length,1);
 assert.equal(M.registros(state,'otra').length,0);
 assert.equal(M.cuidadoActual(state,'pet-1','comida').id,'pendiente');
 assert.equal(M.constancia(state,'pet-1').filter(d=>d.activo).length,1);
});
test('paseo conserva el tiempo tras recarga, pausa, reanuda y protege cambios de cuenta', () => {
 let now=100000; const map=new Map(); const storage={setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k),removeItem:k=>map.delete(k)};
 let walk=M.crearPaseo({storage,ahora:()=>now}); walk.empezar('uno','pet-1'); now+=65000; walk.pausar(); now+=30000;
 assert.equal(walk.segundos(),65); walk=M.crearPaseo({storage,ahora:()=>now});walk.cambiarCuenta('uno'); assert.equal(walk.segundos(),65);
 walk.reanudar(); now+=10000; assert.equal(walk.segundos(),75);walk.cambiarCuenta('uno');assert.equal(walk.segundos(),75);
 const p=walk.actual();assert.equal(walk.ubicar({latitud:-33,longitud:-70},'otro',p.inicio),false);
 assert.equal(walk.ubicar({latitud:-33,longitud:-70},'uno',p.inicio),true);
 walk.terminar();now+=10000;assert.equal(walk.segundos(),75);walk.cambiarCuenta('dos');assert.equal(walk.actual(),null);assert.equal(map.size,0);
});
test('temporizador funciona sin almacenamiento y rechaza coordenadas inválidas', () => {
 const w=M.crearPaseo({ahora:()=>1000});const p=w.empezar('uno','p');assert.equal(w.persistido(),false);
 assert.equal(w.ubicar({latitud:200,longitud:0},'uno',p.inicio),false);assert.equal(M.reloj(3671),'01:01:11');
});
async function setup({guest=false, failSave=false, loseCareResponse=false, loseWalkResponse=false, failPlan=false, failCareRead=false, treeLimit=Infinity, metadata={}, initial=[]}={}) {
 const dom=new JSDOM(html,{url:'https://dev.convergenciaaura.cl/ladra/#inicio',runScripts:'outside-only'});
 const w=dom.window; let now=Date.now();w.inicioModelo={...M,fechaLocal:date=>M.fechaLocal(date||new Date(now)),crearPaseo:opts=>M.crearPaseo({...opts,ahora:()=>now})};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 let authCallback; const calls=[],reads=[];const state={integrantes:[animal,{...animal,ref_id:'pet-2',nombre:'Pelusa'}],momentos:structuredClone(initial)};
 let session=guest?null:{user:{id:'user-1',user_metadata:{full_name:'Alejandro Molina',...metadata}}};
 w.auraLadraDb={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:structuredClone(session?.user)}}),updateUser:async args=>{calls.push({name:'updateUser',args});if(failPlan)return {error:{message:'Sin conexión'}};session.user.user_metadata={...session.user.user_metadata,...args.data};authCallback('USER_UPDATED',structuredClone(session));return {data:{user:structuredClone(session.user)}};},onAuthStateChange:cb=>{authCallback=cb;}},rpc:async(name,args)=>{
  calls.push({name,args});if(name==='mi_arbol')return {data:{...structuredClone(state),momentos:structuredClone(state.momentos.slice(0,treeLimit))}};
  if(failSave)return {error:{message:'sin conexión'}};
  if(name==='arbol_editar_momento'){state.momentos.find(m=>m.id===args.p_id).texto=args.p_texto;return {data:null};}
  if(name==='arbol_registrar_momento'){const m=moment({id:'new-'+calls.length,tipo:args.p_tipo,fecha:args.p_fecha,texto:args.p_texto,participantes:[{clave:'animal:'+args.p_participantes[0].id}]});state.momentos.push(m);if ((loseCareResponse && args.p_tipo==='cuidado') || (loseWalkResponse && args.p_tipo==='paseo')) {loseCareResponse=false;loseWalkResponse=false;return {error:{message:'Respuesta perdida'}};}return {data:m.id};}
  throw Error(name);
 }};
 w.auraLadraDb.from=table=>{
  const query={table,filters:{}};
  const chain={select:fields=>{query.fields=fields;return chain;},eq:(key,value)=>{query.filters[key]=value;return chain;},in:(key,value)=>{query.types=value;return chain;},order:()=>chain,range:async(start,end)=>{
   reads.push(structuredClone(query));
   if(failCareRead)return {error:{message:'Sin conexión'}};
   const matches=state.momentos.filter(m=>m.es_mio&&m.fecha===query.filters.fecha&&query.filters.autor_id===session?.user.id&&query.types.includes(m.tipo));
   return {data:structuredClone(matches.slice(start,end+1).map(m=>({...m,participantes:m.participantes.map(p=>({animal_id:p.clave.startsWith('animal:')?p.clave.slice(7):null}))})))};
  }};return chain;
 };
 await w.eval(source.replace("import('./inicio-modelo.mjs?v=cuidados-fechas-4')",'Promise.resolve(window.inicioModelo)'));
 const $=s=>w.document.querySelector(s);const flush=()=>new Promise(r=>setTimeout(r,15));const click=async s=>{$(s).click();await flush();};
 return {w,$,calls,reads,state,flush,click,advance:ms=>{now+=ms;},setCareReadFailure:value=>{failCareRead=value;},changeUser:async uid=>{session=uid?{user:{id:uid,user_metadata:{name:'Otra'}}}:null;authCallback('SIGNED_IN',session);await flush();},close:()=>w.close()};
}
test('Inicio muestra datos reales y filtra último registro por mascota', async()=>{
 const t=await setup({initial:[moment()]});try{
  assert.equal(t.$('#home-title').textContent,'Hola, Alejandro');assert.match(t.$('[data-home-pets]').innerHTML,/leia.jpg/);
  assert.match(t.$('[data-home-activity-list]').textContent,/Plaza/);assert.equal(t.$('[data-home-task="paseo"]').checked,true);
  const select=t.$('[data-home-select]');select.value='pet-2';select.dispatchEvent(new t.w.Event('change',{bubbles:true}));
  assert.doesNotMatch(t.$('[data-home-activity-list]').textContent,/Plaza/);assert.equal(t.$('[data-home-subtitle]').textContent,'Hoy con Pelusa');
 }finally{t.close();}
});
test('marcar y desmarcar cuidado edita el mismo registro privado',async()=>{
 const t=await setup();try{
  await t.click('[data-home-task="comida"]');await t.click('[data-home-task="comida"]');await t.click('[data-home-task="comida"]');
  const writes=t.calls.filter(c=>c.name!=='mi_arbol');assert.equal(writes.length,3);assert.equal(writes[0].name,'arbol_registrar_momento');assert.equal(writes[1].name,'arbol_editar_momento');
  assert.equal(writes[2].args.p_id,writes[1].args.p_id);assert.ok(writes.every(c=>c.args.p_visibilidad==='privado'));assert.equal(t.state.momentos.length,1);
 }finally{t.close();}
});
test('paseo sin GPS permite revisión y guardado privado con lugar y socialización',async()=>{
 const t=await setup();try{
  Object.defineProperty(t.w.navigator,'geolocation',{value:{getCurrentPosition:(_ok,fail)=>fail({code:1})}});
  await t.click('[data-home-start]');assert.equal(t.$('[data-home-clock]').hidden,false);
  t.advance(20*60000);
  await t.click('[data-home-pause]');assert.equal(t.$('[data-home-pause]').textContent,'Continuar');
  await t.click('[data-home-finish]');assert.equal(t.$('[data-home-activity-dialog]').open,true);
  const form=t.$('[data-home-activity-form]');form.elements.lugar.value='Parque';form.elements.socializo.value='si';
  form.dispatchEvent(new t.w.Event('submit',{bubbles:true,cancelable:true}));await t.flush();
  const write=t.calls.find(c=>c.name==='arbol_registrar_momento');assert.equal(write.args.p_visibilidad,'privado');assert.match(write.args.p_texto,/Lugar: Parque/);assert.match(write.args.p_texto,/Socializó con otros perros: Sí/);
  assert.equal(t.$('[data-home-clock]').hidden,true);assert.equal(t.$('[data-home-activity-dialog]').open,false);
 }finally{t.close();}
});
test('fallo al guardar preserva el paseo y cambio de cuenta cierra datos privados',async()=>{
 const t=await setup({failSave:true});try{
  await t.click('[data-home-start]');t.advance(20*60000);await t.click('[data-home-finish]');const f=t.$('[data-home-activity-form]');f.elements.lugar.value='Plaza';f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.equal(t.$('[data-home-activity-dialog]').open,true);assert.equal(f.elements.lugar.value,'Plaza');assert.equal(t.$('[data-home-clock]').hidden,false);
  await t.changeUser(null);assert.equal(t.$('[data-home-activity-dialog]').open,false);assert.equal(t.$('[data-home-clock]').hidden,true);assert.equal(t.w.sessionStorage.length,0);
 }finally{t.close();}
});
test('sesión renovada no borra borrador y visitante no ve historial privado',async()=>{
 const t=await setup();try{await t.click('[data-home-start]');await t.changeUser('user-1');assert.equal(t.$('[data-home-clock]').hidden,false);}finally{t.close();}
 const guest=await setup({guest:true});try{assert.equal(guest.$('[data-home-start]').disabled,true);assert.match(guest.$('[data-home-pets]').textContent,/Inicia sesión/);assert.equal(guest.calls.length,0);}finally{guest.close();}
});

test('respuesta perdida de cuidado se recupera sin crear una segunda actividad',async()=>{
 const t=await setup({loseCareResponse:true});try{
  await t.click('[data-home-task="comida"]');assert.equal(t.state.momentos.length,1);
  await t.click('[data-home-task="comida"]');assert.equal(t.state.momentos.length,1);assert.equal(t.$('[data-home-task="comida"]').checked,true);
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,1);
 }finally{t.close();}
});
test('respuesta perdida de paseo se confirma leyendo el servidor antes de reenviar',async()=>{
 const t=await setup({loseWalkResponse:true});try{
  Object.defineProperty(t.w.navigator,'geolocation',{value:{getCurrentPosition:ok=>ok({coords:{latitude:-33.49,longitude:-70.75,accuracy:40}})}});
  await t.click('[data-home-start]');t.advance(20*60000);await t.click('[data-home-finish]');const form=t.$('[data-home-activity-form]');form.elements.lugar.value='Parque';
  form.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();assert.equal(t.$('[data-home-activity-dialog]').open,true);
  form.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();assert.equal(t.$('[data-home-activity-dialog]').open,false);
  assert.equal(t.state.momentos.length,1);assert.match(t.state.momentos[0].texto,/Coordenadas: -33.49000, -70.75000/);
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,1);
 }finally{t.close();}
});
test('Inicio no muestra puntajes de experiencia',async()=>{
 const t=await setup();try{assert.equal(t.$('[data-home-exp]'),null);assert.equal(t.$('[data-exp-home-badge]'),null);assert.doesNotMatch(t.$('#inicio').textContent,/\d+\s*EXP/);}finally{t.close();}
});

test('rutina inicial: dos comidas, paseo mínimo de 20 minutos y cepillado opcional',async()=>{
 const t=await setup();try{
  assert.equal(t.w.document.querySelectorAll('[data-home-task="comida"]').length,2);
  assert.equal(t.$('[data-home-task="cepillado"]'),null);
  assert.match(t.$('[data-home-care]').textContent,/Mín\. 20 min/);
  await t.click('[data-home-edit-care]');const f=t.$('[data-home-care-form]');
  assert.equal(f.elements.comida.value,'2');assert.equal(f.elements.cepillado_activo.checked,false);
  assert.equal(f.elements.cepillado.disabled,true);assert.equal(f.elements.paseo_minutos.min,'20');
 }finally{t.close();}
});
test('dos comidas se registran por separado y una marca antigua sigue siendo la primera',async()=>{
 const t=await setup({initial:[moment({tipo:'cuidado',texto:'Cuidado: Comida\nEstado: completado'})]});try{
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="1"]').checked,true);
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="2"]').checked,false);
  await t.click('[data-home-task="comida"][data-home-slot="2"]');
  await t.click('[data-home-task="comida"][data-home-slot="1"]');
  await t.click('[data-home-task="comida"][data-home-slot="1"]');
  assert.equal(t.state.momentos.length,2);
  assert.match(t.state.momentos.find(m=>m.id==='moment-1').texto,/Turno: 1/);
  assert.match(t.state.momentos.find(m=>m.id!=='moment-1').texto,/Turno: 2/);
 }finally{t.close();}
});
test('editar rutina se guarda en la cuenta por mascota sin borrar registros ni sumar actividad',async()=>{
 const other={comida:3,paseo:2,paseo_minutos:25,cepillado:1};
 const t=await setup({metadata:{[M.claveRutina]:{'pet-2':other}},initial:[moment()]});try{
  let exp=0;t.w.document.addEventListener('experiencia:actualizada',()=>exp++);
  await t.click('[data-home-edit-care]');const f=t.$('[data-home-care-form]');
  f.elements.comida.value='3';f.elements.cepillado_activo.click();f.elements.paseo_minutos.value='30';
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  const save=t.calls.find(c=>c.name==='updateUser');
  assert.deepEqual(save.args.data[M.claveRutina]['pet-2'],other);
  assert.equal(save.args.data[M.claveRutina]['pet-1'].cepillado,1);
  assert.equal(t.$('[data-home-care-dialog]').open,false);assert.equal(exp,0);assert.equal(t.state.momentos.length,1);
  assert.equal(t.w.document.querySelectorAll('[data-home-task="comida"]').length,3);
  assert.ok(t.$('[data-home-task="cepillado"]'));assert.equal(t.$('[data-home-task="paseo"]').checked,false);
  await t.click('[data-home-edit-care]');assert.equal(f.elements.comida.value,'3');
  t.$('[data-home-care-close]').click();
  const select=t.$('[data-home-select]');select.value='pet-2';select.dispatchEvent(new t.w.Event('change',{bubbles:true}));
  assert.equal(t.w.document.querySelectorAll('[data-home-task="paseo"]').length,2);
  await t.changeUser('otro');assert.equal(t.w.document.querySelectorAll('[data-home-task="comida"]').length,2);
  assert.equal(t.$('[data-home-task="cepillado"]'),null);
 }finally{t.close();}
});
test('error al guardar la rutina conserva el formulario y el cierre de sesión lo oculta',async()=>{
 const t=await setup({failPlan:true});try{
  await t.click('[data-home-edit-care]');const f=t.$('[data-home-care-form]');f.elements.comida.value='4';
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.equal(t.$('[data-home-care-dialog]').open,true);assert.equal(f.elements.comida.value,'4');
  assert.equal(t.w.document.querySelectorAll('[data-home-task="comida"]').length,2);
  assert.match(t.$('[data-home-care-form-message]').textContent,/No pudimos guardar/);
  await t.changeUser(null);assert.equal(t.$('[data-home-care-dialog]').open,false);
 }finally{t.close();}
});
test('un paseo de 19:59 no cumple por redondearse a 20, y se puede continuar',async()=>{
 const short=moment({texto:'Duración: 20 min\nTiempo exacto: 19:59'});
 assert.equal(M.paseosCumplidos({momentos:[short]},'pet-1'),0);
 const t=await setup();try{
  await t.click('[data-home-start]');t.advance(20*60000-1000);await t.click('[data-home-finish]');
  const f=t.$('[data-home-activity-form]');f.elements.lugar.value='Parque';
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.match(t.$('[data-home-activity-message]').textContent,/al menos 20 minutos/);
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,0);
  await t.click('[data-home-activity-close]');await t.click('[data-home-pause]');t.advance(1000);
  await t.click('[data-home-finish]');f.elements.lugar.value='Parque';
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.equal(t.$('[data-home-task="paseo"]').checked,true);
  assert.match(t.state.momentos[0].texto,/Tiempo exacto: 20:00/);
 }finally{t.close();}
});
test('validación manual y edición impiden duraciones inferiores al mínimo',async()=>{
 const t=await setup();try{
  await t.click('[data-home-open-activity]');const f=t.$('[data-home-activity-form]');
  f.elements.duracion.value='19';f.elements.lugar.value='Plaza';
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.match(t.$('[data-home-activity-message]').textContent,/mínimo 20 minutos/);
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,0);
  await t.click('[data-home-activity-close]');await t.click('[data-home-edit-care]');
  const c=t.$('[data-home-care-form]');c.elements.paseo_minutos.value='10';
  c.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.equal(t.calls.filter(c=>c.name==='updateUser').length,0);
 }finally{t.close();}
});

test('rutinas anteriores mantienen todos los días y las horas se validan sin inventarlas',()=>{
 const old=M.normalizarRutina({comida:2,paseo:1,paseo_minutos:20,cepillado:0});
 assert.deepEqual(old.dias.comida,[1,2,3,4,5,6,7]);assert.deepEqual(old.horarios_comida,['','']);
 const plan=M.normalizarRutina({cepillado:1,dias:{cepillado:[5,1,3,3,0,9]},horarios_comida:['08:30','25:99']});
 assert.deepEqual(plan.dias.cepillado,[1,3,5]);assert.deepEqual(plan.horarios_comida,['08:30','']);
 assert.equal(M.cuidadoProgramado(plan,'cepillado','2026-12-02'),true);
 assert.equal(M.cuidadoProgramado(plan,'cepillado','2026-12-03'),false);
 assert.equal(M.cuidadoProgramado(plan,'cepillado','2026-12-06'),false);
});
test('aparecen los cuidados del día y las actividades ya registradas, sin borrar otros días',async()=>{
 const today=new Date(M.fechaLocal()+'T12:00:00').getDay()||7;
 const t=await setup({metadata:{[M.claveRutina]:{'pet-1':{comida:2,paseo:1,cepillado:1,dias:{comida:[today],paseo:[today%7+1],cepillado:[today]},horarios_comida:['08:00','20:00']}}},initial:[moment()]});
 try{
  assert.ok(t.$('[data-home-task="cepillado"]'));assert.equal(t.$('[data-home-task="paseo"]').checked,true);
  assert.match(t.$('[data-home-care]').textContent,/08:00/);assert.match(t.$('[data-home-care]').textContent,/20:00/);
  assert.match(t.$('[data-home-activity-list]').textContent,/Plaza/);assert.equal(t.state.momentos.length,1);
 }finally{t.close();}
});
test('edita horarios y días de la semana, conserva las horas al cambiar cantidad y persiste por mascota',async()=>{
 const t=await setup();let saved;
 try{
  await t.click('[data-home-edit-care]');const f=t.$('[data-home-care-form]');
  t.$('[data-home-meal-hour="0"]').value='08:30';t.$('[data-home-meal-hour="1"]').value='20:00';
  f.elements.comida.value='3';f.elements.comida.dispatchEvent(new t.w.Event('input',{bubbles:true}));
  assert.equal(t.$('[data-home-meal-hour="0"]').value,'08:30');assert.equal(t.$('[data-home-meal-hour="1"]').value,'20:00');assert.equal(t.$('[data-home-meal-hour="2"]').value,'');
  f.elements.comida.value='2';f.elements.comida.dispatchEvent(new t.w.Event('input',{bubbles:true}));
  f.elements.cepillado_activo.click();
  f.querySelectorAll('[data-home-care-day="cepillado"]').forEach(input=>{input.checked=[1,3,5].includes(Number(input.value));});
  f.dispatchEvent(new t.w.Event('change',{bubbles:true}));
  assert.equal(t.$('[data-home-days-summary="cepillado"]').textContent,'3 días por semana');
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  saved=JSON.parse(JSON.stringify(t.calls.find(c=>c.name==='updateUser').args.data[M.claveRutina]));
  assert.deepEqual(saved['pet-1'].dias.cepillado,[1,3,5]);assert.deepEqual(saved['pet-1'].horarios_comida.slice(0,2),['08:30','20:00']);
  assert.equal(t.state.momentos.length,0,'configurar la rutina no cuenta como actividad realizada');
  await t.click('[data-home-edit-care]');assert.equal(t.$('[data-home-meal-hour="1"]').value,'20:00');
 }finally{t.close();}
 const reload=await setup({metadata:{[M.claveRutina]:saved}});
 try{await reload.click('[data-home-edit-care]');assert.equal(reload.$('[data-home-meal-hour="0"]').value,'08:30');assert.equal(reload.$('[data-home-days-summary="cepillado"]').textContent,'3 días por semana');}finally{reload.close();}
});
test('no permite un cuidado activo sin días seleccionados y conserva las marcas al editar horarios',async()=>{
 const t=await setup({initial:[moment({tipo:'cuidado',texto:'Cuidado: Comida\nEstado: completado'})]});
 try{
  await t.click('[data-home-edit-care]');const f=t.$('[data-home-care-form]');
  f.querySelectorAll('[data-home-care-day="comida"]').forEach(input=>{input.checked=false;});
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.match(t.$('[data-home-care-form-message]').textContent,/al menos un día para comida/);assert.equal(t.calls.filter(c=>c.name==='updateUser').length,0);
  f.querySelectorAll('[data-home-care-day="comida"]').forEach(input=>{input.checked=true;});t.$('[data-home-meal-hour="0"]').value='09:00';
  f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="1"]').checked,true);
  await t.click('[data-home-task="comida"][data-home-slot="1"]');
  assert.equal(t.state.momentos.length,1);assert.match(t.state.momentos[0].texto,/Hora programada: 09:00/);
 }finally{t.close();}
});

const previousDay = (days=1) => { const d=new Date(M.fechaLocal()+'T12:00:00');d.setDate(d.getDate()-days);return M.fechaLocal(d); };
const chooseCareDate = async(t,date) => {const input=t.$('[data-home-care-date]');input.value=date;input.dispatchEvent(new t.w.Event('change',{bubbles:true}));await t.flush();};
test('completa la segunda comida de ayer, conserva la primera y vuelve a hoy sin mezclarlas',async()=>{
 const yesterday=previousDay(),first=moment({id:'ayer-1',tipo:'cuidado',fecha:yesterday,texto:'Cuidado: Comida\nTurno: 1\nEstado: completado'});
 const t=await setup({initial:[first]});let saved;
 try{
  await t.click('[data-home-care-prev]');
  assert.equal(t.$('[data-home-care-date]').value,yesterday);assert.equal(t.$('#home-care-title').textContent,'Cuidados de ayer');
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="1"]').checked,true);
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="2"]').checked,false);
  await t.click('[data-home-task="comida"][data-home-slot="2"]');
  const created=t.calls.find(c=>c.name==='arbol_registrar_momento');assert.equal(created.args.p_fecha,yesterday);assert.equal(created.args.p_visibilidad,'privado');
  assert.match(created.args.p_texto,/Turno: 2/);assert.equal(t.state.momentos.length,2);
  await t.click('[data-home-task="comida"][data-home-slot="2"]');await t.click('[data-home-task="comida"][data-home-slot="2"]');
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,1);assert.equal(t.calls.filter(c=>c.name==='arbol_editar_momento').length,2);
  saved=structuredClone(t.state.momentos);
  await t.click('[data-home-care-today]');assert.equal(t.$('#home-care-title').textContent,'Cuidados de hoy');
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="1"]').checked,false);assert.equal(t.$('[data-home-care-next]').disabled,true);
 }finally{t.close();}
 const reload=await setup({initial:saved});try{await chooseCareDate(reload,yesterday);assert.equal(reload.$('[data-home-task="comida"][data-home-slot="2"]').checked,true);}finally{reload.close();}
});
test('consulta fechas fuera de los 200 registros iniciales y edita el mismo cuidado',async()=>{
 const old=previousDay(100),records=Array.from({length:200},(_,i)=>moment({id:'recent-'+i}));
 records.push(moment({id:'old-care',tipo:'cuidado',fecha:old,texto:'Cuidado: Comida\nTurno: 1\nEstado: completado'}));
 const t=await setup({treeLimit:200,initial:records});try{
  await chooseCareDate(t,old);assert.equal(t.$('[data-home-task="comida"][data-home-slot="1"]').checked,true);
  await t.click('[data-home-task="comida"][data-home-slot="1"]');
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,0);
  assert.equal(t.calls.find(c=>c.name==='arbol_editar_momento').args.p_id,'old-care');
  assert.ok(t.reads.every(r=>r.table==='momentos'&&r.filters.autor_id==='user-1'&&r.filters.fecha===old));
 }finally{t.close();}
});
test('conserva turnos y horarios históricos aunque cambie la rutina y separa mascotas',async()=>{
 const old=previousDay(2),m=moment({tipo:'cuidado',fecha:old,texto:'Cuidado: Comida\nTurno: 2\nEstado: completado\nHora programada: 21:00'});
 const t=await setup({metadata:{[M.claveRutina]:{'pet-1':{comida:0,cepillado:0}}},initial:[m]});try{
  await chooseCareDate(t,old);assert.equal(t.$('[data-home-task="comida"][data-home-slot="2"]').checked,true);assert.match(t.$('[data-home-care]').textContent,/21:00/);
  await t.click('[data-home-task="comida"][data-home-slot="2"]');assert.match(t.calls.find(c=>c.name==='arbol_editar_momento').args.p_texto,/21:00/);
  const select=t.$('[data-home-select]');select.value='pet-2';select.dispatchEvent(new t.w.Event('change',{bubbles:true}));
  assert.equal(t.$('[data-home-task="comida"][data-home-slot="2"]').checked,false);
  await t.changeUser(null);assert.equal(t.$('[data-home-care-date]').value,M.fechaLocal());assert.equal(t.$('[data-home-care-date]').disabled,true);
 }finally{t.close();}
});
test('fechas inválidas o futuras no cambian el día ni generan registros',async()=>{
 assert.equal(M.fechaCuidadoValida('2026-02-30','2026-12-03'),false);assert.equal(M.fechaCuidadoValida('1989-12-31','2026-12-03'),false);
 const t=await setup();try{
  const future=new Date(M.fechaLocal()+'T12:00:00');future.setDate(future.getDate()+1);
  await chooseCareDate(t,M.fechaLocal(future));assert.equal(t.$('[data-home-care-date]').value,M.fechaLocal());
  await chooseCareDate(t,'');assert.equal(t.$('[data-home-care-date]').value,M.fechaLocal());
  assert.equal(t.reads.length,0);assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,0);
 }finally{t.close();}
});
test('un fallo al leer el día impide marcar hasta reintentar, sin crear registros',async()=>{
 const t=await setup({failCareRead:true});try{
  await t.click('[data-home-care-prev]');assert.equal(t.$('[data-home-task="comida"]').disabled,true);assert.equal(t.$('[data-home-care-retry]').hidden,false);
  await t.click('[data-home-task="comida"]');assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,0);
  t.setCareReadFailure(false);await t.click('[data-home-care-retry]');assert.equal(t.$('[data-home-task="comida"]').disabled,false);
  await t.click('[data-home-task="comida"]');assert.equal(t.calls.find(c=>c.name==='arbol_registrar_momento').args.p_fecha,previousDay());
 }finally{t.close();}
});
test('registrar un paseo anterior usa la fecha elegida sin modificar el paseo activo de hoy',async()=>{
 const t=await setup();try{
  await t.click('[data-home-start]');await t.click('[data-home-care-prev]');await t.click('[data-home-task="paseo"]');
  assert.equal(t.$('[data-home-activity-date]').value,previousDay());assert.equal(t.$('[data-home-activity-date]').disabled,false);
  const f=t.$('[data-home-activity-form]');f.elements.lugar.value='Plaza';f.elements.duracion.value='25';f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
  assert.equal(t.calls.find(c=>c.name==='arbol_registrar_momento').args.p_fecha,previousDay());assert.equal(t.$('[data-home-clock]').hidden,false);
  assert.equal(t.$('[data-home-task="paseo"]').checked,true);
 }finally{t.close();}
});
test('al cambiar de día Hoy se actualiza y una fecha anterior queda fija',async()=>{
 const t=await setup();try{
  Object.defineProperty(t.w.document,'hidden',{value:false,configurable:true});
  const today=M.fechaLocal();t.advance(24*60*60000);t.w.document.dispatchEvent(new t.w.Event('visibilitychange'));
  assert.notEqual(t.$('[data-home-care-date]').value,today);assert.equal(t.$('#home-care-title').textContent,'Cuidados de hoy');
  await chooseCareDate(t,today);t.advance(24*60*60000);t.w.document.dispatchEvent(new t.w.Event('visibilitychange'));
  assert.equal(t.$('[data-home-care-date]').value,today);assert.notEqual(t.$('#home-care-title').textContent,'Cuidados de hoy');
 }finally{t.close();}
});
