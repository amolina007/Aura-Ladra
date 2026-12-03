(async () => {
  'use strict';
  const dialog = document.querySelector('[data-atenciones-dialog]'), db = window.auraLadraDb;
  if (!dialog || !db) return;
  const M = await import('./atenciones-modelo.mjs?v=1');
  const $ = s => dialog.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today = () => { const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10); };
  const dateLabel = d => new Date(d+'T12:00:00').toLocaleDateString('es-CL',{day:'numeric',month:'short',year:'numeric'});
  const form=$('[data-atenciones-form]'), petSelect=$('[data-atenciones-pet]'), message=$('[data-atenciones-message]');
  const history=$('[data-atenciones-history]'), shareForm=$('[data-atenciones-public]');
  let uid=null, epoch=0, pets=[], records=[], reviews=[], animal='', editing=null, uncertain=null, busy=false, loading=false, reviewsReady=false, sharing=null;
  let publicRows=[],publicLoading=false,publicEpoch=0,publicOwn=[],publicOwner=null;
  const say = (text,error=false) => {message.textContent=text;message.classList.toggle('is-error',error);};
  const rating = value => value ? `<span class="atencion-rating" aria-label="${value} de 5 estrellas">${'★'.repeat(value)}${'☆'.repeat(5-value)}</span>` : '';
  const cardBody = r => `<header><div><span class="atencion-kind">${esc(M.tipos[r.tipo])}</span><h3>${esc(r.centro)}</h3></div>${r.fecha?`<time datetime="${esc(r.fecha)}">${esc(dateLabel(r.fecha))}</time>`:''}</header>${r.profesional?`<p>Profesional: ${esc(r.profesional)}</p>`:''}${rating(r.valoracion)}${r.resena?`<p class="atencion-review">${esc(r.resena)}</p>`:''}`;
  function controls() {
    petSelect.disabled=loading||busy||!pets.length||!form.hidden||!shareForm.hidden;
    $('[data-atenciones-new]').disabled=loading||busy||!animal;
    $('[data-atenciones-close]').disabled=busy;
    $('[data-atenciones-fields]').disabled=busy;
    $('[data-atenciones-save]').disabled=busy;
    $('[data-atenciones-cancel]').disabled=busy;
    $('[data-atenciones-public-cancel]').disabled=busy;
    $('[data-atenciones-service]').disabled=busy||loading;
    $('[data-atenciones-publish]').disabled=busy||loading;
    dialog.querySelectorAll('[data-atencion-edit],[data-atencion-share],[data-atencion-unshare]').forEach(b=>{b.disabled=busy||loading;});
  }
  function render() {
    $('[data-atenciones-list]').innerHTML=records.length ? records.map(r=>{
      const review=reviews.find(v=>v.momento_id===r.id), published=review?.publicada;
      return `<article class="atencion-card">${cardBody(r)}<footer>${published?'<span class="atencion-public-state">Reseña publicada</span>':''}<button type="button" class="home-text-button" data-atencion-edit="${esc(r.id)}">Editar atención</button>${reviewsReady?`<button type="button" class="home-text-button" data-atencion-share="${esc(r.id)}">${published?'Actualizar reseña pública':'Publicar reseña'}</button>${published?`<button type="button" class="home-text-button" data-atencion-unshare="${esc(r.id)}">Retirar reseña</button>`:''}`:''}</footer></article>`;
    }).join('') : '<p class="home-private-note">Todavía no hay atenciones registradas para esta mascota.</p>';
    controls();
  }
  function clear() {
    pets=[];records=[];reviews=[];animal='';editing=null;uncertain=null;sharing=null;busy=false;loading=false;reviewsReady=false;
    form.reset();form.hidden=true;shareForm.hidden=true;history.hidden=false;petSelect.replaceChildren();$('[data-atenciones-list]').replaceChildren();$('[data-atenciones-public-preview]').replaceChildren();$('[data-atenciones-retry]').hidden=true;say('');controls();
  }
  async function fetchRecords(owner,pet,ticket) {
    const rows=[];
    for(let offset=0;;offset+=200){
      const response=await db.from('momentos').select('id,tipo,fecha,texto,visibilidad,creado_en,participantes:momentos_participantes(animal_id)')
        .eq('autor_id',owner).eq('tipo','cuidado').eq('visibilidad','privado').like('texto',M.prefijo+'%')
        .order('fecha',{ascending:false}).order('id',{ascending:false}).range(offset,offset+199);
      if(response.error)throw response.error;
      if(ticket!==epoch||uid!==owner)return null;
      rows.push(...(response.data||[]));
      if((response.data||[]).length<200)break;
    }
    return rows.filter(m=>(m.participantes||[]).some(p=>p.animal_id===pet)).map(M.leerAtencion).filter(Boolean);
  }
  async function refresh() {
    if(!uid||!animal||busy)return;
    const ticket=++epoch,owner=uid,pet=animal;
    loading=true;records=[];reviewsReady=false;render();say('Cargando historial…');$('[data-atenciones-retry]').hidden=true;
    try{
      const rows=await fetchRecords(owner,pet,ticket);if(!rows)return;
      const own=await db.from('resenas_atenciones').select('id,momento_id,servicio_id,publicada').eq('autor_id',owner);
      if(ticket!==epoch||uid!==owner)return;
      records=rows;reviews=own.data||[];reviewsReady=!own.error;
      say(own.error?'Historial cargado. La publicación de reseñas no está disponible ahora.':'');
    }catch{if(ticket===epoch){say('No pudimos cargar el historial. Reintenta antes de añadir una atención.',true);$('[data-atenciones-retry]').hidden=false;}}
    finally{if(ticket===epoch){loading=false;render();if(!$('[data-atenciones-retry]').hidden)$('[data-atenciones-new]').disabled=true;}}
  }
  async function open(pet) {
    if(busy)return;
    const ticket=++epoch;clear();loading=true;controls();say('Cargando tus mascotas…');if(!dialog.open)dialog.showModal();
    try{
      const auth=await db.auth.getSession();if(ticket!==epoch)return;if(auth.error)throw auth.error;
      const owner=auth.data?.session?.user?.id;if(!owner){say('Inicia sesión para guardar y consultar tus atenciones.',true);loading=false;controls();return;}uid=owner;
      const tree=await db.rpc('mi_arbol');if(ticket!==epoch||uid!==owner)return;if(tree.error)throw tree.error;
      pets=M.mascotasDelHistorial(tree.data);animal=pets.some(p=>p.ref_id===pet)?pet:pets[0]?.ref_id||'';
      petSelect.innerHTML=pets.map(p=>`<option value="${esc(p.ref_id)}">${esc(p.nombre)}</option>`).join('');petSelect.value=animal;loading=false;
      if(!animal){say('Agrega una mascota a tu cuenta para registrar sus atenciones.');controls();return;}
      await refresh();
    }catch{if(ticket===epoch){loading=false;say('No pudimos cargar tus mascotas. Cierra el historial y vuelve a abrirlo.',true);controls();}}
  }
  function showHistory() {form.hidden=true;shareForm.hidden=true;history.hidden=false;editing=null;sharing=null;form.reset();controls();}
  function edit(record=null) {
    if(busy||loading||!animal)return;
    form.reset();editing=record?.id||null;uncertain=null;say('');history.hidden=true;shareForm.hidden=true;form.hidden=false;
    $('[data-atenciones-form-title]').textContent=record?'Editar atención':'Nueva atención';
    form.elements.fecha.max=today();form.elements.fecha.value=record?.fecha||today();
    for(const key of ['tipo','centro','profesional','resena','valoracion'])if(record)form.elements[key].value=record[key]??'';
    controls();form.elements.centro.focus();
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy||loading||!uid||!pets.some(p=>p.ref_id===animal))return;
    const values=new FormData(form),data={fecha:String(values.get('fecha')||''),tipo:String(values.get('tipo')||''),centro:String(values.get('centro')||''),profesional:String(values.get('profesional')||''),resena:String(values.get('resena')||''),valoracion:values.get('valoracion')?Number(values.get('valoracion')):null};
    const error=M.validarAtencion(data);if(error){say(error,true);return;}
    const text=M.serializarAtencion(data),owner=uid,pet=animal,ticket=epoch;
    busy=true;controls();say('Guardando atención…');
    try{
      let id=editing;
      if(uncertain){const rows=await fetchRecords(owner,pet,ticket);if(!rows)return;id=rows.find(r=>r.texto===uncertain.text&&r.fecha===uncertain.fecha)?.id||id;}
      uncertain={text,fecha:data.fecha};
      const response=id?await db.rpc('arbol_editar_momento',{p_id:id,p_tipo:'cuidado',p_fecha:data.fecha,p_texto:text,p_visibilidad:'privado'}):await db.rpc('arbol_registrar_momento',{p_tipo:'cuidado',p_fecha:data.fecha,p_texto:text,p_visibilidad:'privado',p_participantes:[{t:'animal',id:pet}]});
      if(response.error)throw response.error;if(ticket!==epoch||uid!==owner)return;
      id=id||response.data;if(!id)throw Error('Sin confirmación');
      records=records.filter(r=>r.id!==id);records.push({...data,id,texto:text});records.sort((a,b)=>b.fecha.localeCompare(a.fecha));
      uncertain=null;showHistory();say('Atención guardada · privada');render();
      document.dispatchEvent(new CustomEvent('atenciones:actualizadas'));document.dispatchEvent(new CustomEvent('experiencia:actualizada'));
    }catch{if(ticket===epoch&&uid===owner)say('No pudimos confirmar el guardado. Conservamos los datos para que puedas reintentar.',true);}
    finally{if(ticket===epoch&&uid===owner){busy=false;controls();}}
  });
  async function prepareShare(record) {
    if(busy||loading||!reviewsReady)return;
    if(!record.valoracion||!record.resena.trim()){say('Añade una valoración y una reseña antes de publicarla.',true);return;}
    sharing=record;history.hidden=true;form.hidden=true;shareForm.hidden=false;say('');
    $('[data-atenciones-public-preview]').innerHTML=cardBody({...record,fecha:null,profesional:''});
    const select=$('[data-atenciones-service]');select.innerHTML='<option value="">Sin vincular a un servicio de Ladra</option>';
    const ticket=epoch;loading=true;controls();
    try{
      const result=await db.from('servicios').select('id,titulo,prestador').eq('publicado',true).order('titulo');
      if(ticket!==epoch)return;if(result.error)throw result.error;
      select.innerHTML+=defaultOptions(result.data||[]);
      select.value=reviews.find(r=>r.momento_id===record.id)?.servicio_id||'';
    }catch{if(ticket===epoch)say('No pudimos cargar los servicios. Puedes publicar la reseña con el nombre del centro.');}
    finally{if(ticket===epoch){loading=false;controls();}}
  }
  function defaultOptions(rows) {return rows.map(s=>`<option value="${esc(s.id)}">${esc(s.prestador)} · ${esc(s.titulo)}</option>`).join('');}
  shareForm.addEventListener('submit',async event=>{
    event.preventDefault();if(busy||loading||!sharing||!uid)return;
    const ticket=epoch,owner=uid,r=sharing;busy=true;controls();say('Publicando reseña…');
    try{
      const result=await db.rpc('publicar_resena_atencion',{p_momento_id:r.id,p_texto_esperado:r.texto,p_servicio_id:shareForm.elements.servicio_id.value||null,p_publicar:true});
      if(result.error)throw result.error;if(ticket!==epoch||uid!==owner)return;
      showHistory();busy=false;await refresh();say('Reseña publicada en Servicios. Tu historial continúa privado.');void loadPublic(true);
    }catch{if(ticket===epoch&&uid===owner)say('No pudimos publicar la reseña. Revisa que la atención no haya cambiado e inténtalo de nuevo.',true);}
    finally{if(uid===owner){busy=false;controls();}}
  });
  async function unshare(record) {
    if(busy||loading)return;const owner=uid,ticket=epoch;busy=true;controls();say('Retirando reseña…');
    try{
      const result=await db.rpc('publicar_resena_atencion',{p_momento_id:record.id,p_texto_esperado:record.texto,p_servicio_id:null,p_publicar:false});
      if(result.error)throw result.error;if(ticket!==epoch||uid!==owner)return;
      reviews.forEach(r=>{if(r.momento_id===record.id)r.publicada=false;});render();say('Reseña retirada de Servicios. La atención sigue en tu historial privado.');void loadPublic(true);
    }catch{if(ticket===epoch&&uid===owner)say('No pudimos retirar la reseña. Inténtalo nuevamente.',true);}
    finally{if(ticket===epoch&&uid===owner){busy=false;controls();}}
  }
  document.addEventListener('click',event=>{const b=event.target.closest('[data-open-atenciones]');if(b&&!b.disabled)void open(b.dataset.openAtenciones);});
  dialog.addEventListener('click',event=>{
    if(busy)return;
    if(event.target.closest('[data-atenciones-close]')){epoch++;clear();dialog.close();}
    if(event.target.closest('[data-atenciones-new]'))edit();
    if(event.target.closest('[data-atenciones-cancel],[data-atenciones-public-cancel]')){showHistory();say('');void refresh();}
    if(event.target.closest('[data-atenciones-retry]'))void refresh();
    const editButton=event.target.closest('[data-atencion-edit]');if(editButton)edit(records.find(r=>r.id===editButton.dataset.atencionEdit));
    const shareButton=event.target.closest('[data-atencion-share]');if(shareButton)void prepareShare(records.find(r=>r.id===shareButton.dataset.atencionShare));
    const unshareButton=event.target.closest('[data-atencion-unshare]');if(unshareButton)void unshare(records.find(r=>r.id===unshareButton.dataset.atencionUnshare));
  });
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();else{epoch++;clear();}});
  petSelect.addEventListener('change',()=>{if(!busy&&!loading){animal=petSelect.value;showHistory();void refresh();}});
  db.auth.onAuthStateChange((_event,next)=>{const id=next?.user?.id||null;if(uid!==null&&id!==uid){epoch++;publicEpoch++;publicOwn=[];publicOwner=null;publicLoading=false;document.querySelectorAll('[data-public-review-remove]').forEach(b=>b.remove());clear();if(dialog.open)dialog.close();}uid=id;});
  window.auraLadraAtenciones={abrir:open};
  const publicRoot=document.querySelector('[data-public-reviews]'), publicMessage=document.querySelector('[data-public-reviews-message]');
  async function loadPublic(reset=false) {
    if(!publicRoot)return;if(publicLoading&&!reset)return;
    const ticket=++publicEpoch,offset=reset?0:publicRows.length;publicLoading=true;if(reset){publicRows=[];publicRoot.replaceChildren();}
    publicMessage.textContent='Cargando reseñas…';document.querySelector('[data-public-reviews-retry]').hidden=true;
    try{
      const auth=await db.auth.getSession();if(ticket!==publicEpoch)return;
      publicOwner=auth.data?.session?.user?.id||null;publicOwn=[];
      if(publicOwner){const own=await db.from('resenas_atenciones').select('id,momento_id,publicada').eq('autor_id',publicOwner);if(ticket!==publicEpoch)return;publicOwn=own.data||[];}
      const result=await db.rpc('listar_resenas_servicios',{p_limite:20,p_desde:offset});if(ticket!==publicEpoch)return;if(result.error)throw result.error;
      publicRows.push(...(result.data||[]));
      publicRoot.innerHTML=publicRows.length?publicRows.map(r=>`<article class="atencion-card">${cardBody({tipo:r.tipo,centro:r.centro,valoracion:r.valoracion,resena:r.comentario})}<p class="home-private-note">Persona de la comunidad</p><footer>${r.servicio_id?`<button type="button" class="text-button" data-service-open="${esc(r.servicio_id)}">Ver servicio</button>`:''}${publicOwn.some(o=>o.id===r.id)?`<button type="button" class="text-button" data-public-review-remove="${esc(r.id)}">Retirar mi reseña</button>`:''}</footer></article>`).join(''):'<p class="home-private-note">Todavía no hay reseñas compartidas.</p>';
      document.querySelector('[data-public-reviews-more]').hidden=(result.data||[]).length<20;publicMessage.textContent='';
    }catch{if(ticket===publicEpoch){publicMessage.textContent='No pudimos cargar las reseñas.';document.querySelector('[data-public-reviews-retry]').hidden=false;}}
    finally{if(ticket===publicEpoch)publicLoading=false;}
  }
  publicRoot?.addEventListener('click',async event=>{
    const button=event.target.closest('[data-public-review-remove]'),owned=publicOwn.find(r=>r.id===button?.dataset.publicReviewRemove);
    if(!button||!owned||button.disabled)return;button.disabled=true;const owner=publicOwner;
    try{const result=await db.rpc('publicar_resena_atencion',{p_momento_id:owned.momento_id,p_texto_esperado:null,p_servicio_id:null,p_publicar:false});if(result.error)throw result.error;await loadPublic(true);}
    catch{if(owner===publicOwner){publicMessage.textContent='No pudimos retirar la reseña. Inténtalo nuevamente.';button.disabled=false;}}
  });
  document.querySelector('[data-public-reviews-more]')?.addEventListener('click',()=>void loadPublic());
  document.querySelector('[data-public-reviews-retry]')?.addEventListener('click',()=>void loadPublic(true));
  document.addEventListener('vista:cambio',event=>{if(event.detail?.vista==='servicios')void loadPublic(true);});
  if(location.hash==='#servicios')void loadPublic(true);
})().catch(error=>console.warn('No se pudo iniciar el historial de atenciones:',error?.message||error));
