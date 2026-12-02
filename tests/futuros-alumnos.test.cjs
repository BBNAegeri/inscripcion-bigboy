const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { PGlite } = require('@electric-sql/pglite');

const sharedUser = '10000000-0000-4000-8000-000000000001';
const oldUser = '10000000-0000-4000-8000-000000000002';
const other = '10000000-0000-4000-8000-000000000003';
const legacy = '20000000-0000-4000-8000-000000000001';
const lead = '20000000-0000-4000-8000-000000000002';

test('CRM migrations preserve legacy data and enforce the schema and single verified UUID', async () => {
  const db = new PGlite();
  const migrate = file => db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations', file), 'utf8'));
  const login = id => db.exec(`set role authenticated; set request.jwt.claim.sub = '${id}'`);
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
      insert into auth.users values
        ('${sharedUser}', 'bigboynautica@gmail.com', null),
        ('${oldUser}', 'anterior@example.test', now()),
        ('${other}', 'otro@example.test', now());
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;`);
    await migrate('20261202180000_futuros_alumnos.sql');
    await login(other);
    await assert.rejects(db.query('select * from public.futuros_alumnos'), /permission denied/);
    await db.exec(`reset role;
      insert into public.futuros_alumnos
        (id, owner_id, telefono, curso, convocatoria, anio, estado, observaciones)
      values ('${legacy}', '${sharedUser}', '600123456', 'PER', 'Marzo', 2025, 'nuevo', repeat('a', 2000));`);
    await migrate('20261202190000_futuros_alumnos_convocatorias.sql');
    await login(sharedUser);
    assert.deepEqual((await db.query('select public.futuros_alumnos_acceso() as acceso')).rows, [{ acceso: false }]);
    await db.exec(`reset role;
      insert into crm_private.futuros_alumnos_usuarios (nombre, usuario_id)
      values ('Rafael', '${sharedUser}'), ('Pilar', '${oldUser}');`);
    const finalMigration = '20261202200000_futuros_alumnos_cuenta_compartida.sql';
    await assert.rejects(migrate(finalMigration), /no tiene el correo confirmado/);
    await db.exec(`rollback; update auth.users set email_confirmed_at = now() where id = '${sharedUser}';`);
    await db.exec(`update auth.users set email = 'BIGBOYNAUTICA@gmail.com' where id = '${other}';`);
    await assert.rejects(migrate(finalMigration), /más de una cuenta confirmada/);
    await db.exec(`rollback; update auth.users set email = 'otro@example.test' where id = '${other}';`);
    await migrate(finalMigration);
    await assert.rejects(db.query(`insert into crm_private.futuros_alumnos_cuenta (usuario_id) values ('${other}')`), /duplicate key/);
    await login(oldUser);
    assert.deepEqual((await db.query('select public.futuros_alumnos_acceso() as acceso')).rows, [{ acceso: false }]);
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from public.futuros_alumnos'), /permission denied/);
    await login(sharedUser);
    assert.deepEqual((await db.query('select public.futuros_alumnos_acceso() as acceso')).rows, [{ acceso: true }]);
    const [old] = (await db.query('select * from public.futuros_alumnos')).rows;
    assert.equal(old.estado, 'pendiente');
    assert.equal(old.convocatoria, null);
    assert.equal(old.anio, 2025);
    assert.match(old.observaciones, /Convocatoria anterior: Marzo$/);

    for (const month of ['abril', 'julio', 'septiembre', 'diciembre']) {
      await db.query('insert into public.futuros_alumnos (telefono, convocatoria, anio) values ($1,$2,2026)', ['600123456', month]);
    }
    for (const type of ['radio','pnb','per_motor','per_vela','per_vela_motor','ampliacion_per','py','cy']) {
      await db.query("insert into public.futuros_alumnos (telefono, curso, practica) values ($1,'PRACTICAS',$2)", ['600123456', type]);
    }
    const add = `insert into public.futuros_alumnos (id,telefono,curso,practica,fecha_independiente)
      values ('${lead}', '0034 600 123 456','PRACTICAS','per_motor','2026-07-14') on conflict (id) do nothing`;
    await db.exec(add);
    await db.exec(add);
    for (const [fields, values] of [
      ['curso', "'PRACTICAS'"], ['curso, practica', "'PRACTICAS','otro'"],
      ['curso, practica', "'PER','radio'"], ['convocatoria', "'abril'"],
      ['convocatoria, anio', "'marzo',2026"],
      ['curso, fecha_independiente', "'PER','2026-07-14'"],
      ['fecha_independiente', "'2026-07-14'"],
      ['curso, fecha_independiente, anio', "'LN','2026-07-14',2026"],
      ['estado', "'nuevo'"]
    ]) {
      await assert.rejects(db.query(`insert into public.futuros_alumnos (telefono,${fields})
        values ('600123456',${values})`), /check constraint/);
    }
    await assert.rejects(db.query("insert into public.futuros_alumnos (telefono) values ('001234')"), /check constraint/);
    await assert.rejects(db.query(`update public.futuros_alumnos set owner_id = '${oldUser}' where id = '${lead}'`), /permission denied/);
    await login(sharedUser);
    const [shared] = (await db.query('select * from public.futuros_alumnos where id = $1', [lead])).rows;
    assert.equal(shared.telefono_normalizado, '34600123456');
    assert.equal(shared.owner_id, sharedUser);
    for (const state of ['pendiente','contactado','confirmado','formulario_enviado','matriculado','descartado']) {
      await db.query('update public.futuros_alumnos set estado = $1 where id = $2', [state, lead]);
    }
    const [updated] = (await db.query('select * from public.futuros_alumnos where id = $1', [lead])).rows;
    assert.equal(updated.estado, 'descartado');
    assert.ok(updated.updated_at > shared.updated_at);
    assert.equal((await db.query("update public.futuros_alumnos set estado = 'pendiente' where id = $1 and updated_at = $2 returning id", [lead, shared.updated_at])).rows.length, 0);
    await login(other);
    assert.equal((await db.query('select * from public.futuros_alumnos')).rows.length, 0);
    assert.equal((await db.query('delete from public.futuros_alumnos returning id')).rows.length, 0);
    assert.equal((await db.query("update public.futuros_alumnos set estado = 'confirmado' returning id")).rows.length, 0);
    await assert.rejects(db.query("insert into public.futuros_alumnos (telefono) values ('600123456')"), /row-level security/);
    await assert.rejects(db.query('select * from crm_private.futuros_alumnos_cuenta'), /permission denied/);
    await login(sharedUser);
    assert.equal((await db.query('delete from public.futuros_alumnos where id = $1 returning id', [lead])).rows.length, 1);
    await login(sharedUser);
    assert.equal((await db.query('select id from public.futuros_alumnos where id = $1', [lead])).rows.length, 0);
    assert.ok((await db.query("select id from public.futuros_alumnos where telefono_normalizado = '34600123456'")).rows.length > 1);
    await db.exec('reset role');
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/rollback/desactivar_futuros_alumnos.sql'), 'utf8'));
    const rowCount = (await db.query('select id from public.futuros_alumnos')).rows.length;
    assert.ok(rowCount > 1);
    await login(sharedUser);
    assert.equal((await db.query('select id from public.futuros_alumnos')).rows.length, 0);
    assert.deepEqual((await db.query('select public.futuros_alumnos_acceso() as acceso')).rows, [{ acceso: false }]);
  } finally {
    await db.close();
  }
});
