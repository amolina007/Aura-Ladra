export const etiquetasCuidado={comida:'Comida',paseo:'Paseo',cepillado:'Cepillado',bano:'Baño'};
export const claveRutina='ladra_cuidados_v1';
export const diasSemana=[{valor:1,corto:'L',nombre:'Lunes'},{valor:2,corto:'M',nombre:'Martes'},{valor:3,corto:'X',nombre:'Miércoles'},{valor:4,corto:'J',nombre:'Jueves'},{valor:5,corto:'V',nombre:'Viernes'},{valor:6,corto:'S',nombre:'Sábado'},{valor:7,corto:'D',nombre:'Domingo'}];
export const horaValida=hora=>typeof hora==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora);
export const maxHabitosPropios=8;
export const nombreHabito=valor=>typeof valor==='string'?valor.trim().replace(/\s+/g,' ').slice(0,50):'';
const idHabitoPropio=id=>/^habito_[\da-f-]{36}$/.test(id);
export function habitosRutina(plan){
 return {...etiquetasCuidado,...plan.propios};
}
export function normalizarRutina(value={}){
 const numero=(key,fallback,min,max)=>Number.isInteger(value?.[key])&&value[key]>=min&&value[key]<=max?value[key]:fallback;
 const propios=Object.fromEntries(Object.entries(value?.propios||{}).filter(([id,nombre])=>idHabitoPropio(id)&&nombreHabito(nombre)).slice(0,maxHabitosPropios).map(([id,nombre])=>[id,nombreHabito(nombre)]));
 const plan={propios,paseo_minutos:numero('paseo_minutos',20,20,600),dias:{},intervalos:{}};
 for(const key of Object.keys(habitosRutina(plan))){
  plan[key]=numero(key,key==='comida'?2:key==='paseo'?1:0,0,6);
  const dias=value?.dias?.[key];
  plan.dias[key]=Array.isArray(dias)?[...new Set(dias.filter(d=>Number.isInteger(d)&&d>=1&&d<=7))].sort((a,b)=>a-b):[1,2,3,4,5,6,7];
  const intervalo=value?.intervalos?.[key];
  if(Number.isInteger(intervalo?.dias)&&intervalo.dias>=2&&intervalo.dias<=365&&fechaCuidadoValida(intervalo.inicio,'9999-12-31')){
   plan.intervalos[key]=intervalo;
  }
 }
 plan.horarios_comida=Array.from({length:Math.max(plan.comida,Math.min(value?.horarios_comida?.length||0,6))},(_,i)=>horaValida(value?.horarios_comida?.[i])?value.horarios_comida[i]:'');
 return plan;
}
export function rutinaCuidados(usuario,animalId){return normalizarRutina(usuario?.user_metadata?.[claveRutina]?.[animalId]);}
export function cuidadoProgramado(plan,tarea,fecha=fechaLocal()){
 if(!(plan[tarea]>0))return false;
 const intervalo=plan.intervalos[tarea];
 if(intervalo){
  const transcurridos=(Date.parse(fecha)-Date.parse(intervalo.inicio))/86400000;
  return transcurridos>=0&&transcurridos%intervalo.dias===0;
 }
 const dia=new Date(fecha+'T12:00:00').getDay()||7;
 return plan.dias[tarea].includes(dia);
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
 const anterioresDelDia=(estado?.momentos||[]).filter(m=>m.es_mio&&m.fecha===dia&&participa(m,animalId)&&cuidadoDelMomento(m));
 const habitos=habitosRutina(plan);
 for(const m of anterioresDelDia)habitos[cuidadoDelMomento(m)]||=campo(m.texto,'Cuidado');
 return Object.entries(habitos).flatMap(([tarea,nombre])=>{
  const programado=cuidadoProgramado(plan,tarea,dia);
  const anteriores=anterioresDelDia.filter(m=>cuidadoDelMomento(m)===tarea);
  const turnos=anteriores.map(m=>Number(campo(m.texto,'Turno'))||1).filter(n=>Number.isInteger(n)&&n>=1&&n<=6);
  const total=Math.max(programado?plan[tarea]:0,...turnos,tarea==='paseo'?Math.min(6,paseosCumplidos(estado,animalId,plan.paseo_minutos,dia)):0);
  return Array.from({length:total},(_,i)=>({tarea,nombre,turno:i+1,total}));
 });
}
export function campo(texto,nombre){
 const linea=String(texto||'').split('\n').find(l=>l.startsWith(nombre+':'));
 return linea?linea.slice(nombre.length+1).trim():'';
}
export function mascotasDisponibles(estado){return (estado?.integrantes||[]).filter(p=>p.clase==='animal'&&!p.oculta&&!p.memoria&&(p.propio||(p.relaciones||[]).some(r=>r.estado==='confirmado'&&['familia','tutor','cuidador'].includes(r.tipo))));}
export function participa(momento,animalId){return (momento.participantes||[]).some(p=>p.clave==='animal:'+animalId);}
export function cuidadoDelMomento(m){
 const nombre=campo(m.texto,'Cuidado'), id=campo(m.texto,'Hábito');
 if(!nombre)return null;
 return idHabitoPropio(id)?id:Object.keys(etiquetasCuidado).find(k=>nombre===etiquetasCuidado[k])||null;
}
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
 return registros(estado,animalId).filter(m=>m.tipo==='paseo'&&!cuidadoDelMomento(m)&&m.fecha===dia&&segundosPaseo(m)>=minutos*60).length;
}
export function constancia(estado,animalId,hoy=new Date()){
 const fecha=fechaLocal(hoy),lunes=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate(),12);
 lunes.setDate(lunes.getDate()-((lunes.getDay()+6)%7));
 const diasConActividad=new Set(registros(estado,animalId).map(m=>m.fecha));
 return Array.from({length:7},(_,i)=>{const d=new Date(lunes);d.setDate(d.getDate()+i);const iso=fechaLocal(d);return {fecha:iso,letra:['L','M','M','J','V','S','D'][i],futuro:iso>fecha,activo:iso<=fecha&&diasConActividad.has(iso),hoy:iso===fecha};});
}
