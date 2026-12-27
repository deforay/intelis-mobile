// Runs the copy on a real database with the old app's own sample tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { prepareSchema } from '../src/db/schema.ts';
import { takeOverUnsentSamples } from '../src/db/take-over.ts';
import { newTablet, wrap } from './helpers.mjs';

const script = fs.readFileSync(new URL('old-app/sample-tables-2.2.0.sql', import.meta.url), 'utf8');
const oldTablet = () => {
  const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  sqlite.exec(script);
  return sqlite;
};
const add = (sqlite, table, code, synced, user = 'u1') => sqlite.prepare(
  `INSERT INTO ${table} (unique_id, user_id, app_sample_code, is_synced, sample_collection_date) VALUES (?, ?, ?, ?, '2026-12-01')`
).run(`id-${table}-${code}-${user}`, user, code, synced);
const saved = async db => (await db.all('SELECT test, app_sample_code, user_id, unsent FROM samples ORDER BY 1, 2'))
  .map(row => Object.values(row).join(' '));

test('only unsent samples are copied, of every test and every user', async () => {
  const old = oldTablet();
  add(old, 'vl_request_form', 'V1', 'false');
  add(old, 'vl_request_form', 'V2', 'false', 'u2');
  add(old, 'vl_request_form', 'V3', 'true');
  add(old, 'eid_form', 'E1', 'false');
  add(old, 'eid_form', 'E2', null);
  add(old, 'form_covid19', 'C1', 'false');
  const db = await newTablet();

  assert.equal(await takeOverUnsentSamples(wrap(old), db), 4);
  assert.deepEqual(await saved(db), ['covid-19 C1 u1 1', 'eid E1 u1 1', 'vl V1 u1 1', 'vl V2 u2 1']);
});

test('the whole old row is kept', async () => {
  const old = oldTablet();
  add(old, 'vl_request_form', 'V1', 'false');
  old.exec(`UPDATE vl_request_form SET patient_first_name = 'Zoë "Z" O''Neil', patient_age_in_years = 34`);
  const db = await newTablet();
  await takeOverUnsentSamples(wrap(old), db);

  const [{ answers }] = await db.all('SELECT answers FROM samples');
  assert.deepEqual(JSON.parse(answers).oldApp, { ...old.prepare('SELECT * FROM vl_request_form').get() });
});

test('a second start copies nothing, so a sample that was sent does not come back', async () => {
  const old = oldTablet();
  add(old, 'eid_form', 'E1', 'false');
  const db = await newTablet();
  await takeOverUnsentSamples(wrap(old), db);
  await db.run('UPDATE samples SET unsent = 0');

  assert.equal(await takeOverUnsentSamples(wrap(old), db), 0);
  assert.deepEqual(await saved(db), ['eid E1 u1 0']);
});

test('a fault half way saves nothing, and the next start copies everything', async () => {
  const old = oldTablet();
  add(old, 'vl_request_form', 'V1', 'false');
  add(old, 'eid_form', 'E1', 'false');
  const db = await newTablet();
  const reader = wrap(old);
  const broken = { ...reader, all: async (sql, values) => {
    if (sql.includes('FROM eid_form')) throw new Error('disk');
    return reader.all(sql, values);
  } };

  await assert.rejects(takeOverUnsentSamples(broken, db), /disk/);
  assert.deepEqual(await saved(db), []);
  assert.equal(await takeOverUnsentSamples(reader, db), 2);
});

test('an old database without tables has nothing to copy', async () => {
  assert.equal(await takeOverUnsentSamples(wrap(new DatabaseSync(':memory:')), await newTablet()), 0);
});

test('the database is prepared once, and a newer one is refused', async () => {
  const db = await newTablet();
  await prepareSchema(db);
  await db.run('PRAGMA user_version = 99');
  await assert.rejects(prepareSchema(db), /newer version/);
});
