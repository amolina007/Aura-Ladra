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
async function setup({guest=false, failSave=false, loseCareResponse=false, loseWalkResponse=false, initial=[]}={}) {
 const dom=new JSDOM(html,{url:'https://dev.convergenciaaura.cl/ladra/#inicio',runScripts:'outside-only'});
 const w=dom.window; w.inicioModelo=M;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 let authCallback; const calls=[];const state={integrantes:[animal,{...animal,ref_id:'pet-2',nombre:'Pelusa'}],momentos:structuredClone(initial)};
 let session=guest?null:{user:{id:'user-1',user_metadata:{full_name:'Alejandro Molina'}}};
 w.auraLadraDb={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{authCallback=cb;}},rpc:async(name,args)=>{
  calls.push({name,args});if(name==='mi_arbol')return {data:structuredClone(state)};
  if(failSave)return {error:{message:'sin conexión'}};
  if(name==='arbol_editar_momento'){state.momentos.find(m=>m.id===args.p_id).texto=args.p_texto;return {data:null};}
  if(name==='arbol_registrar_momento'){const m=moment({id:'new-'+calls.length,tipo:args.p_tipo,fecha:args.p_fecha,texto:args.p_texto,participantes:[{clave:'animal:'+args.p_participantes[0].id}]});state.momentos.push(m);if ((loseCareResponse && args.p_tipo==='cuidado') || (loseWalkResponse && args.p_tipo==='paseo')) {loseCareResponse=false;loseWalkResponse=false;return {error:{message:'Respuesta perdida'}};}return {data:m.id};}
  throw Error(name);
 }};
 await w.eval(source.replace("import('./inicio-modelo.mjs')",'Promise.resolve(window.inicioModelo)'));
 const $=s=>w.document.querySelector(s);const flush=()=>new Promise(r=>setTimeout(r,15));const click=async s=>{$(s).click();await flush();};
 return {w,$,calls,state,flush,click,changeUser:async uid=>{session=uid?{user:{id:uid,user_metadata:{name:'Otra'}}}:null;authCallback('SIGNED_IN',session);await flush();},close:()=>w.close()};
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
  await t.click('[data-home-start]');await t.click('[data-home-finish]');const f=t.$('[data-home-activity-form]');f.elements.lugar.value='Plaza';f.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();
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
  await t.click('[data-home-start]');await t.click('[data-home-finish]');const form=t.$('[data-home-activity-form]');form.elements.lugar.value='Parque';
  form.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();assert.equal(t.$('[data-home-activity-dialog]').open,true);
  form.dispatchEvent(new t.w.Event('submit',{cancelable:true}));await t.flush();assert.equal(t.$('[data-home-activity-dialog]').open,false);
  assert.equal(t.state.momentos.length,1);assert.match(t.state.momentos[0].texto,/Coordenadas: -33.49000, -70.75000/);
  assert.equal(t.calls.filter(c=>c.name==='arbol_registrar_momento').length,1);
 }finally{t.close();}
});
test('Inicio replica EXP existente sin fabricar un valor inicial',async()=>{
 const t=await setup();try{assert.equal(t.$('[data-home-exp]').hidden,true);const b=t.w.document.createElement('span');b.dataset.expHomeBadge='';b.textContent='105 EXP';t.w.document.body.append(b);await t.flush();assert.equal(t.$('[data-home-exp]').textContent,'★ 105 EXP');b.textContent='130 EXP';await t.flush();assert.equal(t.$('[data-home-exp]').textContent,'★ 130 EXP');}finally{t.close();}
});
