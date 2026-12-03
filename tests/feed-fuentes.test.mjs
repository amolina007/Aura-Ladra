import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const code=(await readFile(new URL('../js/feed.js',import.meta.url),'utf8')).replace("import('./feed-interacciones-ui.mjs?v=actividad-demo-20261203')",'Promise.resolve({montarInteracciones:async()=>{}})');
const real={id:'real-leia',tipo:'post',remoto:true,texto:'Paseo real con Leia',mascota:{id:'leia',nombre:'Leia'},creado:'2026-11-27T12:00:00Z'};
const foto={id:'foto-leia',tipo:'foto',ruta_archivo:'leia/foto.jpg',descripcion:'Foto real de Leia',creado_en:'2026-11-26T12:00:00Z',animales:real.mascota};
const tick=()=>new Promise(r=>setTimeout(r,0));
async function esperar(f){for(let i=0;i<70;i++){if(f())return;await tick();}assert.fail('La fuente no se incorporó al feed');}
function app(t,{publicaciones=()=>Promise.resolve([real]),medios=()=>Promise.resolve({data:[foto]})}={}){
 const dom=new JSDOM(html,{url:'https://dev.convergenciaaura.cl/ladra/#feed-ladra',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,d=w.document;
 let cambiarSesion;w.auraLadraFeedDatos={cargar:()=>publicaciones()};
 w.ladraDemo={publicaciones:[{id:'demo-post-demo-01',tipo:'post',demo:true,perfilId:'demo-01',texto:'Publicación demo',mascota:{id:'demo-01',nombre:'Milo'},creado:'2026-11-29T12:00:00Z'}],personas:[]};
 w.auraLadraDb={auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:fn=>{cambiarSesion=fn;}},storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:'https://example.invalid/foto.jpg'}})})},from:()=>({select(){return this;},eq(){return this;},order(){return this;},limit(){return this;},then(resolve,reject){return Promise.resolve().then(medios).then(resolve,reject);}})};
 w.eval(code);return {w,d,cambiarSesion:(...a)=>cambiarSesion(...a)};
}
test('La publicación real aparece aunque la lectura de fotos todavía esté pendiente',async t=>{
 let terminar;const pendiente=new Promise(r=>{terminar=r;});const {d}=app(t,{medios:()=>pendiente});
 await esperar(()=>d.querySelector('[data-post-id="real-leia"]'));
 assert.ok(d.querySelector('[data-post-id^="demo-post-"]'));assert.match(d.querySelector('[data-feed-demo]').textContent,/Cargando publicaciones/);
 terminar({data:[foto]});await esperar(()=>d.querySelector('[data-post-id="medio-foto-leia"]'));assert.equal(d.querySelectorAll('.fd-post').length,3);
});
test('Las fotos reales aparecen aunque falle la lectura de publicaciones, y se pueden reintentar',async t=>{
 let fallar=true;const {d}=app(t,{publicaciones:()=>fallar?Promise.reject(new TypeError('Failed to fetch')):Promise.resolve([real])});
 await esperar(()=>d.querySelector('[data-post-id="medio-foto-leia"]'));await esperar(()=>d.querySelector('[data-feed-reintentar]'));
 assert.equal(d.querySelectorAll('.fd-post').length,2);fallar=false;d.querySelector('[data-feed-reintentar]').click();await esperar(()=>d.querySelector('[data-post-id="real-leia"]'));
 assert.equal(d.querySelectorAll('.fd-post').length,3);
});
test('Un fallo transitorio conserva las publicaciones reales ya recibidas',async t=>{
 let fallar=false;const {w,d}=app(t,{publicaciones:()=>fallar?Promise.reject({code:'PGRST003'}):Promise.resolve([real]),medios:()=>fallar?Promise.reject({code:'PGRST003'}):Promise.resolve({data:[foto]})});
 await esperar(()=>d.querySelectorAll('.fd-post').length===3);const tarjeta=d.querySelector('[data-post-id="real-leia"]');fallar=true;
 d.dispatchEvent(new w.CustomEvent('vista:cambio',{detail:{vista:'feed-ladra'}}));await esperar(()=>d.querySelector('[data-feed-reintentar]'));
 assert.equal(d.querySelectorAll('.fd-post').length,3);assert.equal(d.querySelector('[data-post-id="real-leia"]'),tarjeta);
});
test('Una denegación o un cambio de cuenta retira las publicaciones anteriores',async t=>{
 let fallar=false;const {w,d,cambiarSesion}=app(t,{publicaciones:()=>fallar?Promise.reject({code:'42501',status:403}):Promise.resolve([real]),medios:()=>fallar?Promise.reject({code:'42501',status:403}):Promise.resolve({data:[foto]})});
 await esperar(()=>d.querySelectorAll('.fd-post').length===3);fallar=true;
 d.dispatchEvent(new w.CustomEvent('vista:cambio',{detail:{vista:'feed-ladra'}}));await esperar(()=>d.querySelector('[data-feed-reintentar]'));assert.equal(d.querySelectorAll('.fd-post').length,1);
 cambiarSesion('SIGNED_IN',{user:{id:'otra-cuenta'}});assert.equal(d.querySelectorAll('.fd-post').length,1);
});
test('Entrar varias veces al feed y renovar la misma sesión no duplica lecturas pendientes',async t=>{
 let terminar,lecturas=0;const pendiente=new Promise(r=>{terminar=r;});
 const {w,d,cambiarSesion}=app(t,{publicaciones:()=>{lecturas++;return pendiente;}});
 await esperar(()=>lecturas===1);
 for(let i=0;i<4;i++){d.dispatchEvent(new w.CustomEvent('vista:cambio',{detail:{vista:'feed-ladra'}}));cambiarSesion('INITIAL_SESSION',null);}
 await tick();assert.equal(lecturas,1);terminar([real]);await esperar(()=>d.querySelector('[data-post-id="real-leia"]'));
 cambiarSesion('TOKEN_REFRESHED',null);await tick();assert.equal(lecturas,1);
});
