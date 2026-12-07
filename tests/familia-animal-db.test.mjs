import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

test('invitation and request require acceptance and retain the primary owner', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const [owner, invited, applicant, outsider, pet, privatePet, invitedProfile] =
    Array.from({ length: 7 }, () => crypto.randomUUID());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema ladra;
    grant usage on schema ladra to authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
    create table ladra.animales (
      id uuid primary key, creado_por uuid, estado text, mostrar_en_red boolean, nombre text
    );
    create table ladra.perfiles_publicos (
      id uuid primary key default gen_random_uuid(), usuario_id uuid not null unique,
      alias text not null, estado text not null, visibilidad text not null
    );
    create table ladra.humanos_animal (
      animal_id uuid, perfil_publico_id uuid, rol text, unique (animal_id, perfil_publico_id)
    );
    create function ladra.agregar_humano_secundario(uuid, uuid) returns void language sql as $$ select $$;
    grant execute on function ladra.agregar_humano_secundario(uuid, uuid) to authenticated;
    insert into auth.users values ('${owner}'), ('${invited}'), ('${applicant}'), ('${outsider}');
    insert into ladra.animales values
      ('${pet}', '${owner}', 'publicado', true, 'Luna'),
      ('${privatePet}', '${owner}', 'publicado', false, 'Mora');
    insert into ladra.perfiles_publicos values
      ('${invitedProfile}', '${invited}', 'Invitada', 'publicado', 'basico'),
      (default, '${applicant}', 'Solicitante', 'publicado', 'basico');
  `);
  const familyPermissions = await migration('20260920190000_family_role_permissions.sql');
  await db.exec(familyPermissions.slice(
    familyPermissions.indexOf('create or replace function'),
    familyPermissions.indexOf('revoke all on function'),
  ));
  await db.exec(await migration('20261207190000_solicitudes_familia_animal.sql'));
  await db.query('insert into ladra.cuentas_piloto_familia values ($1), ($2), ($3)', [owner, invited, applicant]);

  async function signIn(id) {
    await db.exec(`reset role; select set_config('test.user_id', '${id}', false); set role authenticated;`);
  }
  const inbox = async () => (await db.query('select * from ladra.mis_solicitudes_familia_animal()')).rows;
  const request = (id) => db.query('select ladra.proponer_familia_animal($1)', [id]);
  const invite = (id) => db.query('select ladra.proponer_familia_animal($1, $2)', [id, invitedProfile]);
  const respond = (id, decision) => db.query('select ladra.responder_familia_animal($1, $2)', [id, decision]);

  await signIn(owner);
  await invite(pet);
  const [invitation] = await inbox();
  assert.equal(invitation.recibida, false);
  await assert.rejects(respond(invitation.id, 'aceptar'), /No puedes/);
  await assert.rejects(invite(pet), /pendiente/);

  await signIn(outsider);
  assert.deepEqual(await inbox(), []);
  await assert.rejects(respond(invitation.id, 'aceptar'), /no participa/);
  await assert.rejects(invite(pet), /no participa/);

  await signIn(invited);
  await assert.rejects(request(privatePet), /no está disponible/);
  assert.equal((await inbox())[0].recibida, true);
  await assert.rejects(request(pet), /pendiente/);
  await respond(invitation.id, 'aceptar');
  await assert.rejects(request(pet), /ya está vinculada/);

  await signIn(applicant);
  await request(pet);
  const [firstRequest] = await inbox();
  await respond(firstRequest.id, 'cancelar');
  assert.deepEqual(await inbox(), []);
  await request(pet);

  await signIn(owner);
  const [secondRequest] = await inbox();
  assert.equal(secondRequest.recibida, true);
  await respond(secondRequest.id, 'rechazar');

  await signIn(applicant);
  await request(pet);
  await signIn(owner);
  const [thirdRequest] = await inbox();
  await respond(thirdRequest.id, 'aceptar');
  assert.deepEqual(await inbox(), []);

  await db.exec('reset role');
  const { rows } = await db.query(`
    select ladra.rol_familiar_de_animal($1, $2) as owner,
           ladra.rol_familiar_de_animal($1, $3) as invited,
           ladra.rol_familiar_de_animal($1, $4) as applicant
  `, [pet, owner, invited, applicant]);
  assert.deepEqual(rows, [{ owner: 'dueno_principal', invited: 'secundario', applicant: 'secundario' }]);
});
