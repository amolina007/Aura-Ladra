export const etiquetasCuidado={comida:'Comida',paseo:'Paseo',cepillado:'Cepillado'};
export const claveRutina='ladra_cuidados_v1';
export const diasSemana=[{valor:1,corto:'L',nombre:'Lunes'},{valor:2,corto:'M',nombre:'Martes'},{valor:3,corto:'X',nombre:'Miércoles'},{valor:4,corto:'J',nombre:'Jueves'},{valor:5,corto:'V',nombre:'Viernes'},{valor:6,corto:'S',nombre:'Sábado'},{valor:7,corto:'D',nombre:'Domingo'}];
export const horaValida=hora=>typeof hora==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora);
export function normalizarRutina(value={}){
 const numero=(key,fallback,min,max)=>Number.isInteger(value?.[key])&&value[key]>=min&&value[key]<=max?value[key]:fallback;
 const plan={comida:numero('comida',2,0,6),paseo:numero('paseo',1,0,6),paseo_minutos:numero('paseo_minutos',20,20,600),cepillado:numero('cepillado',0,0,6)};
 plan.dias=Object.fromEntries(Object.keys(etiquetasCuidado).map(key=>[key,Array.isArray(value?.dias?.[key])?[...new Set(value.dias[key].filter(d=>Number.isInteger(d)&&d>=1&&d<=7))].sort((a,b)=>a-b):[1,2,3,4,5,6,7]]));
 plan.horarios_comida=Array.from({length:Math.max(plan.comida,Math.min(value?.horarios_comida?.length||0,6))},(_,i)=>horaValida(value?.horarios_comida?.[i])?value.horarios_comida[i]:'');
 return plan;
}
export function rutinaCuidados(usuario,animalId){return normalizarRutina(usuario?.user_metadata?.[claveRutina]?.[animalId]);}
export function cuidadoProgramado(plan,tarea,fecha=fechaLocal()){
 const dia=new Date(fecha+'T12:00:00').getDay()||7;
 return plan[tarea]>0&&plan.dias[tarea].includes(dia);
}
export function fechaLocal(date=new Date()){
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function fechaCuidadoValida(fecha,hoy=fechaLocal()){
 if(typeof fecha!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||fecha<'1990-01-01'||fecha>hoy)return false;
 const date=new Date(fecha+'T12:00:00');
 return Number.isFinite(date.getTime())&&fechaLocal(date)===fecha;
}
export function cuidadosDelDia(estado,animalId,plan,dia=fechaLocal()){
 return Object.keys(etiquetasCuidado).flatMap(tarea=>{
  const programado=cuidadoProgramado(plan,tarea,dia);
  const anteriores=(estado?.momentos||[]).filter(m=>m.es_mio&&m.fecha===dia&&participa(m,animalId)&&cuidadoDelMomento(m)===tarea);
  const turnos=anteriores.map(m=>Number(campo(m.texto,'Turno'))||1).filter(n=>Number.isInteger(n)&&n>=1&&n<=6);
  const total=Math.max(programado?plan[tarea]:0,...turnos,tarea==='paseo'?Math.min(6,paseosCumplidos(estado,animalId,plan.paseo_minutos,dia)):0);
  return Array.from({length:total},(_,i)=>({tarea,turno:i+1,total}));
 });
}
export function campo(texto,nombre){
 const linea=String(texto||'').split('\n').find(l=>l.startsWith(nombre+':'));
 return linea?linea.slice(nombre.length+1).trim():'';
}
export function mascotasDisponibles(estado){return (estado?.integrantes||[]).filter(p=>p.clase==='animal'&&!p.oculta&&!p.memoria&&(p.propio||(p.relaciones||[]).some(r=>r.estado==='confirmado'&&['familia','tutor','cuidador'].includes(r.tipo))));}
export function participa(momento,animalId){return (momento.participantes||[]).some(p=>p.clave==='animal:'+animalId);}
export function cuidadoDelMomento(m){return Object.keys(etiquetasCuidado).find(k=>campo(m.texto,'Cuidado')===etiquetasCuidado[k])||null;}
export function registros(estado,animalId){return (estado?.momentos||[]).filter(m=>m.es_mio&&(!animalId||participa(m,animalId))&&!(cuidadoDelMomento(m)&&campo(m.texto,'Estado')==='pendiente')).sort((a,b)=>`${b.fecha || ''}${b.creado_en || ''}`.localeCompare(`${a.fecha || ''}${a.creado_en || ''}`));}
export function cuidadoActual(estado,animalId,tarea,dia=fechaLocal(),turno=1){
 return (estado?.momentos||[]).filter(m=>m.es_mio&&m.fecha===dia&&participa(m,animalId)&&cuidadoDelMomento(m)===tarea&&(Number(campo(m.texto,'Turno'))||1)===turno).sort((a,b)=>String(b.creado_en).localeCompare(String(a.creado_en)))[0]||null;
}
export function segundosPaseo(momento){
 const exacto=campo(momento.texto,'Tiempo exacto');
 if(exacto){const partes=exacto.split(':').map(Number);return partes.length>=2&&partes.length<=3&&partes.every(n=>Number.isInteger(n)&&n>=0)?partes.reduce((s,n)=>s*60+n,0):0;}
 return (Number.parseInt(campo(momento.texto,'Duración'),10)||0)*60;
}
export function paseosCumplidos(estado,animalId,minutos=20,dia=fechaLocal()){
 return registros(estado,animalId).filter(m=>m.tipo==='paseo'&&m.fecha===dia&&segundosPaseo(m)>=minutos*60).length;
}
export function constancia(estado,animalId,hoy=new Date()){
 const fecha=fechaLocal(hoy),lunes=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate(),12);
 lunes.setDate(lunes.getDate()-((lunes.getDay()+6)%7));
 const diasConActividad=new Set(registros(estado,animalId).map(m=>m.fecha));
 return Array.from({length:7},(_,i)=>{const d=new Date(lunes);d.setDate(d.getDate()+i);const iso=fechaLocal(d);return {fecha:iso,letra:['L','M','M','J','V','S','D'][i],futuro:iso>fecha,activo:iso<=fecha&&diasConActividad.has(iso),hoy:iso===fecha};});
}
export function reloj(segundos){const n=Math.max(0,Math.floor(segundos));return (n>=3600?String(Math.floor(n/3600)).padStart(2,'0')+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
export function posicionValida(p){return p&&Number.isFinite(p.latitud)&&Math.abs(p.latitud)<=90&&Number.isFinite(p.longitud)&&Math.abs(p.longitud)<=180;}
export function crearPaseo({storage,ahora=()=>Date.now()}={}){
 let usuario=null,paseo=null,persistido=true;
 const clave=u=>'ladra.paseo.activo.v1.'+u;
 function guardar(){try{if(!storage)throw Error('Sin almacenamiento');if(usuario&&paseo)storage.setItem(clave(usuario),JSON.stringify(paseo));persistido=true;}catch{persistido=false;}}
 function cambiarCuenta(uid){
  if(usuario===uid&&paseo)return;
  if(usuario&&usuario!==uid){try{storage?.removeItem(clave(usuario));}catch{/* El borrador deja de mostrarse aunque falle el almacenamiento. */}}
  usuario=uid||null;paseo=null;if(!usuario)return;
  try{const p=JSON.parse(storage?.getItem(clave(usuario))||'null');if(p?.usuario===usuario&&typeof p.animalId==='string'&&Number.isFinite(p.inicio)&&p.inicio<=ahora()+60000&&Number.isFinite(p.acumulado)&&p.acumulado>=0&&typeof p.pausado==='boolean'&&(p.pausado?p.desde===null:Number.isFinite(p.desde))&&(p.fin===null||Number.isFinite(p.fin))){paseo=p;if(!posicionValida(p.posicion))paseo.posicion=null;}}catch{/* Un borrador ilegible no se usa como actividad. */}
 }
 const segundos=()=>paseo?Math.floor((paseo.acumulado+(!paseo.pausado?Math.max(0,ahora()-paseo.desde):0))/1000):0;
 function empezar(uid,animalId){if(!uid||!animalId)throw Error('Elige una mascota con tu sesión.');if(usuario!==uid)cambiarCuenta(uid);if(paseo)return paseo;paseo={usuario:uid,animalId,inicio:ahora(),desde:ahora(),acumulado:0,pausado:false,fin:null,posicion:null};guardar();return paseo;}
 function pausar(){if(!paseo||paseo.pausado)return;paseo.acumulado+=Math.max(0,ahora()-paseo.desde);paseo.desde=null;paseo.pausado=true;guardar();}
 function reanudar(){if(!paseo||!paseo.pausado)return;paseo.desde=ahora();paseo.pausado=false;paseo.fin=null;guardar();}
 function terminar(){if(!paseo)return;pausar();paseo.fin=ahora();guardar();return paseo;}
 function ubicar(p,uid,inicio){if(!paseo||uid!==usuario||paseo.inicio!==inicio||!posicionValida(p))return false;paseo.posicion={latitud:p.latitud,longitud:p.longitud,precision:Number.isFinite(p.precision)?p.precision:null};guardar();return true;}
 function descartar(){if(usuario){try{storage?.removeItem(clave(usuario));}catch{}}paseo=null;}
 return {cambiarCuenta,empezar,pausar,reanudar,terminar,ubicar,descartar,segundos,actual:()=>paseo,persistido:()=>persistido};
}
