// El operador se valida en el servidor. Su sesión de retorno solo vive en memoria.
(() => {
 'use strict';
 const db=window.coreDb, $=s=>document.querySelector(`[data-demo-${s}]`);
 const dev=['dev.convergenciaaura.cl','dev.core.convergenciaaura.cl','dev--convergencia-aura-core.netlify.app'].includes(location.hostname);
 let operator=null,specs=[],records=[],busy=false;
 const status=t=>$('status').textContent=t;
 function deny(){ $('panel').hidden=true;$('denied').hidden=false;status(''); }
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function call(body){
  const {data,error}=await operator.auth.getSession();if(error||!data.session)throw Error('Vuelve a iniciar sesión con tu cuenta de propietario.');
  const r=await fetch('https://utilbunuziotzumuiayu.supabase.co/functions/v1/aura-demo-dev',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify(body),cache:'no-store'});
  const v=await r.json();if(!r.ok)throw Error(v.error||'No se pudo completar la operación');return v;
 }
 async function refresh(){records=(await call({accion:'listar'})).cuentas;render();}
 function render(){
  $('list').innerHTML=specs.map(p=>{const r=records.find(r=>r.clave===p.clave);const foto=r?db.storage.from('core-avatars').getPublicUrl(`${r.identidad_id}/avatar.webp`).data.publicUrl:new URL(`assets/demo/${p.foto}`,location.href).href;return `<article class="demo-account"><img src="${esc(foto)}" alt="${esc(p.nombre)}" loading="lazy"><div class="demo-account-body"><h2>${esc(p.nombre)}<span>Demo</span></h2><small>@${esc(p.alias)}</small><button data-demo-enter="${esc(p.clave)}" ${r&&!busy?'':'disabled'}>Entrar</button></div></article>`;}).join('');
  $('prepare').hidden=records.length===24;$('prepare').disabled=busy;status(`${records.length} de 24 cuentas listas`);
 }
 $('prepare').addEventListener('click',async()=>{
  if(busy)return;busy=true;render();
  let failure='';
  try{for(const p of specs){status(`Preparando ${p.nombre}…`);await call({accion:'preparar',clave:p.clave});await refresh();}status('24 cuentas listas');}catch(e){failure=e.message;}finally{busy=false;render();if(failure)status(failure);}
 });
 $('list').addEventListener('click',async e=>{
  const b=e.target.closest('[data-demo-enter]');if(!b||busy)return;busy=true;b.disabled=true;
  const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;
  try{const v=await call({accion:'entrar',clave:b.dataset.demoEnter,destino:$('site').value});const link=new URL(v.enlace);if(link.origin!=='https://utilbunuziotzumuiayu.supabase.co'||link.pathname!=='/auth/v1/verify')throw Error('Enlace no válido');if(!tab)throw Error('Permite abrir la pestaña para continuar.');tab.location.replace(link.href);$('restore').hidden=false;status('Cuenta demo abierta.');}catch(e){tab?.close();status(e.message);}finally{busy=false;b.disabled=false;}
 });
 $('restore').addEventListener('click',async()=>{
  try{const {data,error}=await operator.auth.getSession();if(error||!data.session)throw Error('Vuelve a iniciar sesión en Core.');const restored=await db.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});if(restored.error)throw restored.error;await db.auth.startAutoRefresh();status('Tu cuenta está activa de nuevo.');$('restore').hidden=true;}catch(e){status(e.message);}
 });
 async function start(){
  if(!dev||!db)return deny();
  try{
   const {data,error}=await db.auth.getSession();if(error||!data.session)return deny();
   const permission=await db.rpc('exp_admin_acceso');if(permission.error||permission.data!==true)return deny();
   operator=window.supabase.createClient(db.supabaseUrl,db.supabaseKey,{db:{schema:'core'},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:`demo-operator-${crypto.randomUUID()}`}});
   const saved=await operator.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});if(saved.error)throw saved.error;await db.auth.stopAutoRefresh();
   const response=await fetch(new URL('assets/demo/personas.json',location.href));if(!response.ok)throw Error('No se pudo cargar el catálogo.');specs=await response.json();await refresh();$('panel').hidden=false;
  }catch(e){status(e.message);}
 }
 start();
})();
