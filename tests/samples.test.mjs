import { vlFromServer } from '../src/samples/vl.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { takeOverUnsentSamples } from '../src/db/take-over.ts';
import { inTransaction } from '../src/db/types.ts';
import { fromOldDate } from '../src/forms/shared/dates.ts';
import { installationId, newSampleCode, saveTabletId } from '../src/samples/sample-code.ts';
import {
  addSample, claimOldSamples, listSamples, readSample, unsentOfOthers, unsentElsewhere, updateSample, isFinal, SampleClosed } from '../src/samples/samples.ts';
import { opensReportOf, readsResultOf } from '../src/session/may.ts';
import { fetchReport } from '../src/samples/report.ts';
import { rejection } from '../src/samples/rows.ts';
import { eidBody, eidFromServer, fromOldEid } from '../src/samples/eid.ts';
import { vlBody } from '../src/samples/vl.ts';
import { discardEdit, prepare, sync, sendSamples, updateLists } from '../src/samples/sync.ts';
import { draftName, openForms, saveDraft } from '../src/samples/drafts.ts';
import { deleteOldSamples } from '../src/samples/old-samples.ts';
import { autoSync, RECENT_MS } from '../src/samples/auto-sync.ts';
import { listsFor, readReference } from '../src/server/reference.ts';
import { onBlocked, TabletBlocked } from '../src/session/blocked.ts';
import { endSession, hasPin, readSession, savePin, startSession, tryPin } from '../src/session/session.ts';
import { failRows, setupRows, tellRow } from '../src/samples/setup.ts';
import { isWorking, working } from '../src/samples/working.ts';
import { newTablet, wrap } from './helpers.mjs';
import { oldEidBody } from './old-app/eid-body-2.2.0.mjs';
import { oldVlBody } from './old-app/vl-body-2.2.0.mjs';

const URL_A = 'https://a.example';
const random = count => crypto.getRandomValues(new Uint8Array(count));
const session = { url: URL_A, token: 't1', userId: 'u1', userName: 'One', privileges: { vl: { 'vl-requests': ['view'] } } };
const one = { url: URL_A, userId: 'u1' };
const DECEMBER = new Date(2026, 11, 26, 10, 0);
const newSample = (values = { labId: '10' }, userId = 'u1') => ({
  test: 'vl', userId, url: URL_A, values, names: { labId: 'Lab' }, now: DECEMBER, nowText: '2026-12-26 10:00', random,
});

/** Answers each call with the function, and keeps what was sent. */
function server(t, answerTo) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ path: url.slice(URL_A.length), token: options.headers.Authorization, body });
    const answer = await answerTo(url.slice(URL_A.length), body);
    return new Response(JSON.stringify(answer.body ?? answer), { status: answer.httpStatus ?? 200 });
  });
  return calls;
}
const accept = body => ({
  status: 'success',
  data: body.data.map((one, i) => ({ status: 'success', appSampleCode: one.appSampleCode, uniqueId: `s-${one.appSampleCode}`, sampleCode: `VL${i}`, resultVersion: 'v1' })),
});
const lists = { status: 1, data: { phoneId: 23, facilitiesList: [], testingLabsList: [], userList: [] } };
const tabletOf = db => ({ db, device: { appVersion: '3.0.0', deviceId: 'd1', osVersion: '16' }, random, now: () => DECEMBER.getTime() });
const signedIn = async () => {
  const db = await newTablet();
  await startSession(db, session, 'one');
  return db;
};

test('codes count up for each month and never repeat', async () => {
  const db = await newTablet();
  await installationId(db, 'd1', random);
  assert.match(await newSampleCode(db, 'vl', URL_A, DECEMBER, random), /^AVL2612-[2-9A-HJKMNP-Z]{6}$/);
  await saveTabletId(db, 23, URL_A);
  const codes = [];
  for (const date of [DECEMBER, DECEMBER, new Date(2027, 0, 1), DECEMBER]) {
    codes.push(await newSampleCode(db, 'vl', URL_A, date, random));
  }
  assert.deepEqual(codes, ['AVL2612-023-0001', 'AVL2612-023-0002', 'AVL2701-023-0001', 'AVL2612-023-0003']);
  assert.match(await newSampleCode(db, 'vl', 'https://b.example', DECEMBER, random), /^AVL2612-[2-9A-HJKMNP-Z]{6}$/);
});

test('a sign-out keeps the installation and its counts', async () => {
  const db = await signedIn();
  const id = await installationId(db, 'd1', random);
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  await saveTabletId(db, 23, URL_A);
  await addSample(db, newSample());
  await endSession(db);
  assert.equal(await installationId(db, 'd1', random), id);
  assert.equal(await addSample(db, newSample()), 'AVL2612-023-0002');
  assert.notEqual(await installationId(db, 'another tablet', random), id);
});

test('saves at the same moment get their own code', async () => {
  const db = await signedIn();
  await installationId(db, 'd1', random);
  await saveTabletId(db, 23, URL_A);
  const codes = await Promise.all([1, 2, 3, 4].map(() => addSample(db, newSample())));
  assert.equal(new Set(codes).size, 4);
  assert.equal((await listSamples(db, 'vl', one)).length, 4);
});

test('a saved sample is sent once, and keeps what InteLIS answered', async t => {
  const db = await signedIn();
  const calls = server(t, (path, body) => {
    // The app must not restart for a new version now.
    assert.equal(isWorking(), true);
    return path.includes('init') ? lists : /fetch|get/.test(path) ? { data: [] } : accept(body);
  });
  const code = await addSample(db, newSample());
  assert.deepEqual(await sync(tabletOf(db)), { sent: 1, refused: [], results: 0 });

  const sample = await readSample(db, 'vl', one, code);
  assert.deepEqual([sample.unsent, sample.sampleCode, sample.resultVersion], [false, 'VL0', 'v1']);
  assert.deepEqual(calls.map(call => call.path), ['/api/v1.1/init.php', '/api/v1.1/vl/save-request.php', '/api/v1.1/vl/get-request.php', '/api/v1.1/vl/fetch-results.php']);
  assert.equal(calls[1].token, 'Bearer t1');
  assert.deepEqual(calls[1].body.capabilities.supports, ['result-version', 'request-form-fields']);

  await sync(tabletOf(db));
  assert.ok(!calls.slice(4).some(call => call.path.includes('save')));
});

test('an edit during the upload stays unsent', async t => {
  const db = await signedIn();
  const code = await addSample(db, newSample());
  server(t, async (path, body) => {
    const sample = await readSample(db, 'vl', one, code);
    await updateSample(db, one, sample, { labId: '10', patientArtNo: 'new' }, {}, '2026-12-26 10:05');
    return accept(body);
  });
  await sendSamples(tabletOf(db), ['u1']);
  const sample = await readSample(db, 'vl', one, code);
  assert.deepEqual([sample.unsent, sample.values.patientArtNo], [true, 'new']);
});

test('a refused sample stays unsent with its reason, and an edit clears the reason', async t => {
  const db = await signedIn();
  const code = await addSample(db, newSample());
  server(t, () => ({ status: 'failed', data: [{ status: 'failed', appSampleCode: code, message: 'Missing required fields' }] }));
  const { sent, refused } = await sendSamples(tabletOf(db), ['u1']);
  assert.deepEqual([sent, refused], [0, [{ appSampleCode: code, reason: 'Missing required fields' }]]);
  const sample = await readSample(db, 'vl', one, code);
  assert.deepEqual([sample.unsent, sample.refusedReason], [true, 'Missing required fields']);
  await updateSample(db, one, sample, sample.values, {}, '2026-12-26 10:05');
  assert.equal((await readSample(db, 'vl', one, code)).refusedReason, '');
});

test('without a connection, or with an expired sign-in, every sample stays unsent', async t => {
  const db = await signedIn();
  await addSample(db, newSample());
  const fetching = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('no network'); });
  await assert.rejects(sync(tabletOf(db)), { kind: 'offline' });
  fetching.mock.mockImplementation(async () => new Response('{}', { status: 401 }));
  await assert.rejects(sync(tabletOf(db)), { kind: 'expired' });
  assert.equal((await listSamples(db, 'vl', one))[0].unsent, true);
});

test('when InteLIS kept the result of the lab, the tablet forgets its version', async t => {
  const db = await signedIn();
  const code = await addSample(db, newSample());
  server(t, () => ({ data: [{ status: 'success', appSampleCode: code, resultVersion: 'v9', resultKept: true }] }));
  await sendSamples(tabletOf(db), ['u1']);
  assert.equal((await readSample(db, 'vl', one, code)).resultVersion, '');
});

test('a new token is used from then on', async t => {
  const db = await signedIn();
  for (let i = 0; i < 6; i++) {
    await addSample(db, newSample());
  }
  const calls = server(t, (path, body) => ({ ...accept(body), token: 't2' }));
  assert.equal((await sendSamples(tabletOf(db), ['u1'])).sent, 6);
  assert.deepEqual(calls.map(call => [call.token, call.body.data.length]), [['Bearer t1', 5], ['Bearer t2', 1]]);
  assert.equal((await readSession(db)).token, 't2');
});

test('a colleague can send unsent samples, which then leave the tablet', async t => {
  const db = await signedIn();
  await addSample(db, newSample({ labId: '10' }, 'u2'));
  await addSample(db, newSample({ labId: '10' }, 'u2'));
  await addSample(db, newSample());
  assert.deepEqual(await unsentOfOthers(db, one), [{ userId: 'u2', total: 2 }]);

  const calls = server(t, (path, body) => path.includes('init') ? lists : accept(body));
  assert.equal((await sync(tabletOf(db))).sent, 1);
  assert.equal(calls[1].body.data.length, 1);
  assert.deepEqual(await unsentOfOthers(db, one), [{ userId: 'u2', total: 2 }]);

  assert.equal((await sendSamples(tabletOf(db), ['u2'])).sent, 2);
  assert.deepEqual([calls[1], calls.at(-1)].map(call => call.body.data.map(sample => sample.createdBy)), [['u1'], ['u2', 'u2']]);
  assert.deepEqual(await unsentOfOthers(db, one), []);
  assert.deepEqual([(await listSamples(db, 'vl', { ...one, userId: 'u2' })).length, (await listSamples(db, 'vl', one)).length], [0, 1]);
});

test('a change by a colleague to a sample that InteLIS has names the colleague', async t => {
  const db = await signedIn();
  const calls = server(t, (path, body) => path.includes('init') ? lists : accept(body));
  await addSample(db, newSample({ labId: '10', approvedBy: 'u1' }, 'u2'));
  await db.run("UPDATE samples SET server_unique_id = 'known'");

  await sendSamples(tabletOf(db), ['u2']);
  const { createdBy, approvedBy } = calls.at(-1).body.data[0];
  assert.deepEqual([createdBy, approvedBy], ['u2', 'u1']);
});

test('a fault in the lists does not stop the samples', async t => {
  const db = await signedIn();
  await addSample(db, newSample());
  server(t, (path, body) => path.includes('init') ? { httpStatus: 500, body: { message: 'fault' } } : accept(body));
  assert.equal((await sync(tabletOf(db))).sent, 1);
  await assert.rejects(sync(tabletOf(db)), /fault/);
});

test('two syncs at the same moment send each sample once', async t => {
  const db = await signedIn();
  await addSample(db, newSample());
  const calls = server(t, (path, body) => path.includes('init') ? lists : accept(body));
  await Promise.all([sync(tabletOf(db)), sync(tabletOf(db))]);
  assert.equal(calls.filter(call => call.path.includes('save-request')).length, 1);
});

test('the lists keep active facilities by county, and VL labs only', async t => {
  const db = await signedIn();
  const facility = (id, name, more = {}) => ({
    facility_id: id, facility_name: name, facility_state_id: 1, facility_state: 'State', facility_district_id: 2,
    facility_district: 'County', status: 'active', ...more,
  });
  server(t, () => ({
    status: 1,
    data: {
      phoneId: 23,
      facilitiesList: [facility(12, 'B'), facility(11, 'A'), facility(13, 'Closed', { status: 'inactive' })],
      testingLabsList: [{ value: 10, show: 'Lab', test_type: 'eid' }, { value: 10, show: 'Lab', test_type: 'vl' }],
      userList: [{ user_id: 'u2', user_name: 'Two', phone_number: null }],
    },
  }));
  await updateLists(tabletOf(db));
  const { lists: saved, userNames } = await readReference(db, URL_A);
  assert.deepEqual(saved.facilities, [{ value: '11', label: 'A', within: '2' }, { value: '12', label: 'B', within: '2' }]);
  assert.deepEqual([saved.provinces.length, saved.districts.length, saved.vlLabs.length], [1, 1, 1]);
  assert.equal(userNames.u2, 'Two');
});

test('a sample never goes to another server, and a user there does not see it', async t => {
  const db = await signedIn();
  await addSample(db, newSample());
  await addSample(db, newSample({ labId: '10' }, 'u2'));
  const other = { ...session, url: 'https://b.example' };
  await startSession(db, other, 'one');
  const calls = server(t, () => lists);
  assert.equal((await sendSamples(tabletOf(db), ['u1', 'u2'])).sent, 0);
  assert.equal(calls.length, 0);
  assert.deepEqual([await listSamples(db, 'vl', other), await unsentOfOthers(db, other)], [[], []]);
  assert.deepEqual(await unsentElsewhere(db, other.url), [{ url: URL_A, total: 2 }]);
});

test('a sync stops when the user signs out, and saves nothing for the next user', async t => {
  const db = await signedIn();
  for (let i = 0; i < 6; i++) {
    await addSample(db, newSample());
  }
  const calls = server(t, async (path, body) => {
    if (path.includes('init')) {
      return lists;
    }
    await startSession(db, { ...session, userId: 'u9', token: 't9' }, 'nine');
    return { ...accept(body), token: 't2' };
  });
  await assert.rejects(sync(tabletOf(db)), /signed out/);
  assert.equal(calls.length, 2);
  const now = await readSession(db);
  assert.deepEqual([now.userId, now.token], ['u9', 't9']);
  assert.equal((await unsentOfOthers(db, { ...one, userId: 'u9' }))[0].total, 1);
});

test('a sync sends nothing when the user changes while the lists arrive', async t => {
  const db = await signedIn();
  await addSample(db, newSample());
  const calls = server(t, async () => {
    await startSession(db, { ...session, userId: 'u9', token: 't9' }, 'nine');
    return lists;
  });
  await assert.rejects(sync(tabletOf(db)), /signed out/);
  assert.deepEqual(calls.map(call => call.path), ['/api/v1.1/init.php']);
});

test('lists that arrive after a sign-out are not saved', async t => {
  const db = await signedIn();
  server(t, async () => { await endSession(db); return lists; });
  await updateLists(tabletOf(db));
  assert.deepEqual([await readReference(db, URL_A), await readSession(db)], [null, null]);
});

test('a sample of the old app goes only to a server that knows its user, or its clinic by id and name', async t => {
  const db = await signedIn();
  const old = (code, user, row) => db.run(
    `INSERT INTO samples (test, app_sample_code, user_id, unsent, answers) VALUES ('vl', ?, ?, 1, ?)`,
    [code, user, JSON.stringify({ oldApp: row })]
  );
  await old('mine', 'u1', {});
  await old('colleague', 'u2', {});
  await old('left the clinic', 'gone', { facility_id: 11, facility_name: 'Clinic A' });
  await old('same number, other clinic', 'x', { facility_id: 11, facility_name: 'Clinic Z' });
  await old('nothing known', 'y', {});
  server(t, () => ({ status: 1, data: {
    userList: [{ user_id: 'u2', user_name: 'Two' }],
    facilitiesList: [{ facility_id: 11, facility_name: 'Clinic A', facility_state_id: 1, facility_state: 'S', facility_district_id: 2, facility_district: 'D', status: 'active' }],
  } }));
  assert.deepEqual(await unsentOfOthers(db, one), []);
  await updateLists(tabletOf(db));
  assert.deepEqual((await listSamples(db, 'vl', one)).map(sample => sample.appSampleCode), ['mine']);
  assert.deepEqual(await unsentOfOthers(db, one), [{ userId: 'gone', total: 1 }, { userId: 'u2', total: 1 }]);
  assert.deepEqual(await unsentElsewhere(db, URL_A), [{ url: '', total: 2 }]);
});

// The server does not read these keys.
const NOT_READ = [
  'vl_sample_id', 'uniqueId', 'sampleCode', 'remoteSampleCode', 'isSynced', 'authToken', 'formId', 'status', 'serialNo',
  'provinceName', 'district', 'district_id', 'facilityName', 'implementingPartnerName', 'labName', 'rejectionReasonId',
  'reasonForVlResultChanges', 'vlResultAbsoluteDecimal', 'externalSampleCode',
];
const DATE = /^\d{4}-\d\d-\d\d|^\d\d-[A-Z][a-z]{2}-\d{4}/;
const comparable = body => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(body)))
  .filter(([key, value]) => !NOT_READ.includes(key) && value !== null && value !== '')
  .map(([key, value]) => [key, typeof value === 'object' ? value : DATE.test(value) ? fromOldDate(value) : String(value)]));

test('a VL sample of the old app is sent with every answer the old app would send', async () => {
  const old = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  old.exec(fs.readFileSync(new URL('old-app/sample-tables-2.2.0.sql', import.meta.url), 'utf8'));
  // Every column gets its own value, so a column that is mixed up or left out shows.
  const special = {
    vl_sample_id: 1, is_synced: 'false', user_id: 'u1', app_sample_code: 'AVL2612-1', sample_reordered: 'true',
    result: 'Some result', result_value_absolute: 'Some result', // the old app writes both
    reason_for_changing: JSON.stringify([
      { reason: 'Typing error', change_datetime: '2026-12-05 10:00', changed_by: 'u1' }, { msg: 'Repeat', dtime: '2026-12-06 10:00', usr: 'u2' },
    ]),
  };
  const columns = old.prepare('PRAGMA table_info(vl_request_form)').all().map(column => column.name);
  const valueOf = (name, i) => {
    if (name in special) return special[name];
    const day = `${String(i % 28 + 1).padStart(2, '0')}-Nov-2026`;
    if (/datetime$|^sample_collection_date$/.test(name)) return `${day} 1${i % 10}:${i % 50 + 10}:00`;
    return /(^|_)(date|dob|on)(_|$)/.test(name) ? day : `${name} ${i}`;
  };
  old.prepare(`INSERT INTO vl_request_form (${columns.map(name => `"${name}"`).join()}) VALUES (${columns.map(() => '?').join()})`)
    .run(...columns.map(valueOf));
  const row = old.prepare('SELECT * FROM vl_request_form').get();
  const db = await newTablet();
  await takeOverUnsentSamples(wrap(old), db);
  await claimOldSamples(db, URL_A, { user: id => id === 'u1', clinic: () => false, lab: () => false });

  const expected = comparable(oldVlBody(row));
  assert.ok(Object.keys(expected).length > 65, `only ${Object.keys(expected).length} answers compared`);
  const sample = await readSample(db, 'vl', one, 'AVL2612-1');
  assert.deepEqual(comparable(vlBody(sample)), expected);

  // Nothing is lost when the user opens the sample and saves it again.
  await updateSample(db, one, sample, sample.values, sample.names, sample.updatedOn);
  assert.deepEqual(comparable(vlBody(await readSample(db, 'vl', one, 'AVL2612-1'))), expected);
  assert.equal(sample.names.facilityId, row.facility_name);
});

const labRow = code => ({
  uniqueId: `s-${code}`, result: 'HIV-1 Detected 500', isSampleRejected: 'no', testingPlatform: 'GeneXpert', labId: 10, labName: 'Lab',
  sampleReceivedDate: '2026-12-21 08:00:00', sampleTestingDateAtLab: '2026-12-22 10:00:00', vlLog: 2.7, approvedBy: 'u5',
  approvedByName: 'Five', approvedOn: '2026-12-22 12:00:00', resultStatus: 8, resultVersion: 'v2',
  reasonForVlResultChanges: '[{"usr":"u5","msg":"Repeat","dtime":"2026-12-22 11:00"}]',
});
/** A tablet with one sent sample. `result` gives the row of the lab. */
const withSent = async (t, result) => {
  const db = await signedIn();
  const calls = server(t, (path, body) => {
    if (path.includes('init')) return lists;
    if (path.includes('get-request')) return { data: [] };
    return path.includes('fetch') ? { data: body.uniqueId.map(id => result(id.slice(2))) } : accept(body);
  });
  const code = await addSample(db, newSample({ labId: '10', patientArtNo: 'A1' }));
  return { db, code, calls };
};

test('a result of the lab reaches the sample, and goes back unchanged with an edit', async t => {
  const { db, code, calls } = await withSent(t, labRow);
  assert.equal((await sync(tabletOf(db))).results, 1);
  const sample = await readSample(db, 'vl', one, code);
  const { values } = sample;
  assert.deepEqual(
    [values.patientArtNo, values.hivDetection, values.vlResult, values.vlLog, values.sampleReceivedDate, values.approvedOnDateTime],
    ['A1', 'HIV-1 Detected', '500', '2.7', '2026-12-21 08:00', '2026-12-22 12:00']
  );
  assert.deepEqual([sample.unsent, sample.resultStatus, sample.resultVersion, sample.names.approvedBy], [false, '8', 'v2', 'Five']);
  assert.equal((await sync(tabletOf(db))).results, 0, 'the same result is not new again');

  await updateSample(db, one, sample, { ...values, patientArtNo: 'A2' }, sample.names, '2026-12-26 11:00');
  await sync(tabletOf(db));
  const [body] = calls.filter(call => call.path.includes('save')).at(-1).body.data;
  assert.deepEqual([body.result, body.vlResult, body.hivDetection, body.resultVersion], ['500', '500', 'HIV-1 Detected', 'v2']);
  assert.deepEqual(body.reasonForResultChanges, [{ reason: 'Repeat', change_datetime: '2026-12-22 11:00', changed_by: 'u5' }]);
});

test('an accepted sample is not asked for again', async t => {
  const { db, calls } = await withSent(t, code => ({ ...labRow(code), resultStatus: 7 }));
  await sync(tabletOf(db));
  await sync(tabletOf(db));
  assert.equal(calls.filter(call => call.path.includes('fetch')).length, 1);
});

test('an edit made while the results arrive is not overwritten', async t => {
  let edit;
  const { db, code } = await withSent(t, sent => labRow(sent));
  await sendSamples(tabletOf(db), ['u1']);
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('fetch')) await edit();
    return new Response(JSON.stringify(url.includes('init') ? lists : { data: url.includes('get') ? [] : [labRow(code)] }));
  });
  edit = async () => updateSample(db, one, await readSample(db, 'vl', one, code), { patientArtNo: 'mine' }, {}, '2026-12-26 11:00');
  await sync(tabletOf(db));
  const sample = await readSample(db, 'vl', one, code);
  assert.deepEqual([sample.unsent, sample.values, sample.resultVersion], [true, { patientArtNo: 'mine' }, 'v1']);
});

test('a save keeps the version of the result that the user saw', async t => {
  const { db, code } = await withSent(t, labRow);
  await sendSamples(tabletOf(db), ['u1']);
  const opened = await readSample(db, 'vl', one, code);
  await sync(tabletOf(db));
  assert.equal((await readSample(db, 'vl', one, code)).resultVersion, 'v2');
  await updateSample(db, one, opened, opened.values, opened.names, '2026-12-26 11:00');
  assert.equal((await readSample(db, 'vl', one, code)).resultVersion, 'v1');
});

test('a sign-out sends, and does not read results', async t => {
  const { db, calls } = await withSent(t, labRow);
  await sync(tabletOf(db), { results: false });
  assert.ok(calls.some(call => call.path.includes('save')));
  assert.ok(!calls.some(call => /fetch|get/.test(call.path)));
});

test('results of another user are left alone', async t => {
  const { db, code, calls } = await withSent(t, labRow);
  await sendSamples(tabletOf(db), ['u1']);
  await startSession(db, { ...session, userId: 'u2', token: 't2' }, 'two');
  await sync(tabletOf(db));
  assert.ok(!calls.some(call => call.path.includes('fetch')));
  assert.ok(code);
});

const requestRow = (code, more = {}) => ({
  ...labRow(code), result: null, isSampleRejected: null, resultStatus: 6, appSampleCode: code, sampleCode: 'VL9', facilityId: 11,
  facilityName: 'Clinic', districtId: 2, district: 'County', provinceId: 1, provinceName: 'State', patientArtNo: 'S1', patientGender: 'not_record',
  patientDob: '1990-05-05', sampleCollectionDate: '2026-12-20 09:30:00', reasonForVLTesting: 1, lineOfTreatment: 2,
  requestCreatedDatetime: '2026-12-20 09:40:00', lastModifiedDatetime: '2026-12-21 09:40:00', ...more,
});
const withServer = async (t, rows, results = []) => {
  const db = await signedIn();
  const calls = server(t, (path, body) => {
    if (path.includes('init')) return lists;
    if (path.includes('get')) return { data: rows().filter(row => !body.uniqueId || body.uniqueId.includes(row.uniqueId)) };
    return path.includes('fetch') ? { data: results } : accept(body);
  });
  return { db, calls };
};

test('a sign-in brings the requests once, and an edit sends back what the form does not show', async t => {
  const { db, calls } = await withServer(t, () => [requestRow('AVL-7'), { ...requestRow('x'), appSampleCode: null }], [{ ...requestRow('AVL-7'), resultVersion: 'v6' }]);
  await prepare(tabletOf(db));
  await prepare(tabletOf(db));
  assert.equal(calls.filter(call => call.path.includes('get')).length, 1);
  const [sample, ...rest] = await listSamples(db, 'vl', one);
  assert.equal(rest.length, 0);
  const { values } = sample;
  assert.deepEqual(
    [sample.sampleCode, sample.unsent, sample.resultVersion, sample.createdOn, sample.names.facilityId, values.districtId, values.vlTestReason,
      values.patientGender, values.patientDob, values.sampleCollectionDate],
    ['VL9', false, 'v6', '2026-12-20 09:40', 'Clinic', '2', '1', 'unreported', '1990-05-05', '2026-12-20 09:30']
  );
  await updateSample(db, one, sample, { ...values, patientArtNo: 'S2' }, sample.names, '2026-12-26 11:00');
  await sendSamples(tabletOf(db), ['u1']);
  const [body] = calls.at(-1).body.data;
  assert.deepEqual([body.lineOfTreatment, body.patientArtNo, body.appSampleCode, body.vlTestReason], [2, 'S2', 'AVL-7', '1']);
});

test('a sign-in tells each step, with what came', async t => {
  const decided = { ...requestRow('AVL-7'), resultStatus: 7, result: '900', isSampleRejected: 'no', resultVersion: 'v6' };
  const { db } = await withServer(t, () => ['AVL-7', 'AVL-8'].map(code => requestRow(code)), [decided]);
  const told = [];
  await prepare(tabletOf(db), (step, count) => told.push(count === undefined ? step : `${step} ${count}`));
  const { lists: { facilities } } = await readReference(db, URL_A);
  const tests = setupRows(await readSession(db)).map(row => row.step).slice(1, -1);
  assert.deepEqual(told.slice(0, 4), ['lists', `lists ${facilities.length}`, 'vl', 'vl 2']);
  assert.deepEqual(told.slice(-2), ['results', 'results 1']);
  assert.deepEqual(told.filter((_, i) => i % 2 === 0), ['lists', ...tests, 'results']);
});

test('a user of a lab chooses only that lab, and a sample keeps the lab it has', () => {
  const labs = ids => ids.map(value => ({ value, label: `Lab ${value}` }));
  const lists = { vlLabs: labs(['1', '2', '3']), eidLabs: labs(['2', '3']), facilities: labs(['9']) };
  const ids = (ownLabId, saved) => {
    const { vlLabs, eidLabs } = listsFor({ lists, ownLabId }, saved);
    return [vlLabs, eidLabs].map(list => list.map(lab => lab.value).join());
  };
  assert.deepEqual(ids('2'), ['2', '2']);
  assert.deepEqual(ids('2', '3'), ['2,3', '2,3']);
  assert.deepEqual(ids('1'), ['1', '2,3'], 'the lab does not do EID');
  assert.deepEqual(ids(''), ['1,2,3', '2,3']);
  assert.deepEqual(ids(undefined), ['1,2,3', '2,3']);
  assert.deepEqual(listsFor({ lists, ownLabId: '2' }).facilities, lists.facilities);
});

test('the page after a sign-in shows which step failed', () => {
  const session = { form: 1, isLabUser: false, privileges: {} };
  let rows = tellRow(tellRow(setupRows(session), 'lists'), 'lists', 1200);
  assert.deepEqual([rows[0].state, rows[0].detail], ['done', '1,200 clinics']);
  rows = failRows(tellRow(rows, 'results'));
  assert.deepEqual([rows[0].state, rows.at(-1).state], ['done', 'failed']);
  assert.equal(tellRow(rows, 'results', 1).at(-1).detail, '1 result');
});

test('a download does not touch an unsent edit, also not of another user', async t => {
  const { db } = await withServer(t, () => ['AVL-7', 'AVL-8'].map(code => requestRow(code)));
  await prepare(tabletOf(db));
  const sample = await readSample(db, 'vl', one, 'AVL-7');
  await updateSample(db, one, sample, { patientArtNo: 'mine' }, {}, '2026-12-26 11:00');
  await db.run("UPDATE samples SET user_id = 'u5', unsent = 1, answers = '{}' WHERE app_sample_code = 'AVL-8'");
  t.mock.method(globalThis, 'fetch', async url => new Response(JSON.stringify(
    url.includes('save') ? { data: [] } : { data: [requestRow('AVL-7'), requestRow('AVL-8')] }
  )));
  await sync(tabletOf(db));
  assert.deepEqual((await readSample(db, 'vl', one, 'AVL-7')).values, { patientArtNo: 'mine' });
  const other = await readSample(db, 'vl', { url: URL_A, userId: 'u5' }, 'AVL-8');
  assert.deepEqual([other.unsent, other.values], [true, {}]);
});

test('a discarded edit gives the sample as InteLIS has it', async t => {
  let row = requestRow('AVL-7');
  const { db } = await withServer(t, () => [row]);
  await prepare(tabletOf(db));
  const sample = await readSample(db, 'vl', one, 'AVL-7');
  await updateSample(db, one, sample, { patientArtNo: 'mine' }, {}, '2026-12-26 11:00');
  row = requestRow('AVL-7', { resultStatus: 7, result: '900', isSampleRejected: 'no' });
  await discardEdit(tabletOf(db), await readSample(db, 'vl', one, 'AVL-7'));
  const after = await readSample(db, 'vl', one, 'AVL-7');
  assert.deepEqual([after.unsent, after.values.patientArtNo, after.values.vlResult, after.resultStatus, after.refusedReason], [false, 'S1', '900', '7', '']);
});

test('a discard keeps the edit when InteLIS does not send the sample', async t => {
  let rows = [requestRow('AVL-7')];
  const { db } = await withServer(t, () => rows);
  await prepare(tabletOf(db));
  await updateSample(db, one, await readSample(db, 'vl', one, 'AVL-7'), { patientArtNo: 'mine' }, {}, '2026-12-26 11:00');
  rows = [];
  await assert.rejects(discardEdit(tabletOf(db), await readSample(db, 'vl', one, 'AVL-7')), /did not send/);
  assert.equal((await readSample(db, 'vl', one, 'AVL-7')).values.patientArtNo, 'mine');
});

test('a sync counts a result that comes with the requests', async t => {
  let row = requestRow('AVL-7');
  const { db } = await withServer(t, () => [row]);
  await prepare(tabletOf(db));
  row = requestRow('AVL-7', { result: '900', isSampleRejected: 'no', resultStatus: 8 });
  assert.equal((await sync(tabletOf(db))).results, 1);
  assert.equal((await sync(tabletOf(db))).results, 0);
});

const eidRow = (more = {}) => ({
  appSampleCode: 'AEID-1', uniqueId: 's-eid', sampleCode: 'EID9', facilityId: 11, facilityName: 'Clinic', districtId: 2, district: 'County',
  provinceId: 1, provinceName: 'State', labId: 10, labName: 'Lab', childId: 'I1', childName: 'Ana', childSurName: 'B', childDob: '2026-08-05',
  childAge: '4', childGender: 'female', motherTreatment: 'Pregnancy,Postnatal', specimenType: '1', sampleCollectionDate: '2026-12-20 09:30:00',
  mothersName: 'Not on the form', motherVlResult: '900', result: '', isSampleRejected: null, status: 6, resultDispatchedOn: null,
  requestCreatedDatetime: '2026-12-20 09:40:00', lastModifiedDatetime: '2026-12-21 09:40:00', ...more,
});
const eidSession = { ...session, privileges: { eid: { 'eid-requests': ['view'] } } };

test('EID: a sample of the old app goes to InteLIS with the same answers', () => {
  const old = {
    app_sample_code: 'E1', facility_id: 11, province_id: '1', lab_id: 10, child_id: 'I1', child_name: 'Ana', child_surname: 'B', child_age: '4',
    child_gender: 'female', mother_treatment: 'Pregnancy,Postnatal', specimen_type: '1', sample_collection_date: '20-Dec-2026 09:30:00',
    is_sample_rejected: 'no', result: 'positive', sample_rejection_id: '3', mother_vl_result: '900', clinician_name: '',
    reason_for_changing: '[{"reason":"Typing error","change_datetime":"2026-12-22 10:00","changed_by":"u1"}]',
  };
  const before = oldEidBody(old);
  const { values, names, extra } = fromOldEid(old);
  const after = eidBody({ appSampleCode: 'E1', values, names, extra, createdOn: '', updatedOn: '', resultVersion: '' });
  const same = ['facilityId', 'provinceId', 'labId', 'childId', 'childAge', 'childGender', 'motherTreatment', 'specimenType', 'isSampleRejected', 'result',
    'motherViralLoadText', 'appSampleCode', 'clinicianName'];
  const texts = body => same.map(key => body[key] === undefined ? undefined : String(body[key]));
  assert.deepEqual(texts(after), texts(before));
  assert.deepEqual(after.reasonForResultChanges, before.reasonForResultChanges);
  assert.equal(after.childName, 'Ana B');
  // The old app also posted the reason of a rejection that was taken back.
  assert.equal(after.sampleRejectionReason, '');
});

test('EID: the name of a specimen type becomes its id', () => {
  const sample = { appSampleCode: 'E1', values: { specimenType: 'DBS' }, names: {}, extra: {}, createdOn: '', updatedOn: '', resultVersion: '' };
  assert.equal(eidBody(sample, { eidSpecimenTypes: [{ value: '1', label: 'DBS' }] }).specimenType, '1');
  assert.equal(eidBody(sample, {}).specimenType, 'DBS');
});

test('EID: an edit of a downloaded sample sends back what the form does not show, and leaves out what InteLIS did not send', () => {
  const { values, names, extra } = eidFromServer(eidRow({ resultDispatchedOn: '2026-12-23 10:00:00' }));
  assert.equal(values.childName, 'Ana B');
  const body = eidBody({ appSampleCode: 'AEID-1', values: { ...values, childId: 'I2' }, names, extra, createdOn: '', updatedOn: '', resultVersion: '' });
  assert.deepEqual(
    [body.childId, body.mothersName, body.motherViralLoadText, body.resultDispatchedOn, body.childAgeInDays, body.childAgeInWeeks],
    ['I2', 'Not on the form', '900', '2026-12-23 10:00:00', 137, 19]
  );
  assert.ok(!('clinicianName' in body) && !('reasonForRepeatPcrOther' in body) && !('districtId' in body));
});

test('EID: samples go out, come back, and get their result', async t => {
  const db = await newTablet();
  await startSession(db, eidSession, 'one');
  let row = null;
  const calls = server(t, (path, body) => {
    if (path.includes('init')) return lists;
    if (path.includes('save')) return accept(body);
    return { data: row ? [path.includes('fetch') ? { ...row, resultVersion: 'v7' } : row] : [] };
  });
  const code = await addSample(db, { ...newSample({ labId: '10', childId: 'I1' }), test: 'eid' });
  assert.match(code, /^AEID2612-/);
  assert.equal((await sync(tabletOf(db))).sent, 1);
  assert.deepEqual([...new Set(calls.slice(1).map(call => call.path.split('/')[3]))], ['eid']);

  row = eidRow({ appSampleCode: code, uniqueId: `s-${code}`, status: 7, isSampleRejected: 'no', result: 'positive' });
  assert.equal((await sync(tabletOf(db))).results, 1);
  const sample = await readSample(db, 'eid', one, code);
  assert.deepEqual([sample.values.result, sample.resultStatus, sample.resultVersion, sample.unsent], ['positive', '7', 'v7', false]);
});

test('a user without rights on a test does not download it, but its samples still go', async t => {
  const db = await signedIn();
  const calls = server(t, (path, body) => path.includes('init') ? lists : path.includes('save') ? accept(body) : { data: [] });
  await addSample(db, { ...newSample(), test: 'eid' });
  assert.equal((await sync(tabletOf(db))).sent, 1);
  assert.deepEqual(calls.filter(call => call.path.includes('/eid/')).map(call => call.path), ['/api/v1.1/eid/save-request.php']);
});

test('a download from an older InteLIS keeps the answers that it does not give back', async t => {
  let row = requestRow('AVL-7', { sampleReordered: 'yes' });
  const { db } = await withServer(t, () => [row]);
  await prepare(tabletOf(db));
  const reordered = async () => (await readSample(db, 'vl', one, 'AVL-7')).values.sampleReordered;
  row = requestRow('AVL-7');
  await sync(tabletOf(db));
  assert.equal(await reordered(), 'yes');
  row = requestRow('AVL-7', { sampleReordered: 'no' });
  await sync(tabletOf(db));
  assert.equal(await reordered(), 'no');
});

test('a result is final when InteLIS accepted it or rejected the sample', () => {
  assert.deepEqual(['4', '7', '8', '6', ''].map(resultStatus => isFinal({ resultStatus })), [true, true, false, false, false]);
  const reads = isLabUser => ['4', '7', '8', ''].map(resultStatus => readsResultOf({ isLabUser }, { resultStatus }));
  assert.deepEqual(reads(false), [true, true, false, false]);
  assert.deepEqual(reads(true), [true, true, true, true]);
});

test('a report is for a final, sent sample and a user who may print results', () => {
  const user = { ...session, privileges: { vl: { 'vl-results': ['print-result-pdf'] }, eid: { 'eid-results': ['print-results'] } } };
  const sample = { test: 'vl', resultStatus: '7', serverId: 's1', unsent: false };
  const opens = (changes, by = user) => opensReportOf(by, { ...sample, ...changes });
  assert.deepEqual([opens({}), opens({ test: 'eid', resultStatus: '4' })], [true, true]);
  assert.deepEqual([opens({ resultStatus: '8' }), opens({ serverId: '' }), opens({ unsent: true }), opens({}, session)], [false, false, false, false]);
});

test('a report comes from InteLIS and is not stored on the tablet', async t => {
  const db = await signedIn();
  let answer = { status: 'success', data: { uniqueId: 's1', pdf: 'JVBERi0x' } };
  const calls = server(t, () => answer);
  const get = () => fetchReport(tabletOf(db), { test: 'vl', serverId: 's1' });
  assert.equal(await get(), 'JVBERi0x');
  assert.deepEqual([calls[0].path, calls[0].body], ['/api/v1.1/result-pdf.php', { testType: 'vl', uniqueId: 's1' }]);
  for (const { name } of await db.all("SELECT name FROM sqlite_master WHERE type = 'table'")) {
    assert.ok(!JSON.stringify(await db.all(`SELECT * FROM "${name}"`)).includes('JVBERi0x'), name);
  }
  answer = { status: 'failed', error: 'Sample not found' };
  await assert.rejects(get, { kind: 'refused', message: 'Sample not found' });
  answer = { httpStatus: 404, body: { error: { message: 'Not Found' } } };
  await assert.rejects(get, { message: /needs an update/ });
});

test('a report that nobody waits for any more does not arrive', async t => {
  const db = await signedIn();
  const signals = [];
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => new Promise((_done, fail) => {
    signals.push(signal);
    signal.aborted ? fail(new Error('aborted')) : signal.addEventListener('abort', () => fail(new Error('aborted')));
    setTimeout(() => page.abort(), 5);
  }));
  const page = new AbortController();
  await assert.rejects(fetchReport(tabletOf(db), { test: 'vl', serverId: 's1' }, page.signal), { kind: 'offline' });
  await assert.rejects(fetchReport(tabletOf(db), { test: 'vl', serverId: 's1' }, page.signal), { kind: 'offline' });
  assert.deepEqual(signals.map(one => one.aborted), [true, true]);
});

test('a "no" that InteLIS gave by itself is not an answer', () => {
  assert.deepEqual([rejection('no', '', ''), rejection(null, '', ''), rejection('no', '', '2026-12-22 10:00'), rejection(null, '500', ''), rejection('yes', '', '')],
    ['', '', 'no', 'no', 'yes']);
  assert.equal(eidFromServer(eidRow({ isSampleRejected: 'no' })).values.isSampleRejected, '');
});

test('an automatic sync runs for a finished sign-in only, and only when it has a reason', async t => {
  const db = await newTablet();
  let clock = DECEMBER.getTime();
  const tablet = { ...tabletOf(db), now: () => clock };
  const calls = server(t, (path, body) => path.includes('init') ? lists : path.includes('save') ? accept(body) : { data: [] });
  const outcome = async options => (await autoSync(tablet, options)).outcome;
  assert.equal(await outcome(), 'skipped');
  await startSession(db, session, 'one');
  assert.equal(await outcome(), 'skipped');
  await savePin(db, '2580');
  assert.equal(await outcome({ start: true }), 'skipped');
  assert.equal(calls.length, 0);

  assert.equal(await outcome(), 'done');
  assert.equal(await outcome(), 'skipped');
  await addSample(db, newSample({ labId: '10' }, 'u2'));
  assert.equal(await outcome(), 'skipped', 'samples of others wait for a user who agrees');
  await addSample(db, newSample());
  assert.equal(await outcome(), 'done');
  assert.deepEqual(calls.filter(call => call.path.includes('save')).map(call => call.body.data.length), [1]);
  clock += RECENT_MS;
  assert.equal(await outcome({ start: true }), 'done');
});

test('an automatic sync keeps the sign-in and the samples when it fails', async t => {
  const db = await signedIn();
  await savePin(db, '2580');
  await addSample(db, newSample());
  let answer = { httpStatus: 401, body: { error: 'Unauthorized' } };
  server(t, () => { if (!answer) throw new Error('offline'); return answer; });
  assert.equal((await autoSync(tabletOf(db))).outcome, 'expired');
  answer = null;
  assert.equal((await autoSync(tabletOf(db))).outcome, 'offline');
  assert.equal((await readSession(db)).userId, 'u1');
  assert.equal((await listSamples(db, 'vl', one))[0].unsent, true);
});

test('a refused sample alone does not start an automatic sync', async t => {
  const db = await signedIn();
  await savePin(db, '2580');
  await addSample(db, newSample());
  server(t, (path, body) => path.includes('init') ? lists : path.includes('save')
    ? { status: 'success', data: body.data.map(({ appSampleCode }) => ({ status: 'failed', appSampleCode, message: 'No' })) } : { data: [] });
  assert.deepEqual([(await autoSync(tabletOf(db))).outcome, (await autoSync(tabletOf(db))).outcome], ['done', 'skipped']);
});

test('an open form does not replace a result that the lab approved in the meantime', async t => {
  const db = await signedIn();
  const code = await addSample(db, newSample());
  const opened = await readSample(db, 'vl', one, code);
  await db.run("UPDATE samples SET unsent = 0, result_status = '7', answers = ?", [JSON.stringify({ values: { vlResult: '40' }, names: {} })]);
  await assert.rejects(updateSample(db, one, opened, { labId: '11' }, {}, '2026-12-26 11:00'), SampleClosed);
  const now = await readSample(db, 'vl', one, code);
  assert.deepEqual([now.values.vlResult, now.unsent], ['40', false]);
});

test('a wrong PIN counts, also when a sync fails at that moment', async () => {
  const db = await signedIn();
  await savePin(db, '2580');
  let fail;
  const work = inTransaction(db, () => new Promise((_done, no) => { fail = no; }));
  await new Promise(done => setTimeout(done, 5));
  const wrong = tryPin(db, '9999');
  await new Promise(done => setTimeout(done, 5));
  fail(new Error('no connection'));
  await assert.rejects(work);
  assert.equal((await wrong).triesLeft, 4);
  assert.equal((await tryPin(db, '9999')).triesLeft, 3);
});

test('a sign-out stops the results of a sync that already runs', async t => {
  const db = await signedIn();
  await addSample(db, newSample());
  let signOut;
  const calls = server(t, (path, body) => {
    if (path.includes('init')) return lists;
    if (path.includes('save')) {
      signOut = sync(tabletOf(db), { results: false });
      return accept(body);
    }
    return { data: [] };
  });
  assert.equal((await sync(tabletOf(db))).sent, 1);
  assert.equal((await signOut).sent, 1);
  assert.deepEqual(calls.filter(call => /get-request|fetch-results/.test(call.path)), []);
});

const later = days => ({ now: () => new Date(2026, 11, 26 + days, 10, 0).getTime() });
const onTablet = async db => (await listSamples(db, 'vl', one)).map(sample => sample.appSampleCode).sort();

test('sent samples leave the tablet 30 days after the decision, or 90 days after the last change', async () => {
  const db = await signedIn();
  const rows = [
    ['accepted', 0, '7'], ['rejected', 0, '4'], ['waiting', 0, '8'], ['no answer', 0, null], ['unsent', 1, null], ['unsent, accepted', 1, '7'],
  ];
  for (const [code, unsent, status] of rows) {
    // An old sample whose result came today stays for 30 days.
    await db.run(
      `INSERT INTO samples (test, app_sample_code, user_id, server_url, unsent, answers, created_on, updated_on, result_status)
       VALUES ('vl', ?, 'u1', ?, ?, '{}', '2026-12-26 09:00', ?, ?)`,
      [code, URL_A, unsent, status === '7' ? '2026-01-05 09:00' : '2026-12-26 09:00', status]
    );
  }
  const all = rows.map(([code]) => code).sort();
  const after = async days => { await deleteOldSamples(db, later(days).now()); return onTablet(db); };
  assert.deepEqual(await after(0), all);
  assert.deepEqual(await after(30), all);
  assert.deepEqual(await after(31), ['no answer', 'unsent', 'unsent, accepted', 'waiting']);
  assert.deepEqual(await after(90), ['no answer', 'unsent', 'unsent, accepted', 'waiting']);
  assert.deepEqual(await after(91), ['unsent', 'unsent, accepted']);
});

test('a clock that was wrong does not keep a sample longer, and a sample without a date gets one', async () => {
  const db = await signedIn();
  const add = (code, status) => db.run(
    `INSERT INTO samples (test, app_sample_code, user_id, server_url, unsent, answers, result_status) VALUES ('vl', ?, 'u1', ?, 0, '{}', ?)`,
    [code, URL_A, status]
  );
  await add('accepted', '7');
  await add('no date', null);
  await deleteOldSamples(db, later(3650).now());
  await deleteOldSamples(db, later(0).now());
  await deleteOldSamples(db, later(31).now());
  assert.deepEqual(await onTablet(db), ['no date']);
  await deleteOldSamples(db, later(91).now());
  assert.deepEqual(await onTablet(db), []);
});

test('a download does not bring back an old sample, and still updates one on the tablet', async t => {
  const db = await signedIn();
  const rows = [
    requestRow('OLD-FINAL', { resultStatus: '7', lastModifiedDatetime: '2026-11-20 10:00:00' }),
    requestRow('OLD-WAITING', { lastModifiedDatetime: '2026-09-01 10:00:00' }),
    requestRow('WAITING', { lastModifiedDatetime: '2026-11-20 10:00:00' }),
  ];
  server(t, (path, body) => path.includes('init') ? lists : path.includes('get-request') ? { status: 1, data: rows }
    : path.includes('fetch') ? { data: [] } : accept(body));
  await db.run(
    `INSERT INTO samples (test, app_sample_code, user_id, server_url, unsent, answers, updated_on, result_status, decided_on)
     VALUES ('vl', 'HERE', 'u1', ?, 0, '{}', '2026-11-20 10:00', '7', '2026-12-20')`,
    [URL_A]
  );
  rows.push(requestRow('HERE', { resultStatus: '7', lastModifiedDatetime: '2026-11-20 10:00:00', patientArtNo: 'NEW' }));
  await sync(tabletOf(db));
  assert.deepEqual(await onTablet(db), ['HERE', 'WAITING']);
  assert.equal((await readSample(db, 'vl', one, 'HERE')).values.patientArtNo, 'NEW');
});

const addSent = (db, code, more) => {
  const row = { test: 'vl', app_sample_code: code, user_id: 'u1', server_url: URL_A, unsent: 0, answers: '{"values":{}}', server_unique_id: `s-${code}`, ...more };
  return db.run(`INSERT INTO samples (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`, Object.values(row));
};

test('a sample stays while its form is open or has answers that are not saved', async () => {
  const db = await signedIn();
  await addSent(db, 'OLD', { updated_on: '2026-01-05 09:00' });
  await saveDraft(db, draftName('vl', 'OLD'), { values: {}, names: {} });
  await deleteOldSamples(db, later(0).now());
  assert.deepEqual(await onTablet(db), ['OLD']);
  await saveDraft(db, draftName('vl', 'OLD'), null);
  openForms.add(draftName('vl', 'OLD'));
  await deleteOldSamples(db, later(0).now());
  assert.deepEqual(await onTablet(db), ['OLD']);
  openForms.clear();
  await deleteOldSamples(db, later(0).now());
  assert.deepEqual(await onTablet(db), []);
});

test('a late result still reaches an old sample, and then stays for its 30 days', async t => {
  const db = await signedIn();
  await savePin(db, '2580');
  await addSent(db, 'OLD', { updated_on: '2026-01-05 09:00' });
  server(t, (path, body) => path.includes('init') ? lists : path.includes('get-request') ? { data: [] }
    : { data: body.uniqueId.map(id => ({ ...labRow(id.slice(2)), resultStatus: 7 })) });
  assert.deepEqual(await autoSync(tabletOf(db)), { outcome: 'done', results: 1 });
  assert.deepEqual(await onTablet(db), ['OLD']);
});

test('a new decision after an old rejection starts its own 30 days', async t => {
  for (const way of ['get-request', 'fetch']) {
    const db = await signedIn();
    await addSent(db, 'AGAIN', { updated_on: '2026-12-26 09:00', result_status: '4', decided_on: '2026-11-01', unsent: 1 });
    const row = requestRow('AGAIN', { resultStatus: 7, result: '500', lastModifiedDatetime: '2026-12-26 09:30:00' });
    server(t, (path, body) => path.includes('init') ? lists : path.includes('save') ? accept(body)
      : { data: path.includes(way) ? [row] : [] });
    await sync(tabletOf(db));
    assert.deepEqual(await onTablet(db), ['AGAIN'], way);
    t.mock.restoreAll();
  }
});

test('a status that changes on the server starts its own 30 days', async t => {
  const db = await signedIn();
  await addSent(db, 'CHANGED', { updated_on: '2026-11-01 09:00', result_status: '4', decided_on: '2026-11-01' });
  const row = requestRow('CHANGED', { resultStatus: 7, result: '500', lastModifiedDatetime: '2026-12-26 09:30:00' });
  server(t, path => path.includes('init') ? lists : { data: path.includes('get-request') ? [row] : [] });
  await sync(tabletOf(db));
  assert.deepEqual(await onTablet(db), ['CHANGED']);
});

test('EID: without a date of change, a new result of an old request still comes to the tablet', async t => {
  const db = await newTablet();
  await startSession(db, eidSession, 'one');
  const row = (code, more) => eidRow({ appSampleCode: code, uniqueId: `s-${code}`, status: 7, result: 'negative', lastModifiedDatetime: undefined,
    requestCreatedDatetime: '2026-10-01 09:00:00', sampleReceivedDate: '2026-10-05 09:00:00', ...more });
  const rows = [row('NEW-RESULT', { approvedOn: '2026-12-25 09:00:00' }), row('OLD-RESULT', { approvedOn: '2026-10-09 09:00:00' })];
  server(t, path => path.includes('init') ? lists : { data: path.includes('get-request') ? rows : [] });
  await sync(tabletOf(db));
  const found = await listSamples(db, 'eid', one);
  assert.deepEqual(found.map(sample => [sample.appSampleCode, sample.updatedOn]), [['NEW-RESULT', '2026-12-25 09:00']]);
});

test('a sample without a date of change goes by its first date', async t => {
  const db = await signedIn();
  const noDates = { lastModifiedDatetime: null, sampleReceivedDate: null, approvedOn: null };
  const rows = [
    requestRow('OLD', { ...noDates, requestCreatedDatetime: '2026-01-05 09:00:00' }),
    requestRow('NONE', { ...noDates, requestCreatedDatetime: null }),
  ];
  server(t, path => path.includes('init') ? lists : { data: path.includes('get-request') ? rows : [] });
  await sync(tabletOf(db));
  assert.deepEqual(await onTablet(db), ['NONE']);
  await sync({ ...tabletOf(db), ...later(60) });
  assert.equal((await readSample(db, 'vl', one, 'NONE')).updatedOn, '2026-12-26');
});

test('old samples leave the tablet without a connection', async t => {
  const db = await signedIn();
  await savePin(db, '2580');
  await db.run(
    `INSERT INTO samples (test, app_sample_code, user_id, server_url, unsent, answers, updated_on) VALUES ('vl', 'OLD', 'u1', ?, 0, '{}', '2026-01-05 09:00')`,
    [URL_A]
  );
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Network request failed'); });
  assert.equal((await autoSync(tabletOf(db))).outcome, 'offline');
  assert.deepEqual(await onTablet(db), []);
});

/** A server that blocked the tablet. It still takes samples, unless `save` says otherwise. */
const blocking = (t, { save = accept, answer = { status: 1, data: [], deviceBlocked: true } } = {}) => (
  server(t, (path, body) => path.includes('save') ? save(body) : answer)
);
const blockedTablet = async () => {
  const db = await signedIn();
  await savePin(db, '2580');
  await addSample(db, newSample());
  await addSample(db, newSample({ labId: '10' }, 'colleague'));
  await addSent(db, 'SENT', { updated_on: '2026-12-26 09:00' });
  return db;
};
const left = async db => (await db.all('SELECT user_id, unsent FROM samples ORDER BY user_id')).map(row => `${row.user_id} ${row.unsent}`);

test('a blocked tablet sends every sample, then keeps no patient and no session', async t => {
  for (const answer of [undefined, { httpStatus: 403, body: { status: 'failed', deviceBlocked: true } }]) {
    const db = await blockedTablet();
    const calls = blocking(t, { answer });
    let told = 0;
    const stop = onBlocked(() => { told++; });
    await assert.rejects(sync(tabletOf(db)), TabletBlocked);
    stop();
    const sent = calls.filter(call => call.path.includes('save')).flatMap(call => call.body.data.map(sample => sample.createdBy));
    assert.deepEqual([sent.sort(), await left(db), await readSession(db), told], [['colleague', 'u1'], [], null, 2]);
    t.mock.restoreAll();
  }
});

test('a tablet learns of the block with fresh lists too, and in the background', async t => {
  const db = await blockedTablet();
  let isBlocked = false;
  server(t, (path, body) => path.includes('init') ? lists : path.includes('save') ? { ...accept(body), deviceBlocked: isBlocked } : { data: [], deviceBlocked: isBlocked });
  await updateLists(tabletOf(db));
  isBlocked = true;
  assert.equal((await autoSync(tabletOf(db))).outcome, 'failed');
  assert.deepEqual([await left(db), await readSession(db)], [[], null]);
  assert.equal((await autoSync(tabletOf(db))).outcome, 'skipped');
});

test('samples that a blocked tablet cannot send stay, and the patients that InteLIS has go', async t => {
  const refuse = body => ({ data: body.data.map(one => ({ status: 'failed', appSampleCode: one.appSampleCode, message: 'No' })) });
  for (const save of [refuse, () => { throw new TypeError('Network request failed'); }, () => ({ httpStatus: 401, body: {} })]) {
    const db = await blockedTablet();
    blocking(t, { save });
    await assert.rejects(sync(tabletOf(db)), TabletBlocked);
    assert.deepEqual([await left(db), await readSession(db)], [['colleague 1', 'u1 1'], null]);
    t.mock.restoreAll();
  }
});

test('only a clear answer blocks a tablet', async t => {
  for (const deviceBlocked of [false, null, 'false', undefined]) {
    const db = await blockedTablet();
    server(t, (path, body) => ({ ...(path.includes('init') ? lists : path.includes('save') ? accept(body) : { data: [] }), deviceBlocked }));
    await sync(tabletOf(db));
    assert.notEqual(await readSession(db), null);
    t.mock.restoreAll();
  }
});

test('the patients and the PIN are gone before a blocked tablet starts to send', async t => {
  const db = await blockedTablet();
  let during = null;
  server(t, async (path, body) => {
    if (!path.includes('save')) {
      return { data: [], deviceBlocked: true, token: 'token-2' };
    }
    during ??= [await left(db), await readSession(db), await hasPin(db)];
    return { ...accept(body), deviceBlocked: true };
  });
  await assert.rejects(sync(tabletOf(db)), TabletBlocked);
  assert.deepEqual(during, [['colleague 1', 'u1 1'], null, false]);
  assert.deepEqual(await left(db), []);
});

test('a block in the answer to a save counts too, also in a refusal', async t => {
  for (const httpStatus of [200, 401, 403]) {
    const db = await blockedTablet();
    let isBlocked = false;
    server(t, (path, body) => {
      if (path.includes('init')) return lists;
      if (!path.includes('save')) return { data: [] };
      return isBlocked ? { httpStatus, body: { ...accept(body), deviceBlocked: true } } : accept(body);
    });
    await updateLists(tabletOf(db));
    isBlocked = true;
    await assert.rejects(sync(tabletOf(db)), TabletBlocked);
    assert.deepEqual([await left(db), await readSession(db)], [httpStatus === 200 ? [] : ['colleague 1', 'u1 1'], null]);
    t.mock.restoreAll();
  }
});

test('an error for some samples does not keep the others on a blocked tablet', async t => {
  const db = await blockedTablet();
  for (let i = 0; i < 5; i++) {
    await addSample(db, newSample());
  }
  let posts = 0;
  blocking(t, { save: body => posts++ === 0 ? { httpStatus: 500, body: {} } : accept(body) });
  await assert.rejects(sync(tabletOf(db)), TabletBlocked);
  assert.deepEqual([posts, (await left(db)).length], [2, 5]);
});

test('a draft that is late for the sign-out does not come back', async () => {
  const db = await signedIn();
  await saveDraft(db, draftName('eid'), { values: { childName: 'Secret' }, names: {} });
  await Promise.all([endSession(db), saveDraft(db, draftName('eid'), { values: { childName: 'Secret' }, names: {} })]);
  assert.deepEqual(await db.all("SELECT * FROM settings WHERE name = 'draft'"), []);
});

test('a sync counts as work until it ends, also when it fails', async () => {
  let end;
  const first = working(() => new Promise(done => { end = done; }));
  const second = working(async () => { throw new Error('offline'); });
  await assert.rejects(second);
  assert.equal(isWorking(), true);
  end();
  await first;
  assert.equal(isWorking(), false);
});

test('a dispatch date counts only when there is a result to dispatch', () => {
  const dispatched = row => vlFromServer({ resultDispatchedOn: '2026-12-23 10:00:00', ...row }).values.resultDispatchedOn;
  assert.equal(dispatched({ result: '500' }), '2026-12-23 10:00');
  assert.equal(dispatched({ isSampleRejected: 'yes' }), '2026-12-23 10:00');
  assert.equal(dispatched({ result: null, isSampleRejected: null }), '');
});

test('an opened app and Sync Now get new lists, after the samples and the results', async t => {
  const db = await signedIn();
  await savePin(db, '2580');
  let clock = DECEMBER.getTime();
  const tablet = { ...tabletOf(db), now: () => clock };
  let ownLabId;
  const calls = server(t, (path, body) => path.includes('init') ? { ...lists, data: { ...lists.data, ownLabId } } : path.includes('save') ? accept(body) : { data: [] });
  const paths = async work => { calls.length = 0; await work(); return calls.map(call => call.path.split('/').at(-1)); };
  const all = ['get-request.php', 'fetch-results.php', 'init.php'];
  await sync(tablet);

  clock += RECENT_MS;
  assert.equal((await paths(() => autoSync(tablet))).includes('init.php'), false, 'the timer does not need them');
  ownLabId = 10;
  assert.deepEqual((await paths(() => autoSync(tablet, { opened: true }))).filter(path => path !== 'fetch-results.php'), ['get-request.php', 'init.php']);
  assert.equal((await readReference(db, URL_A)).ownLabId, '10');
  assert.deepEqual(await paths(() => autoSync(tablet, { opened: true })), [], 'opened again at once');

  clock += 60_000;
  await addSample(db, newSample());
  assert.deepEqual(await paths(() => sync(tablet)), ['save-request.php', ...all]);
  clock += 60_000;
  await addSample(db, newSample());
  assert.equal((await paths(() => sync(tablet, { results: false }))).includes('init.php'), false, 'a sign-out');
});

test('Sync Now gets new lists also when it joins an automatic sync', async t => {
  const db = await signedIn();
  await savePin(db, '2580');
  let clock = DECEMBER.getTime();
  const tablet = { ...tabletOf(db), now: () => clock };
  let user = null;
  const calls = server(t, path => {
    if (path.includes('get-request') && clock > DECEMBER.getTime()) user ??= sync(tablet);
    return path.includes('init') ? lists : { data: [] };
  });
  await sync(tablet);
  clock += RECENT_MS;
  calls.length = 0;
  await autoSync(tablet);
  await user;
  assert.equal(calls.filter(call => call.path.includes('init')).length, 1);
});

test('InteLIS sends the lists again only when they changed, or for another version of the app', async t => {
  const db = await signedIn();
  let clock = DECEMBER.getTime();
  let appVersion = '3.0.0';
  let version = 'a';
  const lab = () => ({ value: 10, show: `Lab ${version}`, test_type: 'vl' });
  const calls = server(t, (_path, body) => ({ status: 1, data: body.listsVersion === version
    ? { phoneId: 23, listsUnchanged: true, listsVersion: version }
    : { ...lists.data, testingLabsList: [lab()], ownLabId: 10, listsVersion: version } }));
  const update = async () => {
    clock += 60_000;
    await updateLists({ ...tabletOf(db), device: { ...tabletOf(db).device, appVersion }, now: () => clock }, undefined, 1);
    const { lists: { vlLabs }, fetchedAt, ownLabId } = await readReference(db, URL_A);
    assert.deepEqual([fetchedAt, ownLabId], [clock, '10']);
    return [calls.at(-1).body.listsVersion, vlLabs[0].label];
  };
  assert.deepEqual(await update(), [undefined, 'Lab a']);
  assert.ok(calls[0].body.lists.includes('facilitiesList') && !calls[0].body.lists.includes('districtList'));
  assert.deepEqual(await update(), ['a', 'Lab a']);
  version = 'b';
  assert.deepEqual(await update(), ['a', 'Lab b']);
  appVersion = '3.0.1';
  assert.deepEqual(await update(), [undefined, 'Lab b']);
});
