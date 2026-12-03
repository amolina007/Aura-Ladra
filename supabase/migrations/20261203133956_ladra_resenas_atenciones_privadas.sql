-- El historial usa los momentos privados existentes. Solo una publicación
-- explícita crea una copia de centro, tipo, valoración y comentario.
create table ladra.resenas_atenciones (
 id uuid primary key default gen_random_uuid(),
 autor_id uuid not null references auth.users(id) on delete cascade,
 momento_id uuid not null unique references ladra.momentos(id) on delete cascade,
 servicio_id uuid references ladra.servicios(id) on delete set null,
 centro text not null check (char_length(btrim(centro)) between 1 and 80),
 tipo text not null check (tipo in ('veterinaria','peluqueria','otro')),
 valoracion smallint not null check (valoracion between 1 and 5),
 comentario text not null check (char_length(btrim(comentario)) between 1 and 300),
 publicada boolean not null default false,
 creado_en timestamptz not null default now(),
 actualizado_en timestamptz not null default now()
);
create index resenas_atenciones_autor on ladra.resenas_atenciones(autor_id);
create index resenas_atenciones_servicio on ladra.resenas_atenciones(servicio_id);
create index resenas_atenciones_publicadas on ladra.resenas_atenciones(actualizado_en desc,id) where publicada;
alter table ladra.resenas_atenciones enable row level security;
create policy resenas_atenciones_solo_autor on ladra.resenas_atenciones for select to authenticated
 using (autor_id=(select auth.uid()));
revoke all on ladra.resenas_atenciones from public,anon,authenticated;
grant select on ladra.resenas_atenciones to authenticated;
grant all on ladra.resenas_atenciones to service_role;

-- SECURITY DEFINER permite escribir únicamente después de comprobar al autor
-- y leer el momento privado. No se aceptan autor, mascota ni texto público libres.
create function ladra.publicar_resena_atencion(
 p_momento_id uuid,p_texto_esperado text,p_servicio_id uuid default null,p_publicar boolean default true
) returns uuid language plpgsql security definer set search_path=pg_catalog,ladra as $$
declare
 actor uuid:=auth.uid(); registro ladra.momentos%rowtype; partes text[];
 centro_publico text; tipo_publico text; valor text; comentario_publico text; resultado uuid;
begin
 if actor is null then raise exception using errcode='42501',message='Sesión requerida.'; end if;
 select * into registro from ladra.momentos where id=p_momento_id and autor_id=actor;
 if not found then raise exception using errcode='42501',message='Atención privada no disponible.'; end if;
 if p_publicar is not true then
  update ladra.resenas_atenciones set publicada=false,actualizado_en=now()
   where momento_id=p_momento_id and autor_id=actor returning id into resultado;
  return resultado;
 end if;
 if registro.visibilidad<>'privado' or registro.tipo<>'cuidado' then
  raise exception using errcode='42501',message='Atención privada no disponible.';
 end if;
 if registro.texto is distinct from p_texto_esperado then
  raise exception using errcode='40001',message='La atención cambió. Revisa de nuevo la vista previa.';
 end if;
 partes:=string_to_array(registro.texto,E'\n');
 if coalesce(array_length(partes,1),0)<5 or left(partes[1],char_length('Atención: '))<>'Atención: '
  or left(partes[2],8)<>'Centro: ' or left(partes[3],13)<>'Profesional: '
  or left(partes[4],char_length('Valoración: '))<>'Valoración: ' or partes[5]!~'^Reseña:( |$)' then
  raise exception using errcode='22023',message='La atención no tiene el formato esperado.';
 end if;
 tipo_publico:=case substring(partes[1] from char_length('Atención: ')+1)
  when 'Veterinaria' then 'veterinaria' when 'Peluquería' then 'peluqueria' when 'Otro servicio' then 'otro' end;
 centro_publico:=btrim(substring(partes[2] from 9));
 valor:=substring(partes[4] from char_length('Valoración: ')+1);
 comentario_publico:=btrim(regexp_replace(array_to_string(partes[5:array_length(partes,1)],E'\n'),'^Reseña: ?',''));
 if tipo_publico is null or char_length(centro_publico) not between 1 and 80 or valor!~'^[1-5]/5$'
  or char_length(comentario_publico) not between 1 and 300 then
  raise exception using errcode='22023',message='Completa centro, valoración y reseña antes de publicarla.';
 end if;
 if p_servicio_id is not null and not exists(select 1 from ladra.servicios where id=p_servicio_id and publicado) then
  raise exception using errcode='22023',message='El servicio ya no está publicado.';
 end if;
 insert into ladra.resenas_atenciones(autor_id,momento_id,servicio_id,centro,tipo,valoracion,comentario,publicada)
  values(actor,p_momento_id,p_servicio_id,centro_publico,tipo_publico,left(valor,1)::smallint,comentario_publico,true)
 on conflict(momento_id) do update set servicio_id=excluded.servicio_id,centro=excluded.centro,tipo=excluded.tipo,
  valoracion=excluded.valoracion,comentario=excluded.comentario,publicada=true,actualizado_en=now()
  where ladra.resenas_atenciones.autor_id=actor returning id into resultado;
 return resultado;
end;
$$;

-- Lectura pública deliberada, con lista explícita de columnas: nunca devuelve
-- autor_id, momento_id, profesional, mascota o fecha de la atención privada.
create function ladra.listar_resenas_servicios(p_limite integer default 20,p_desde integer default 0)
returns table(id uuid,servicio_id uuid,centro text,tipo text,valoracion smallint,comentario text)
language sql stable security definer set search_path=pg_catalog,ladra as $$
 select r.id,case when s.publicado then r.servicio_id end,r.centro,r.tipo,r.valoracion,r.comentario
 from ladra.resenas_atenciones r left join ladra.servicios s on s.id=r.servicio_id
 where r.publicada order by r.actualizado_en desc,r.id
 limit greatest(1,least(coalesce(p_limite,20),50)) offset greatest(0,coalesce(p_desde,0));
$$;
revoke all on function ladra.publicar_resena_atencion(uuid,text,uuid,boolean) from public,anon,authenticated;
grant execute on function ladra.publicar_resena_atencion(uuid,text,uuid,boolean) to authenticated;
revoke all on function ladra.listar_resenas_servicios(integer,integer) from public,anon,authenticated;
grant execute on function ladra.listar_resenas_servicios(integer,integer) to anon,authenticated;
