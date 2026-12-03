-- Comprobación reversible: nada se publica fuera de esta transacción.
begin;
create temporary table prueba_atenciones_resultado(momento uuid,resena uuid,texto text);
grant select,insert,update on prueba_atenciones_resultado to authenticated;
grant select on prueba_atenciones_resultado to anon;
do $$
declare actor uuid; mascota uuid;
begin
 select a.creado_por,a.id into actor,mascota from ladra.animales a join auth.users u on u.id=a.creado_por
  where not a.es_comunitario and a.estado='publicado' limit 1;
 if actor is null then raise exception 'Se necesita una cuenta con una mascota para la prueba reversible.'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('prueba.atenciones_actor',actor::text,true);
 perform set_config('prueba.atenciones_mascota',mascota::text,true);
end;
$$;
set local role authenticated;
do $$
declare m uuid; r uuid; repetida uuid; privado text;
begin
 privado:=E'Atención: Veterinaria\nCentro: Centro de prueba reversible\nProfesional: Profesional privado QA\nValoración: 4/5\nReseña: Reseña de prueba reversible.';
 m:=ladra.arbol_registrar_momento('cuidado',date '2026-12-02',privado,'privado',jsonb_build_array(jsonb_build_object('t','animal','id',current_setting('prueba.atenciones_mascota'))));
 if exists(select 1 from ladra.resenas_atenciones where momento_id=m) then raise exception 'Un guardado privado creó una reseña pública.'; end if;
 r:=ladra.publicar_resena_atencion(m,privado,null,true);
 repetida:=ladra.publicar_resena_atencion(m,privado,null,true);
 if r is distinct from repetida or (select count(*) from ladra.resenas_atenciones where momento_id=m)<>1 then raise exception 'Se duplicó la reseña.'; end if;
 insert into prueba_atenciones_resultado values(m,r,privado);
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 if exists(select 1 from ladra.resenas_atenciones where momento_id=m) then raise exception 'Un tercero pudo leer el vínculo privado.'; end if;
 begin
  perform ladra.publicar_resena_atencion(m,privado,null,false);
  raise exception 'Un tercero retiró una reseña ajena.';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',current_setting('prueba.atenciones_actor'),true);
end;
$$;
set local role anon;
do $$
declare r uuid; resultado jsonb;
begin
 select resena into r from prueba_atenciones_resultado;
 select to_jsonb(x) into resultado from ladra.listar_resenas_servicios(50,0) x where x.id=r;
 if resultado is null or resultado->>'centro'<>'Centro de prueba reversible' then raise exception 'No se puede leer la reseña publicada.'; end if;
 if resultado ?| array['autor_id','momento_id','profesional','fecha','animal_id'] then raise exception 'Se filtró información privada.'; end if;
 if resultado::text like '%Profesional privado QA%' then raise exception 'Se publicó el profesional privado.'; end if;
 begin
  perform 1 from ladra.resenas_atenciones;
  raise exception 'Un visitante leyó la tabla privada.';
 exception when insufficient_privilege then null;
 end;
end;
$$;
set local role authenticated;
do $$
declare m uuid; r uuid; privado text;
begin
 select momento,resena,texto into m,r,privado from prueba_atenciones_resultado;
 perform ladra.arbol_editar_momento(m,'cuidado',date '2026-12-02',replace(privado,'Reseña de prueba reversible.','Cambio privado.'),'privado');
 if (select comentario from ladra.resenas_atenciones where momento_id=m)<>'Reseña de prueba reversible.' then raise exception 'La edición privada alteró la copia pública.'; end if;
 begin
  perform ladra.publicar_resena_atencion(m,privado,null,true);
  raise exception 'Se publicó sin revisar los cambios.';
 exception when serialization_failure then null;
 end;
 perform ladra.publicar_resena_atencion(m,null,null,false);
 if exists(select 1 from ladra.listar_resenas_servicios(50,0) where id=r) then raise exception 'No se retiró la reseña.'; end if;
 if not exists(select 1 from ladra.momentos where id=m) then raise exception 'Retirar eliminó el historial.'; end if;
end;
$$;
reset role;
select 'Guardado, publicación, permisos, edición y retiro comprobados; transacción revertida al terminar.' as resultado;
rollback;
