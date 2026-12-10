// Catálogo ficticio exclusivo de dev. No crea identidades Auth, mensajes ni puntos.
(() => {
  'use strict';
  const enabled = ['dev.convergenciaaura.cl','dev--auraladra-convergencia-aura.netlify.app','localhost','127.0.0.1'].includes(location.hostname);
  const api = window.ladraDemo = { personas: [], servicios: [], productos: [], publicaciones: [], seguidos: () => [], ready: Promise.resolve() };
  if (!enabled) return;
  const linkedPet = new URLSearchParams(location.search).get('ficha') || '';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => '$' + Number(n).toLocaleString('es-CL');
  const photo = p => new URL(p.foto, document.baseURI).href;
  const ofertaPhoto = p => photo({foto:p.oferta_foto || p.producto_foto || p.foto});
  const publicaciones = p => (Array.isArray(p.publicaciones) ? p.publicaciones : [p.publicacion]).filter(Boolean);
  const key = () => 'ladra.demo.seguidos.v1.' + (window.auraLadraRed?.sesion?.()?.user?.id || 'visitante');
  const followed = () => { try { const ids=JSON.parse(localStorage.getItem(key()) || '[]'); return new Set(Array.isArray(ids) ? ids.filter(id=>api.personas.some(p=>p.id===id)) : []); } catch { return new Set(); } };
  api.seguidos = () => api.personas.filter(p=>followed().has(p.id));
  const followButton = p => `<button type="button" class="demo-follow" data-demo-follow="${esc(p.id)}" aria-label="${followed().has(p.id) ? 'Dejar de seguir' : 'Seguir'} a ${esc(p.mascota)}" aria-pressed="${followed().has(p.id)}">${followed().has(p.id) ? 'Siguiendo' : 'Seguir'}</button>`;
  api.botonSeguir = p => { const box=document.createElement('div');box.innerHTML=followButton(p);return box.firstElementChild; };
  const card = p => `<article class="demo-person"><button type="button" class="demo-person-open" data-demo-profile="${esc(p.id)}"><img src="${esc(photo(p))}" alt="${esc(p.nombre)} y ${esc(p.mascota)}" loading="lazy"><span class="demo-person-body"><strong>${esc(p.mascota)}</strong><span>${esc(p.nombre)}</span><small>${esc(p.zona)}</small></span></button><div class="demo-follow-row">${followButton(p)}</div></article>`;
  api.tarjeta = p => { const box=document.createElement('div');box.innerHTML=card(p);return box.firstElementChild; };
  const notifyFollow = () => {
    const ids=followed();
    document.querySelectorAll('[data-demo-follow]').forEach(b=>{ const p=api.personas.find(p=>p.id===b.dataset.demoFollow); if(!p)return;const on=ids.has(p.id);b.textContent=on?'Siguiendo':'Seguir';b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',`${on?'Dejar de seguir':'Seguir'} a ${p.mascota}`); });
    document.dispatchEvent(new Event('comunidad-demo:cambio'));
  };
  api.seguir = id => {
    if (!api.personas.some(p=>p.id===id)) return false;
    const ids=followed();if(ids.has(id))ids.delete(id);else ids.add(id);
    try { localStorage.setItem(key(),JSON.stringify([...ids])); } catch { return false; }
    notifyFollow();return true;
  };
  window.addEventListener('storage',e=>{if(e.key===key() || e.key===null)notifyFollow();});
  document.addEventListener('sesion:cambio',notifyFollow);
  let accountKey=key();
  document.addEventListener('red:cambio',()=>{const next=key();if(next!==accountKey){accountKey=next;notifyFollow();}});
  let dialog;
  api.abrir = id => {
    const p = api.personas.find(p => p.id === id);
    if (!p) return;
    if (!dialog) {
      dialog = document.createElement('dialog'); dialog.className = 'demo-profile';
      dialog.setAttribute('aria-labelledby','demo-profile-name'); document.body.append(dialog);
      dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-demo-close]')) dialog.close(); });
    }
    dialog.innerHTML = `<button class="demo-close" aria-label="Cerrar perfil" data-demo-close>×</button><img class="demo-portrait" src="${esc(photo(p))}" alt="${esc(p.nombre)} junto a ${esc(p.mascota)}"><div class="demo-profile-body"><div class="demo-profile-heading"><h2 id="demo-profile-name">${esc(p.nombre)}</h2><span class="demo-badge">Demo</span></div><p class="demo-muted">${esc(p.zona)} · Maipú</p><h3>Mi mascota</h3><div class="demo-pet-line"><img src="${esc(photo(p))}" alt="${esc(p.mascota)}"><div><strong>${esc(p.mascota)}</strong><p class="demo-muted">${p.especie === 'gato' ? 'Gato' : 'Perro'} · ${esc(p.zona)}</p></div></div>${followButton(p)}<h3>${esc(p.negocio)}</h3><img class="demo-offer-photo" src="${esc(ofertaPhoto(p))}" alt="${esc(p.oferta_foto_alt || p.oferta)}" loading="lazy"><p>${esc(p.categoria)}</p><div class="demo-offer"><strong>${esc(p.oferta)}</strong><span>${money(p.precio)}</span></div><p class="demo-muted">${esc(p.oferta_descripcion || (p.categoria === 'Comida' ? 'Porciones pequeñas, ingredientes simples y entrega coordinada en el barrio.' : 'Atención personalizada, con horario acordado y cuidado para cada mascota.'))}</p></div>`;
    const gallery=document.createElement('section');gallery.className='demo-posts';gallery.setAttribute('aria-label','Publicaciones de '+p.nombre);
    const heading=document.createElement('h3');heading.textContent='Publicaciones';gallery.append(heading);
    for(const post of [...publicaciones(p)].sort((a,b)=>Date.parse(b.creado_en)-Date.parse(a.creado_en))){
      const article=document.createElement('article');article.className='demo-profile-post';
      const img=document.createElement('img');img.src=photo({foto:post.foto_nueva||post.foto||p.foto});img.alt=post.foto_alt||p.nombre+' con '+p.mascota;img.loading='lazy';
      const text=document.createElement('p');text.textContent=post.texto;
      const date=document.createElement('time');date.dateTime=post.creado_en;date.textContent=new Date(post.creado_en).toLocaleDateString('es-CL',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Santiago'});
      article.append(img,text,date);gallery.append(article);
      if(window.auraLadraDb){
        const i=publicaciones(p).indexOf(post),clave=`demo-post-${p.id}${i===0?'':'-'+post.id}`;
        const social=document.createElement('div');article.append(social);
        setTimeout(()=>import('./feed-interacciones-ui.mjs?v=contadores-20261208').then(m=>m.montarInteracciones(social,{sitio:'ladra',publicacion_id:clave,demo_clave:clave},window.auraLadraDb)).catch(()=>{social.textContent='No se pudieron cargar las interacciones.';}),0);
      }
    }
    dialog.querySelector('.demo-profile-body').append(gallery);
    if (!dialog.open) dialog.showModal();
  };
  document.addEventListener('click', e => { const follow=e.target.closest('[data-demo-follow]'); if(follow){if(!api.seguir(follow.dataset.demoFollow)){follow.textContent='No se pudo guardar';}return;} const b = e.target.closest('[data-demo-profile]'); if (b) api.abrir(b.dataset.demoProfile); });
  api.ready = fetch(new URL('data/comunidad-demo.json', document.baseURI)).then(r => {if (!r.ok) throw Error('Catálogo no disponible');return r.json();}).then(rows => {
    api.personas = rows;
    api.publicaciones = rows.flatMap(p=>publicaciones(p).map((post,i)=>({id:`demo-post-${p.id}${i===0?'':'-'+post.id}`,demo:true,perfilId:p.id,tipo:'post',autor:p.nombre,mascota:{id:p.id,nombre:p.mascota,especie:p.especie,foto_url:photo(p)},imagen:photo({foto:post.foto_nueva||post.foto||p.foto}),foto_alt:post.foto_alt,texto:post.texto,creado:post.creado_en,likes:0})));
    const cats = {Veterinaria:'veterinaria',Peluquería:'estetica',Paseos:'paseos',Cuidado:'cuidado'};
    api.servicios = rows.filter(p => p.categoria !== 'Comida').map(p => ({id:p.id,propietario_id:p.id,publicado:true,titulo:p.oferta,prestador:p.negocio,categoria:cats[p.categoria],zona:p.zona,modalidad:p.oferta_modalidad || (p.categoria === 'Paseos' ? 'aire_libre' : 'local'),precio_clp:p.precio,precio_tipo:'desde',foto_url:ofertaPhoto(p),foto_alt:p.oferta_foto_alt || p.oferta,descripcion:p.oferta_descripcion || p.oferta}));
    api.productos = rows.filter(p => p.categoria === 'Comida').map(p => ({id:p.id,vendedor_alias:p.negocio,titulo:p.oferta,descripcion:p.oferta,categoria:'alimento',condicion:'nuevo',precio_clp:p.precio,comuna:'Maipú',entrega:'Coordinada en el barrio',foto_path:p.oferta_foto || p.producto_foto || p.foto,stock:8,estado:'publicado',variantes:'Porción individual'}));
    const parent = document.querySelector('[data-animal-group="descubrir"]');
    if (parent) {
      const section = document.createElement('section');section.className='demo-community';section.setAttribute('aria-label','Personas y mascotas');parent.append(section);
      const render = () => {
        const form = document.querySelector('[data-desc-filtros]');const q = (form?.elements.q.value || '').toLocaleLowerCase('es');const zone=(form?.elements.zona.value||'').toLocaleLowerCase('es');const species=form?.elements.especie.value;
        const filtered=rows.filter(p => `${p.nombre} ${p.mascota} ${p.categoria}`.toLocaleLowerCase('es').includes(q) && `${p.zona} Maipú`.toLocaleLowerCase('es').includes(zone) && (!species || p.especie === species));
        section.innerHTML=`<h3>Personas y mascotas</h3><div class="demo-grid">${filtered.map(card).join('')}</div>`;
      };
      render();const form=document.querySelector('[data-desc-filtros]');form?.addEventListener('input',render);form?.addEventListener('change',render);form?.addEventListener('reset',()=>setTimeout(render,0));
    }
    notifyFollow();document.dispatchEvent(new Event('comunidad-demo:lista'));
  }).catch(() => {}).then(() => {
    if (!/^demo-\d+$/.test(linkedPet)) return;
    if (api.personas.some(({ id }) => id === linkedPet)) api.abrir(linkedPet);
    else {
      const message = document.querySelector('[data-linked-pet-message]');
      if (message) message.hidden = false;
    }
  });
})();
