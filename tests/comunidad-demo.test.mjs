import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const code=await readFile(new URL('../js/comunidad-demo.js',import.meta.url),'utf8');
const rows=JSON.parse(await readFile(new URL('../data/comunidad-demo.json',import.meta.url),'utf8'));
function setup(host,path=''){const dom=new JSDOM('<div data-animal-group="descubrir"></div>',{url:`https://${host}/ladra/${path}`,runScripts:'outside-only'});dom.window.fetch=async()=>({ok:true,json:async()=>rows});dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};dom.window.eval(code);return dom;}
test('24 perfiles, fotos y ofertas sin crear cuentas o contactos reales',async()=>{const d=setup('dev.convergenciaaura.cl');await d.window.ladraDemo.ready;assert.equal(d.window.document.querySelectorAll('[data-demo-profile]').length,24);assert.equal(d.window.ladraDemo.servicios.length+d.window.ladraDemo.productos.length,24);for(const r of rows){assert.match(r.foto,/^assets\/demo\/perfil-\d{2}\.webp$/);assert.ok(r.precio>0);}d.window.ladraDemo.abrir(rows[0].id);assert.equal(d.window.document.querySelectorAll('.demo-profile .demo-badge').length,1);assert.equal(d.window.document.querySelectorAll('form').length,0);assert.equal(d.window.document.querySelectorAll('a[href^="tel:"]').length,0);d.window.close();});
test('producción no carga ni muestra perfiles ficticios',async()=>{const d=setup('convergenciaaura.cl');await d.window.ladraDemo.ready;assert.equal(d.window.ladraDemo.personas.length,0);assert.equal(d.window.document.querySelectorAll('[data-demo-profile]').length,0);d.window.close();});
test('el enlace directo abre la ficha demo de la mascota solicitada', async () => {
  const pet = rows[1];
  const dom = setup('dev.convergenciaaura.cl', `?ficha=${pet.id}#red`);
  try {
    await dom.window.ladraDemo.ready;
    const profile = dom.window.document.querySelector('dialog.demo-profile[open]');
    assert.equal(profile.querySelector('.demo-pet-line strong').textContent, pet.mascota);
  } finally { dom.window.close(); }
});
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const feedCode=(await readFile(new URL('../js/feed.js',import.meta.url),'utf8')).replace(/import\('\.\/feed-interacciones-ui\.mjs[^']*'\)/,'Promise.resolve({montarInteracciones:async()=>{}})');
const redCode=await readFile(new URL('../js/descubrir.js',import.meta.url),'utf8');
async function app(saved=null){
 const d=new JSDOM(html,{url:'https://dev.convergenciaaura.cl/ladra/#red',runScripts:'outside-only'});const w=d.window;
 w.fetch=async()=>({ok:true,json:async()=>rows});w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 if(saved)for(const [k,v] of Object.entries(saved))w.localStorage.setItem(k,v);
 w.eval(feedCode);w.eval(redCode);w.eval(code);await w.ladraDemo.ready;return d;
}
test('feed integra 56 publicaciones con fotos e interacciones compartidas, sin controles de autor',async()=>{
 const d=await app();const w=d.window;const posts=w.document.querySelectorAll('[data-post-id^="demo-post-"]');assert.equal(posts.length,56);assert.equal(w.auraLadraFeed.posts().filter(p=>p.demo).length,56);
 for(const post of posts){assert.equal(post.querySelectorAll('.fd-medio img').length,1);assert.ok(post.querySelector('.fd-texto').textContent.length>30);assert.equal(post.querySelectorAll('.fd-local,[data-feed-editar],[data-feed-eliminar]').length,0);assert.equal(post.querySelectorAll('[data-demo-follow]').length,1);assert.equal(post.querySelectorAll('[data-feed-social]').length,1);assert.equal(post.querySelectorAll('[data-feed-like],.fd-comentarios-toggle').length,0);}
 assert.equal(w.document.querySelector('[data-feed-lista]').textContent.includes('Guardada solo'),false);w.close();
});
test('seguir, recargar y dejar de seguir actualiza Mi red, feed y perfil',async()=>{
 let d=await app();let w=d.window;w.document.querySelector('.demo-community [data-demo-follow="demo-01"]').click();
 assert.equal(w.ladraDemo.seguidos().length,1);assert.equal(w.document.querySelector('[data-animal-group="seguidos"]').hidden,false);
 assert.equal(w.document.querySelectorAll('[data-animal-grid="seguidos"] [data-demo-profile="demo-01"]').length,1);
 assert.equal(w.document.querySelector('[data-post-id="demo-post-demo-01"] [data-demo-follow]').getAttribute('aria-pressed'),'true');
 const saved=Object.fromEntries(Object.keys(w.localStorage).map(k=>[k,w.localStorage.getItem(k)]));w.close();d=await app(saved);w=d.window;
 assert.equal(w.ladraDemo.seguidos().length,1);w.ladraDemo.abrir('demo-01');assert.equal(w.document.querySelector('.demo-profile [data-demo-follow]').textContent,'Siguiendo');assert.equal(w.document.querySelectorAll('.demo-profile .demo-badge').length,1);
 w.document.querySelector('.demo-profile [data-demo-follow]').click();assert.equal(w.ladraDemo.seguidos().length,0);assert.equal(w.document.querySelectorAll('[data-animal-grid="seguidos"] [data-demo-profile]').length,0);w.close();
});
test('seguimientos demo quedan separados por cuenta y no duplican mascotas',async()=>{
 const d=await app();const w=d.window;let user='cuenta-a';w.auraLadraRed={sesion:()=>({user:{id:user}})};w.ladraDemo.seguir('demo-02');assert.equal(w.ladraDemo.seguidos().length,1);
 user='cuenta-b';assert.equal(w.ladraDemo.seguidos().length,0);user='cuenta-a';assert.equal(w.ladraDemo.seguidos().length,1);w.ladraDemo.seguir('demo-02');assert.equal(w.ladraDemo.seguidos().length,0);assert.equal(w.ladraDemo.seguir('inexistente'),false);w.close();
});
test('Incorporar otras publicaciones conserva la tarjeta, el panel abierto y el texto sin enviar',async()=>{
 const d=await app(),w=d.window,lista=w.document.querySelector('[data-feed-lista]'),primera=lista.firstElementChild;
 const panel=w.document.createElement('section'),campo=w.document.createElement('textarea');panel.append(campo);primera.querySelector('[data-feed-social]').append(panel);campo.value='Sigo escribiendo';campo.focus();
 const post=w.ladraDemo.publicaciones.find(p=>p.id===primera.dataset.postId);w.ladraDemo.publicaciones.push({...post,id:'nueva-publicacion',texto:'Una nueva publicación',creado:'2026-12-03T16:00:00Z'});
 w.document.dispatchEvent(new w.Event('comunidad-demo:lista'));
 assert.equal(primera.isConnected,true);assert.equal(campo.value,'Sigo escribiendo');assert.equal(w.document.activeElement,campo);assert.equal(panel.hidden,false);
 assert.equal(lista.firstElementChild.dataset.postId,'nueva-publicacion');
 post.texto='Texto editado';w.document.dispatchEvent(new w.Event('comunidad-demo:lista'));assert.equal(primera.isConnected,false,'Una edición explícita sí actualiza su tarjeta');w.close();
});

 test('Historial fijo, con los últimos cuatro días cubiertos e IDs únicos',async()=>{
 const d=setup('dev.convergenciaaura.cl');await d.window.ladraDemo.ready;const posts=d.window.ladraDemo.publicaciones;
 for (const date of ['2026-11-30','2026-12-01','2026-12-02','2026-12-03']) assert.equal(posts.filter(p=>p.creado.startsWith(date)).length,2);
 assert.equal(new Set(posts.map(p=>p.id)).size,56);assert.equal(new Set(posts.map(p=>p.creado.slice(0,10))).size,52);
 assert.deepEqual([...new Set(posts.map(p=>p.creado.slice(0,7)))].sort(),['2026-09','2026-10','2026-11','2026-12']);
 for(const row of rows){assert.equal(posts.filter(p=>p.perfilId===row.id).length,row.publicaciones.length);d.window.ladraDemo.abrir(row.id);assert.equal(d.window.document.querySelectorAll('.demo-profile-post img').length,row.publicaciones.length);assert.equal(d.window.document.querySelectorAll('.demo-profile .demo-badge').length,1);}
 d.window.close();
 });

test('Cada oferta tiene foto propia, accesible y separada del retrato y del feed',async()=>{
 const d=setup('dev.convergenciaaura.cl');await d.window.ladraDemo.ready;
 for(const row of rows){
  assert.ok(row.oferta_foto);assert.notEqual(row.oferta_foto,row.foto);assert.ok(row.oferta_foto_alt.length>15);
  d.window.ladraDemo.abrir(row.id);const img=d.window.document.querySelector('.demo-offer-photo');assert.equal(new URL(img.src).pathname,'/ladra/'+row.oferta_foto);assert.equal(img.alt,row.oferta_foto_alt);
  assert.equal(d.window.document.querySelector('.demo-portrait').getAttribute('src'),new URL(row.foto,'https://dev.convergenciaaura.cl/ladra/').href);
  assert.equal(d.window.document.querySelectorAll('.demo-profile .demo-badge').length,1);
  const offer=[...d.window.ladraDemo.servicios,...d.window.ladraDemo.productos].find(s=>s.id===row.id);
  assert.equal(offer.foto_url||offer.foto_path,row.categoria==='Comida'?row.oferta_foto:new URL(row.oferta_foto,'https://dev.convergenciaaura.cl/ladra/').href);
 }
 assert.equal(d.window.ladraDemo.servicios.find(s=>s.id==='demo-19').modalidad,'domicilio');
 assert.equal(d.window.ladraDemo.servicios.find(s=>s.id==='demo-08').modalidad,'domicilio');
 assert.equal(d.window.ladraDemo.servicios.find(s=>s.id==='demo-04').modalidad,'aire_libre');d.window.close();
});

test('Todas las fotos de ofertas existen como WebP locales',async()=>{
 for(const row of rows){assert.match(row.oferta_foto,/^assets\/demo\/(servicio|producto)-\d{2}\.webp$/);const img=await readFile(new URL('../'+row.oferta_foto,import.meta.url));assert.equal(img.toString('ascii',0,4),'RIFF');assert.equal(img.toString('ascii',8,12),'WEBP');}
});
