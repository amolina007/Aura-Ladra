(() => {
 const db=window.auraLadraDb,link=document.querySelector('[data-demo-selector]');if(!db||!link)return;let generation=0;
 const check=async session=>{const n=++generation;link.hidden=true;if(!session?.user)return;try{const {data,error}=await db.schema('core').rpc('exp_admin_acceso');if(n===generation)link.hidden=!!error||data!==true;}catch{link.hidden=true;}};
 db.auth.onAuthStateChange((_e,session)=>queueMicrotask(()=>check(session)));const initial=generation;db.auth.getSession().then(({data})=>{if(initial===generation)check(data.session);});
})();
