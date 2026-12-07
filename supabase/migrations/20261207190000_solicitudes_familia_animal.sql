begin;

create table ladra.cuentas_piloto_familia (
  usuario_id uuid primary key references auth.users(id) on delete cascade
);
alter table ladra.cuentas_piloto_familia enable row level security;
revoke all on ladra.cuentas_piloto_familia from public, anon, authenticated;

create function ladra.tiene_piloto_familia()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from ladra.cuentas_piloto_familia where usuario_id = auth.uid());
$$;

create table ladra.solicitudes_familia_animal (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references ladra.animales(id) on delete cascade,
  perfil_id uuid not null references ladra.perfiles_publicos(id) on delete cascade,
  responsable_id uuid not null references auth.users(id) on delete cascade,
  invitacion boolean not null,
  creado_en timestamptz not null default now(),
  unique (animal_id, perfil_id)
);

create index solicitudes_familia_responsable_idx on ladra.solicitudes_familia_animal (responsable_id);
create index solicitudes_familia_perfil_idx on ladra.solicitudes_familia_animal (perfil_id);
alter table ladra.solicitudes_familia_animal enable row level security;
revoke all on ladra.solicitudes_familia_animal from public, anon, authenticated;

create function ladra.proponer_familia_animal(p_animal_id uuid, p_perfil_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  usuario uuid := auth.uid();
  responsable uuid;
  perfil uuid;
  animal ladra.animales%rowtype;
begin
  if not ladra.tiene_piloto_familia() then
    raise exception 'Esta cuenta no participa en la prueba.';
  end if;
  select * into animal from ladra.animales where id = p_animal_id for update;
  responsable := ladra.usuario_dueno_principal_de_animal(p_animal_id);
  if not exists (select 1 from ladra.cuentas_piloto_familia where usuario_id = responsable)
    or animal.estado not in ('publicado', 'pendiente')
    or (p_perfil_id is null and (animal.estado <> 'publicado' or not animal.mostrar_en_red))
    or (p_perfil_id is not null and responsable <> usuario) then
    raise exception 'Esta ficha no está disponible para vincular.';
  end if;

  if p_perfil_id is null then
    select id into perfil from ladra.perfiles_publicos where usuario_id = usuario;
    if perfil is null then
      raise exception 'Configura tu perfil de Ladra para solicitar la vinculación.';
    end if;
  else
    select id into perfil from ladra.perfiles_publicos
    where id = p_perfil_id and estado = 'publicado' and visibilidad <> 'oculto' and usuario_id <> usuario
      and usuario_id in (select usuario_id from ladra.cuentas_piloto_familia);
    if perfil is null then
      raise exception 'Ese perfil de Convergencia no está disponible.';
    end if;
  end if;

  if exists (
    select 1 from ladra.perfiles_publicos p
    where p.id = perfil and (p.usuario_id = responsable or ladra.es_familia_de_animal(p_animal_id, p.usuario_id))
  ) then
    raise exception 'Esta persona ya está vinculada a la mascota.';
  end if;

  delete from ladra.solicitudes_familia_animal
  where animal_id = p_animal_id and perfil_id = perfil and responsable_id <> responsable;
  insert into ladra.solicitudes_familia_animal (animal_id, perfil_id, responsable_id, invitacion)
  values (p_animal_id, perfil, responsable, p_perfil_id is not null)
  on conflict (animal_id, perfil_id) do nothing;
  if not found then
    raise exception 'Ya hay una vinculación pendiente entre ambas personas.';
  end if;
end;
$$;

create function ladra.mis_solicitudes_familia_animal()
returns table (id uuid, animal_id uuid, mascota text, alias text, invitacion boolean, recibida boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, a.id, a.nombre,
    case when auth.uid() = s.responsable_id then
           case when p.estado = 'publicado' and p.visibilidad <> 'oculto' then p.alias else 'Usuario de Convergencia' end
         else coalesce(r.alias, 'Responsable de la mascota') end,
    s.invitacion, (s.invitacion = (auth.uid() = p.usuario_id))
  from ladra.solicitudes_familia_animal s
  join ladra.animales a on a.id = s.animal_id
  join ladra.perfiles_publicos p on p.id = s.perfil_id
  left join ladra.perfiles_publicos r on r.usuario_id = s.responsable_id and r.estado = 'publicado' and r.visibilidad <> 'oculto'
  where auth.uid() in (s.responsable_id, p.usuario_id)
    and s.responsable_id in (select usuario_id from ladra.cuentas_piloto_familia)
    and p.usuario_id in (select usuario_id from ladra.cuentas_piloto_familia)
    and ladra.usuario_dueno_principal_de_animal(a.id) = s.responsable_id
    and a.estado in ('publicado', 'pendiente')
  order by s.creado_en desc;
$$;

create function ladra.responder_familia_animal(p_id uuid, p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  usuario uuid := auth.uid();
  solicitud ladra.solicitudes_familia_animal%rowtype;
  animal uuid;
  estado_ficha text;
  invitado uuid;
  destinatario uuid;
  remitente uuid;
begin
  if not ladra.tiene_piloto_familia() then
    raise exception 'Esta cuenta no participa en la prueba.';
  end if;

  select animal_id into animal from ladra.solicitudes_familia_animal where id = p_id;
  select estado into estado_ficha from ladra.animales where id = animal for update;
  select * into solicitud from ladra.solicitudes_familia_animal where id = p_id for update;
  select usuario_id into invitado from ladra.perfiles_publicos where id = solicitud.perfil_id;
  destinatario := case when solicitud.invitacion then invitado else solicitud.responsable_id end;
  remitente := case when solicitud.invitacion then solicitud.responsable_id else invitado end;

  if solicitud.id is null or estado_ficha not in ('publicado', 'pendiente')
     or not exists (select 1 from ladra.cuentas_piloto_familia where usuario_id = destinatario)
     or not exists (select 1 from ladra.cuentas_piloto_familia where usuario_id = remitente)
     or ladra.usuario_dueno_principal_de_animal(animal) is distinct from solicitud.responsable_id then
    raise exception 'Esta vinculación ya no está disponible.';
  end if;
  if not ((p_decision in ('aceptar', 'rechazar') and usuario = destinatario)
      or (p_decision = 'cancelar' and usuario = remitente)) or p_decision is null then
    raise exception 'No puedes realizar esta acción.';
  end if;
  if p_decision = 'aceptar' then
    insert into ladra.humanos_animal (animal_id, perfil_publico_id, rol)
    values (animal, solicitud.perfil_id, 'secundario')
    on conflict (animal_id, perfil_publico_id) do nothing;
  end if;
  delete from ladra.solicitudes_familia_animal where id = p_id;
end;
$$;

revoke all on function ladra.tiene_piloto_familia(), ladra.proponer_familia_animal(uuid, uuid),
  ladra.mis_solicitudes_familia_animal(), ladra.responder_familia_animal(uuid, text) from public, anon, authenticated;
grant execute on function ladra.tiene_piloto_familia(), ladra.proponer_familia_animal(uuid, uuid),
  ladra.mis_solicitudes_familia_animal(), ladra.responder_familia_animal(uuid, text) to authenticated;
notify pgrst, 'reload schema';

commit;
