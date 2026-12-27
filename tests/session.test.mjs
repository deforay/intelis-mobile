import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnsent, endSession, hasPin, mustLock, pinProblem, readLastSignIn, readSession, resumeSession, savePin, startSession, tryPin,
} from '../src/session/session.ts';
import { newTablet } from './helpers.mjs';

const session = { url: 'https://a.example', token: 't', userId: 'u1', userName: 'Test User' };
const addSample = (db, code, unsent, user = 'u1') => db.run(
  `INSERT INTO samples (test, app_sample_code, user_id, unsent, answers) VALUES ('vl', ?, ?, ?, '{}')`, [code, user, unsent]
);
const codes = async db => (await db.all('SELECT app_sample_code FROM samples ORDER BY 1')).map(row => row.app_sample_code);

test('a sign-out leaves only unsent samples and the last server and username', async () => {
  const db = await newTablet();
  await startSession(db, session, ' test ');
  await savePin(db, '2580');
  await addSample(db, 'sent', 0);
  await addSample(db, 'unsent', 1);
  await endSession(db);

  assert.equal(await readSession(db), null);
  assert.equal(await hasPin(db), false);
  assert.deepEqual(await codes(db), ['unsent']);
  assert.deepEqual(await readLastSignIn(db), { url: 'https://a.example', userName: 'test' });
});

test('a new sign-in removes sent samples and the old PIN, and keeps unsent samples of every user', async () => {
  const db = await newTablet();
  await savePin(db, '2580');
  await addSample(db, 'mine', 1);
  await addSample(db, 'other', 1, 'u2');
  await addSample(db, 'sent', 0);
  await startSession(db, session, 'test');

  assert.deepEqual(await codes(db), ['mine', 'other']);
  assert.equal(await hasPin(db), false);
  assert.equal(await countUnsent(db, 'u1'), 1);
  assert.equal(await countUnsent(db), 2);
});

test('a sign-in that never got a PIN ends at the next start, and unsent samples stay', async () => {
  const db = await newTablet();
  await startSession(db, session, 'test');
  await addSample(db, 'unsent', 1);
  assert.equal(await resumeSession(db), null);
  assert.equal(await readSession(db), null);
  assert.deepEqual(await codes(db), ['unsent']);

  await startSession(db, session, 'test');
  await savePin(db, '2580');
  assert.deepEqual(await resumeSession(db), session);
});

test('five wrong PINs end the session and keep the unsent samples', async () => {
  const db = await newTablet();
  await startSession(db, session, 'test');
  await savePin(db, '2580');
  await addSample(db, 'unsent', 1);
  for (const left of [4, 3, 2, 1, 0]) {
    assert.deepEqual(await tryPin(db, '9999'), { ok: false, triesLeft: left });
  }
  assert.equal(await readSession(db), null);
  assert.equal((await tryPin(db, '2580')).ok, false);
  assert.deepEqual(await codes(db), ['unsent']);
});

test('the right PIN starts the count again', async () => {
  const db = await newTablet();
  await savePin(db, '2580');
  await tryPin(db, '9999');
  await tryPin(db, '9999');
  assert.deepEqual(await tryPin(db, '2580'), { ok: true, triesLeft: 5 });
  assert.equal((await tryPin(db, '9999')).triesLeft, 4);
});

test('a PIN that is easy to guess is refused', () => {
  for (const pin of ['123', '12a4', '12345', '1111', '1234', '9876']) {
    assert.notEqual(pinProblem(pin), null, pin);
  }
  assert.equal(pinProblem('2580'), null);
});

test('the app locks after 5 minutes in the background, and when the times make no sense', () => {
  assert.equal(mustLock(null, 1000), false);
  assert.equal(mustLock(1000, 1000 + 299_999), false);
  assert.equal(mustLock(1000, 1000 + 300_000), true);
  assert.equal(mustLock(1000, 999), true);
});
