-- Amplía el catálogo dev sin cambiar los permisos ni las acciones de la función.
alter table core.demo_feed_publicaciones_dev
  drop constraint demo_feed_publicaciones_dev_clave_check,
  add constraint demo_feed_publicaciones_dev_clave_check check
    (clave ~ '^demo-post-demo-(0[1-9]|1[0-9]|2[0-4])(-(0[2-9]|[1-9][0-9]))?$');

do $actualizar$
declare
  definicion text := pg_get_functiondef('core.demo_feed_interaccion_dev(uuid,text,text,boolean,uuid)'::regprocedure);
  filtro_anterior text := $filtro$p.clave in ('demo-post-'||d.clave,'demo-post-'||d.clave||'-02')$filtro$;
  filtro_nuevo text := $filtro$left(p.clave, 17) = 'demo-post-' || d.clave$filtro$;
begin
  if strpos(definicion, filtro_anterior) = 0 then
    raise exception 'Revisar el filtro de identidades demo antes de aplicar esta migración.';
  end if;
  -- La restricción de la tabla ya valida el formato completo de la clave.
  execute replace(definicion, filtro_anterior, filtro_nuevo);
end;
$actualizar$;

do $sembrar$
declare
  lote jsonb := $actividad$[
  {
    "clave": "demo-post-demo-01-03",
    "autor": "demo-01",
    "creada_en": "2026-11-30T09:18:00-03:00",
    "likes": [
      {"autor": "demo-03", "creado_en": "2026-11-30T09:26:00-03:00"},
      {"autor": "demo-06", "creado_en": "2026-11-30T09:32:00-03:00"},
      {"autor": "demo-07", "creado_en": "2026-11-30T09:40:00-03:00"},
      {"autor": "demo-13", "creado_en": "2026-11-30T09:43:00-03:00"},
      {"autor": "demo-16", "creado_en": "2026-11-30T09:48:00-03:00"},
      {"autor": "demo-19", "creado_en": "2026-11-30T09:55:00-03:00"},
      {"autor": "demo-20", "creado_en": "2026-11-30T09:57:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-01-03-comentario-1", "autor": "demo-07", "creado_en": "2026-11-30T09:46:00-03:00", "contenido": "Toby hace exactamente lo mismo con los árboles nuevos."},
      {"clave": "demo-post-demo-01-03-comentario-2", "autor": "demo-01", "creado_en": "2026-11-30T10:09:00-03:00", "contenido": "Acá hay uno en la esquina que le puede tomar cinco minutos 😅"}
    ]
  },
  {
    "clave": "demo-post-demo-08-03",
    "autor": "demo-08",
    "creada_en": "2026-11-30T19:09:00-03:00",
    "likes": [
      {"autor": "demo-02", "creado_en": "2026-11-30T19:17:00-03:00"},
      {"autor": "demo-05", "creado_en": "2026-11-30T19:23:00-03:00"},
      {"autor": "demo-10", "creado_en": "2026-11-30T19:31:00-03:00"},
      {"autor": "demo-12", "creado_en": "2026-11-30T19:34:00-03:00"},
      {"autor": "demo-14", "creado_en": "2026-11-30T19:39:00-03:00"},
      {"autor": "demo-16", "creado_en": "2026-11-30T19:46:00-03:00"},
      {"autor": "demo-19", "creado_en": "2026-11-30T19:48:00-03:00"},
      {"autor": "demo-24", "creado_en": "2026-11-30T19:52:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-08-03-comentario-1", "autor": "demo-05", "creado_en": "2026-11-30T19:28:00-03:00", "contenido": "A Simón le pasa con las bolsas de papel. La cama la usa de adorno."},
      {"clave": "demo-post-demo-08-03-comentario-2", "autor": "demo-24", "creado_en": "2026-11-30T20:12:00-03:00", "contenido": "Hay que devolver la cama y pedir que te manden solo la caja 😂"},
      {"clave": "demo-post-demo-08-03-comentario-3", "autor": "demo-08", "creado_en": "2026-11-30T20:32:00-03:00", "contenido": "Hoy le puse una mantita a la caja. Ya me ganó."}
    ]
  },
  {
    "clave": "demo-post-demo-13-03",
    "autor": "demo-13",
    "creada_en": "2026-12-01T08:43:00-03:00",
    "likes": [
      {"autor": "demo-01", "creado_en": "2026-12-01T08:51:00-03:00"},
      {"autor": "demo-03", "creado_en": "2026-12-01T08:57:00-03:00"},
      {"autor": "demo-04", "creado_en": "2026-12-01T09:05:00-03:00"},
      {"autor": "demo-07", "creado_en": "2026-12-01T09:08:00-03:00"},
      {"autor": "demo-09", "creado_en": "2026-12-01T09:13:00-03:00"},
      {"autor": "demo-15", "creado_en": "2026-12-01T09:20:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-13-03-comentario-1", "autor": "demo-09", "creado_en": "2026-12-01T09:16:00-03:00", "contenido": "Benito se aprende hasta cuáles son mis zapatillas para salir."},
      {"clave": "demo-post-demo-13-03-comentario-2", "autor": "demo-13", "creado_en": "2026-12-01T09:57:00-03:00", "contenido": "Eso me falta. Abrir el clóset sin que se haga ilusiones es imposible."}
    ]
  },
  {
    "clave": "demo-post-demo-16-03",
    "autor": "demo-16",
    "creada_en": "2026-12-01T18:34:00-03:00",
    "likes": [
      {"autor": "demo-02", "creado_en": "2026-12-01T18:42:00-03:00"},
      {"autor": "demo-08", "creado_en": "2026-12-01T18:48:00-03:00"},
      {"autor": "demo-10", "creado_en": "2026-12-01T18:56:00-03:00"},
      {"autor": "demo-12", "creado_en": "2026-12-01T18:59:00-03:00"},
      {"autor": "demo-19", "creado_en": "2026-12-01T19:04:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-16-03-comentario-1", "autor": "demo-10", "creado_en": "2026-12-01T19:10:00-03:00", "contenido": "Frida hace eso y después mira el techo como si lo estuviera esperando."},
      {"clave": "demo-post-demo-16-03-comentario-2", "autor": "demo-19", "creado_en": "2026-12-01T20:11:00-03:00", "contenido": "La paciencia que tienen cuando de verdad quieren algo 😄"}
    ]
  },
  {
    "clave": "demo-post-demo-20-03",
    "autor": "demo-20",
    "creada_en": "2026-12-02T09:27:00-03:00",
    "likes": [
      {"autor": "demo-01", "creado_en": "2026-12-02T09:35:00-03:00"},
      {"autor": "demo-04", "creado_en": "2026-12-02T09:41:00-03:00"},
      {"autor": "demo-06", "creado_en": "2026-12-02T09:49:00-03:00"},
      {"autor": "demo-09", "creado_en": "2026-12-02T09:52:00-03:00"},
      {"autor": "demo-11", "creado_en": "2026-12-02T09:57:00-03:00"},
      {"autor": "demo-13", "creado_en": "2026-12-02T10:04:00-03:00"},
      {"autor": "demo-15", "creado_en": "2026-12-02T10:06:00-03:00"},
      {"autor": "demo-18", "creado_en": "2026-12-02T10:10:00-03:00"},
      {"autor": "demo-21", "creado_en": "2026-12-02T10:16:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-20-03-comentario-1", "autor": "demo-21", "creado_en": "2026-12-02T10:09:00-03:00", "contenido": "Dante también tiene una favorita que ya ni rueda."},
      {"clave": "demo-post-demo-20-03-comentario-2", "autor": "demo-20", "creado_en": "2026-12-02T10:46:00-03:00", "contenido": "Esta quedó con tan poco aire que es más fácil agarrarla. Quizás ahí está el secreto."},
      {"clave": "demo-post-demo-20-03-comentario-3", "autor": "demo-11", "creado_en": "2026-12-02T11:21:00-03:00", "contenido": "La de Rocco se perdió una vez y volvió del fondo del canasto de juguetes. Fue el evento del día."}
    ]
  },
  {
    "clave": "demo-post-demo-05-03",
    "autor": "demo-05",
    "creada_en": "2026-12-02T20:14:00-03:00",
    "likes": [
      {"autor": "demo-02", "creado_en": "2026-12-02T20:22:00-03:00"},
      {"autor": "demo-08", "creado_en": "2026-12-02T20:28:00-03:00"},
      {"autor": "demo-12", "creado_en": "2026-12-02T20:36:00-03:00"},
      {"autor": "demo-14", "creado_en": "2026-12-02T20:39:00-03:00"},
      {"autor": "demo-16", "creado_en": "2026-12-02T20:44:00-03:00"},
      {"autor": "demo-19", "creado_en": "2026-12-02T20:51:00-03:00"},
      {"autor": "demo-22", "creado_en": "2026-12-02T20:53:00-03:00"},
      {"autor": "demo-24", "creado_en": "2026-12-02T20:57:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-05-03-comentario-1", "autor": "demo-14", "creado_en": "2026-12-02T20:45:00-03:00", "contenido": "La ropa limpia dura impecable hasta que la encuentran."},
      {"clave": "demo-post-demo-05-03-comentario-2", "autor": "demo-05", "creado_en": "2026-12-02T21:18:00-03:00", "contenido": "Me voy a rendir y dejarle esa como manta oficial."}
    ]
  },
  {
    "clave": "demo-post-demo-12-03",
    "autor": "demo-12",
    "creada_en": "2026-12-03T08:12:00-03:00",
    "likes": [
      {"autor": "demo-02", "creado_en": "2026-12-03T08:20:00-03:00"},
      {"autor": "demo-05", "creado_en": "2026-12-03T08:26:00-03:00"},
      {"autor": "demo-08", "creado_en": "2026-12-03T08:34:00-03:00"},
      {"autor": "demo-10", "creado_en": "2026-12-03T08:37:00-03:00"},
      {"autor": "demo-16", "creado_en": "2026-12-03T08:42:00-03:00"},
      {"autor": "demo-22", "creado_en": "2026-12-03T08:49:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-12-03-comentario-1", "autor": "demo-22", "creado_en": "2026-12-03T08:28:00-03:00", "contenido": "Nina me deja sus juguetes en el pasillo. En la mañana toca esquivarlos."},
      {"clave": "demo-post-demo-12-03-comentario-2", "autor": "demo-12", "creado_en": "2026-12-03T08:59:00-03:00", "contenido": "Acá el sillón es su escondite. Cada vez que barro aparece alguno."}
    ]
  },
  {
    "clave": "demo-post-demo-23-03",
    "autor": "demo-23",
    "creada_en": "2026-12-03T10:06:00-03:00",
    "likes": [
      {"autor": "demo-01", "creado_en": "2026-12-03T10:14:00-03:00"},
      {"autor": "demo-06", "creado_en": "2026-12-03T10:20:00-03:00"},
      {"autor": "demo-07", "creado_en": "2026-12-03T10:28:00-03:00"},
      {"autor": "demo-13", "creado_en": "2026-12-03T10:31:00-03:00"},
      {"autor": "demo-17", "creado_en": "2026-12-03T10:36:00-03:00"},
      {"autor": "demo-18", "creado_en": "2026-12-03T10:43:00-03:00"},
      {"autor": "demo-20", "creado_en": "2026-12-03T10:45:00-03:00"}
    ],
    "comentarios": [
      {"clave": "demo-post-demo-23-03-comentario-1", "autor": "demo-17", "creado_en": "2026-12-03T10:21:00-03:00", "contenido": "Menos mal que se acordó del lugar. Pipo me habría hecho buscar por todas partes."},
      {"clave": "demo-post-demo-23-03-comentario-2", "autor": "demo-23", "creado_en": "2026-12-03T11:00:00-03:00", "contenido": "La dejó al lado de un árbol que olfatea siempre. Esta vez tuvimos suerte."}
    ]
  }
]$actividad$::jsonb;
begin
  if (select count(*) from core.demo_identidades d
      join auth.users u on u.id = d.identidad_id
      where u.raw_app_meta_data->>'is_demo' = 'true'
        and u.raw_app_meta_data->>'demo_cohort' = 'convergencia_24_v1'
        and u.raw_app_meta_data->>'demo_key' = d.clave) <> 24 then
    raise exception 'Se requieren las 24 identidades demo verificadas.';
  end if;

  insert into core.demo_feed_publicaciones_dev (autor_id, clave, creada_en)
  select d.identidad_id, p.clave, p.creada_en
  from jsonb_to_recordset(lote) p(clave text, autor text, creada_en timestamptz)
  join core.demo_identidades d on d.clave = p.autor
  where p.clave = 'demo-post-' || d.clave || '-03'
  on conflict (clave) do nothing;

  if (select count(*) from jsonb_to_recordset(lote) x(clave text, autor text)
      join core.demo_feed_publicaciones_dev p on p.clave = x.clave
      join core.demo_identidades d on d.identidad_id = p.autor_id and d.clave = x.autor) <> jsonb_array_length(lote) then
    raise exception 'Una publicación demo no corresponde a su autor.';
  end if;

  insert into core.demo_feed_me_gusta_dev (publicacion_id, usuario_id, creado_en, origen_demo)
  select p.id, d.identidad_id, r.creado_en, true
  from jsonb_to_recordset(lote) x(clave text, likes jsonb)
  join core.demo_feed_publicaciones_dev p on p.clave = x.clave
  cross join lateral jsonb_to_recordset(x.likes) r(autor text, creado_en timestamptz)
  join core.demo_identidades d on d.clave = r.autor
  where d.identidad_id <> p.autor_id
  on conflict (publicacion_id, usuario_id) do nothing;

  insert into core.demo_feed_comentarios_dev (publicacion_id, usuario_id, clave_demo, contenido, creado_en)
  select p.id, d.identidad_id, c.clave, c.contenido, c.creado_en
  from jsonb_to_recordset(lote) x(clave text, comentarios jsonb)
  join core.demo_feed_publicaciones_dev p on p.clave = x.clave
  cross join lateral jsonb_to_recordset(x.comentarios) c(clave text, autor text, contenido text, creado_en timestamptz)
  join core.demo_identidades d on d.clave = c.autor
  on conflict (clave_demo) do nothing;
end;
$sembrar$;
