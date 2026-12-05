import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { JSDOM } from 'jsdom';

const file = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const [migration, permissions, html, agenda, meetings] = await Promise.all([
  file('../supabase/migrations/20261010010000_encuentros.sql'),
  file('../supabase/tests/encuentros_prueba.sql'),
  file('../index.html'),
  file('../js/eventos.js'),
  file('../js/encuentros.js'),
]);
const eventOwner = '10000000-0000-4000-8000-000000000001';
const park = '20000000-0000-4000-8000-000000000001';

async function testDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create schema core;
    create schema ladra;
    grant usage on schema ladra to anon, authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table core.perfiles(id uuid primary key, alias text);
    create table core.amistades(usuario_menor uuid, usuario_mayor uuid);
    create table core.bloqueos(bloqueador_id uuid, bloqueado_id uuid);
    create function core.son_amigos(uuid, uuid) returns boolean language sql stable as $$
      select exists (select from core.amistades where usuario_menor = least($1,$2) and usuario_mayor = greatest($1,$2))
    $$;
    create function core.hay_bloqueo(uuid, uuid) returns boolean language sql stable as $$
      select exists (select from core.bloqueos where (bloqueador_id,bloqueado_id) in (($1,$2),($2,$1)))
    $$;
    create table ladra.lugares_publicos(id uuid primary key, publicado boolean, comuna text, latitud numeric, longitud numeric);
    create table ladra.animales(id uuid primary key, slug text, nombre text, especie text, estado text, creado_por uuid);
    create table ladra.humanos_animal(animal_id uuid, perfil_publico_id uuid);
    create table ladra.perfiles_publicos(id uuid, usuario_id uuid);
  `);
  await db.exec(migration);
  return db;
}

test('Los permisos de Encuentros dev respetan sesión, invitaciones y bloqueos', async () => {
  const db = await testDatabase();
  try {
    const values = {};
    const program = permissions
      .replace(/^\\set (\w+) '([^']+)'$/gm, (_, name, value) => { values[name] = value; return ''; })
      .replace(/^\\set ON_ERROR_STOP on$/m, '')
      .replace(/:'(ORG|AMI|EXT|BLO)'/g, (_, name) => `'${values[name]}'`);
    await db.exec(program);
    const { rows } = await db.query('select nombre from t2.res where not ok');
    assert.deepEqual(rows, []);
    const { rows: [legacy] } = await db.query("select to_regprocedure('ladra.encuentros_visibles(timestamptz,timestamptz)') as funcion");
    assert.equal(legacy.funcion, null);
  } finally {
    await db.close();
  }
});

async function waitFor(done) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(done(), 'La Agenda no mostró el resultado esperado');
}

test('Proponer encuentro desde Agenda lo guarda y abre en la ubicación del parque', async () => {
  const db = await testDatabase();
  const { window } = new JSDOM(html, { url: 'https://dev.convergenciaaura.cl/ladra/#mapa', runScripts: 'outside-only' });
  try {
    await db.query('insert into auth.users values ($1)', [eventOwner]);
    await db.query("insert into ladra.lugares_publicos values ($1,true,'Maipú',-33.51,-70.76)", [park]);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [eventOwner]);
    await db.exec('set role authenticated');
    const { document } = window;
    const focused = [];
    const calls = [];
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; };
    window.scrollTo = () => {};
    window.auraLadraRed = { sesion: () => ({ user: { id: eventOwner } }) };
    window.auraLadraVistas = { ir: () => {} };
    window.auraLadraMapa = {
      lugares: () => [{ id: park, nombre: 'Parque de prueba' }, { id: `puesto-${park}`, nombre: 'Punto no seleccionable' }],
      lugar: (id) => id === park ? { nombre: 'Parque de prueba', latitud: -33.51, longitud: -70.76 } : null,
      enfocarCoordenadas: (point, title) => focused.push({ lat: point.lat, lng: point.lng, title }),
    };
    window.auraLadraDb = {
      async rpc(name, params) {
        calls.push(name);
        try {
          if (name === 'encuentros_visibles_dev') {
            const { rows } = await db.query('select * from ladra.encuentros_visibles_dev($1,$2)', [params.p_desde, params.p_hasta]);
            return { data: rows };
          }
          assert.equal(name, 'crear_encuentro_dev');
          const { rows: [result] } = await db.query('select ladra.crear_encuentro_dev($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as id', [
            params.p_tipo, params.p_titulo, params.p_inicia_en, params.p_termina_en, params.p_lugar_id, params.p_lugar_texto,
            params.p_visibilidad, params.p_descripcion, params.p_condiciones, params.p_necesidades_animal,
          ]);
          return { data: result.id };
        } catch (error) {
          return { error: { message: error.message } };
        }
      },
    };
    window.eval(agenda);
    window.eval(meetings);
    document.querySelector('[data-mapa-tab="agenda"]').click();
    await window.auraLadraEventos.refrescar();
    document.querySelector('[data-enc-nuevo]').click();
    const form = document.querySelector('[data-enc-form]');
    assert.ok(form.closest('dialog').open);
    assert.deepEqual([...form.elements.lugar.options].map((option) => option.value), ['', park]);
    form.elements.titulo.value = 'Paseo de prueba';
    form.elements.hora.value = '14:00';
    form.elements.lugar.value = park;
    form.dispatchEvent(new window.Event('submit', { cancelable: true }));
    const button = () => document.querySelector('[data-cal-dia-lista] .cerca-ver-punto');
    await waitFor(button);
    assert.ok(calls.includes('crear_encuentro_dev'));
    assert.equal(form.closest('dialog').open, false);
    button().click();
    assert.deepEqual(focused, [{ lat: -33.51, lng: -70.76, title: 'Paseo de prueba' }]);
    assert.equal(document.querySelector('[data-mapa-tab="mapa"]').getAttribute('aria-selected'), 'true');
  } finally {
    window.close();
    await db.close();
  }
});

test('Producción conserva su Agenda sin activar las funciones de dev', () => {
  const { window } = new JSDOM(html, { url: 'https://ladra.convergenciaaura.cl/#mapa', runScripts: 'outside-only' });
  try {
    window.auraLadraEventos = { fuente: assert.fail };
    window.eval(meetings);
    assert.equal(window.document.querySelector('[data-enc-nuevo]').hidden, true);
  } finally {
    window.close();
  }
});
