// Reutiliza la sesión compartida de Ladra. Las operaciones administrativas siguen en Core.
(() => {
 const db=window.auraLadraDb;if(!db)return;
 window.coreDb={auth:db.auth,storage:db.storage,supabaseUrl:db.supabaseUrl,supabaseKey:db.supabaseKey,rpc:(name,args)=>db.schema('core').rpc(name,args)};
})();
