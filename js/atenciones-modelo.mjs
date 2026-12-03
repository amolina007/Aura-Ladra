import {fechaCuidadoValida,fechaLocal} from './inicio-modelo.mjs?v=cuidados-fechas-4';
export const tipos={veterinaria:'Veterinaria',peluqueria:'Peluquería',otro:'Otro servicio'};
export const prefijo='Atención: ';
export function validarAtencion(data,hoy=fechaLocal()){
 if(!fechaCuidadoValida(data.fecha,hoy))return 'Elige una fecha válida, hasta hoy.';
 if(!Object.hasOwn(tipos,data.tipo))return 'Elige el tipo de atención.';
 if(typeof data.centro!=='string'||!data.centro.trim()||data.centro.trim().length>80||/[\r\n]/.test(data.centro))return 'Escribe el centro o negocio (máximo 80 caracteres).';
 if(typeof data.profesional!=='string'||data.profesional.trim().length>80||/[\r\n]/.test(data.profesional))return 'Revisa el nombre del profesional (máximo 80 caracteres).';
 if(data.valoracion!==null&&(!Number.isInteger(data.valoracion)||data.valoracion<1||data.valoracion>5))return 'La valoración debe ser de 1 a 5 estrellas.';
 if(typeof data.resena!=='string'||data.resena.trim().length>300)return 'La reseña admite hasta 300 caracteres.';
 return '';
}
export function serializarAtencion(data){
 const error=validarAtencion(data);if(error)throw new Error(error);
 return `${prefijo}${tipos[data.tipo]}\nCentro: ${data.centro.trim()}\nProfesional: ${data.profesional.trim()}\nValoración: ${data.valoracion===null?'Sin valorar':data.valoracion+'/5'}\nReseña: ${data.resena.trim()}`;
}
export function leerAtencion(m){
 if(m?.tipo!=='cuidado'||m.visibilidad!=='privado'||typeof m.texto!=='string')return null;
 const lines=m.texto.split('\n');if(lines.length<5||!lines[0].startsWith(prefijo)||!lines[1].startsWith('Centro: ')||!lines[2].startsWith('Profesional: ')||!lines[3].startsWith('Valoración: ')||!/^Reseña:( |$)/.test(lines[4]))return null;
 const tipo=Object.keys(tipos).find(key=>tipos[key]===lines[0].slice(prefijo.length));
 const raw=lines[3].slice('Valoración: '.length),valoracion=raw==='Sin valorar'?null:/^[1-5]\/5$/.test(raw)?Number(raw[0]):NaN;
 const data={id:m.id,fecha:m.fecha,tipo,centro:lines[1].slice(8),profesional:lines[2].slice(13),valoracion,resena:lines.slice(4).join('\n').replace(/^Reseña: ?/,''),texto:m.texto};
 return validarAtencion(data)?null:data;
}
export function mascotasDelHistorial(state){return (state?.integrantes||[]).filter(p=>p.clase==='animal'&&(p.propio||(p.relaciones||[]).some(r=>r.estado==='confirmado'&&['familia','tutor','cuidador'].includes(r.tipo))));}
