import { readSetting, saveSetting } from '../db/settings.ts';
import { inTransaction, type Db } from '../db/types.ts';
import { pagesOf } from '../forms/index.ts';
import { fromOldDate } from '../forms/shared/dates.ts';
import type { Choice } from '../forms/shared/types.ts';
import { callServer, ServerError, type Answer, type Device } from '../server/client.ts';
import { keepReference, LISTS_USED, readReference, saveReference, type Reference } from '../server/reference.ts';
import { TabletBlocked, saysBlocked, tellBlocked } from '../session/blocked.ts';
import { uses } from '../session/may.ts';
import { clearTablet, readSession } from '../session/session.ts';
import type { Session } from '../session/sign-in.ts';
import { deleteOldSamples, isTooOld } from './old-samples.ts';
import { installationId, saveTabletId, type RandomBytes } from './sample-code.ts';
import { working } from './working.ts';
import { awaitingLab, claimOldSamples, listSamples, readSample, unsentOfOthers, unsentSamples, type Sample } from './samples.ts';
import type { TellStep } from './setup.ts';
import { samplesOf, TESTS, type Test } from './tests.ts';

const BATCH = 5;
/** InteLIS gives this many samples in one answer, unless asked for more. */
const PAGE = 100;
/** Without a user who opens the app, lists that are a day old are new enough. */
export const LISTS_FRESH_MS = 24 * 60 * 60_000;
/** For a user who asks for a sync. The lists that the same sync got a moment ago are new enough. */
const JUST_NOW_MS = 60_000;

// result-version: InteLIS keeps a newer result of the lab when this tablet has an older one.
// request-form-fields: InteLIS stores the fields that its older versions did not take from the app.
const capabilities = { supports: ['result-version', 'request-form-fields'] };

export interface Tablet { db: Db; device: Device; random: RandomBytes; now: () => number }

export interface Sent { sent: number; refused: { appSampleCode: string; reason: string }[] }
export interface Synced extends Sent { results: number }

export async function signedIn(db: Db): Promise<Session> {
  const session = await readSession(db);
  if (session === null) {
    throw new Error('Nobody is signed in.');
  }
  return session;
}

const isSame = (a: Session | null, b: Session) => a !== null && a.url === b.url && a.userId === b.userId;

/** Saves something for this user. Does nothing when another user, or nobody, is signed in by now. */
const saveFor = (db: Db, session: Session, work: (current: Session) => Promise<void>) => inTransaction(db, async () => {
  const current = await readSession(db);
  if (current && isSame(current, session)) {
    await work(current);
  }
});

const newToken = ({ token }: Answer): string | null => typeof token === 'string' && token !== '' ? token : null;

/** InteLIS can give a new token in any answer. The old one stops working after a while. */
export async function call(tablet: Tablet, session: Session, path: string, body: unknown, signal?: AbortSignal): Promise<Answer> {
  const current = await readSession(tablet.db);
  if (!current || !isSame(current, session)) {
    throw new Error('The user signed out.');
  }
  let failure: unknown = null;
  const answer = await callServer(session.url, path, tablet.device, { token: current.token, body, signal }).catch((error): Answer => {
    failure = error;
    return error instanceof ServerError ? error.answer : {};
  });
  const token = newToken(answer);
  if (saysBlocked(answer)) {
    await obeyBlock(tablet, { ...current, token: token ?? current.token });
    throw new TabletBlocked();
  }
  if (failure !== null) {
    throw failure;
  }
  if (token !== null && token !== current.token) {
    await saveFor(tablet.db, session, async saved => {
      if (saved.token === current.token) {
        await saveSetting(tablet.db, 'session', { ...saved, token });
      }
    });
  }
  return answer;
}

/**
 * Signs out first, which removes the patients, so closing the app does not stop that. Then it sends every
 * unsent sample for this server, whoever entered it, with the token from memory. A sample that InteLIS does not
 * take stays in the encrypted database, where nobody can open it. It can go after an unblock.
 */
async function obeyBlock(tablet: Tablet, session: Session): Promise<void> {
  const { db } = tablet;
  const lists = (await readReference(db, session.url))?.lists;
  let isOver = false;
  await saveFor(db, session, async () => {
    await clearTablet(db);
    isOver = true;
  });
  if (!isOver) {
    return;
  }
  tellBlocked();
  const userIds = [session.userId, ...(await unsentOfOthers(db, session)).map(one => one.userId)];
  let { token } = session;
  await send(tablet, session.url, lists, userIds, async (path, body) => {
    // An error for these samples must not keep the next ones on the tablet.
    const answer = await callServer(session.url, path, tablet.device, { token, body }).catch((error): Answer => {
      if (error instanceof ServerError && error.kind === 'refused') {
        return {};
      }
      throw error;
    });
    token = newToken(answer) ?? token;
    return answer;
  }).catch(() => undefined);
  // The sign-in page counts the samples that are left.
  tellBlocked();
}

/**
 * Downloads the lists for the forms, and the number of this tablet, unless the saved ones are newer than `freshMs`.
 * InteLIS sends the lists only when they changed.
 */
export async function updateLists(tablet: Tablet, forSession?: Session, freshMs = LISTS_FRESH_MS): Promise<void> {
  const { db } = tablet;
  const session = forSession ?? await signedIn(db);
  const saved = await readReference(db, session.url);
  if (saved && Math.abs(tablet.now() - saved.fetchedAt) < freshMs) {
    return;
  }
  const answer = await call(tablet, session, '/api/v1.1/init.php', {
    installationId: await installationId(db, tablet.device.deviceId, tablet.random),
    lists: LISTS_USED,
    ...(saved?.version && saved.appVersion === tablet.device.appVersion ? { listsVersion: saved.version } : {}),
  });
  if (String(answer.status) !== '1' || !answer.data) {
    throw new Error('InteLIS did not send its lists.');
  }
  await saveFor(db, session, async () => {
    await saveTabletId(db, answer.data.phoneId, session.url);
    if (saved && answer.data.listsUnchanged === true) {
      return keepReference(db, saved, tablet.now());
    }
    const { lists, userNames } = await saveReference(db, session.url, answer.data, tablet.now(), tablet.device.appVersion);
    const has = (list: Choice[]) => (id: string, name: string) => name !== '' && list.some(one => one.value === id && one.label === name.trim());
    await claimOldSamples(db, session.url, {
      user: id => id === session.userId || id in userNames, clinic: has(lists.facilities), lab: has([...lists.vlLabs, ...lists.eidLabs]),
    });
  });
}

/** Sends the unsent samples of these users, whatever the test. A sample that InteLIS refuses stays unsent, with the reason. */
export async function sendSamples(tablet: Tablet, userIds: string[], forSession?: Session): Promise<Sent> {
  const session = forSession ?? await signedIn(tablet.db);
  const lists = (await readReference(tablet.db, session.url))?.lists;
  return working(() => send(tablet, session.url, lists, userIds, (path, body) => call(tablet, session, path, body)));
}

async function send(
  tablet: Tablet, url: string, lists: Reference['lists'] | undefined, userIds: string[],
  post: (path: string, body: unknown) => Promise<Answer>
): Promise<Sent> {
  const result: Sent = { sent: 0, refused: [] };
  for (const test of TESTS) {
    const waiting = await unsentSamples(tablet.db, test, url, userIds);
    for (let i = 0; i < waiting.length; i += BATCH) {
      const batch = waiting.slice(i, i + BATCH);
      const answer = await post(`/api/v1.1/${test}/save-request.php`, {
        appVersion: tablet.device.appVersion, capabilities, data: batch.map(sample => ({
          ...samplesOf[test].body(sample, lists),
          // A colleague can send it. InteLIS then still knows who entered it, and takes no approval from the sender.
          createdBy: sample.userId,
        })),
      });
      const answers: Answer[] = Array.isArray(answer.data) ? answer.data : [];
      for (const sample of batch) {
        const mine = answers.find(one => one?.appSampleCode === sample.appSampleCode);
        if (mine?.status === 'success') {
          await saveSent(tablet.db, url, sample, mine);
          result.sent++;
        } else {
          const reason = String(mine?.message ?? mine?.error ?? 'InteLIS gave no answer for this sample.');
          await saveRefusal(tablet.db, sample, reason);
          result.refused.push({ appSampleCode: sample.appSampleCode, reason });
        }
      }
    }
  }
  return result;
}

async function saveSent(db: Db, url: string, sample: Sample, answer: Answer): Promise<void> {
  const key = [sample.test, sample.appSampleCode];
  await inTransaction(db, async () => {
    await db.run(
      `UPDATE samples SET server_unique_id = COALESCE(?, server_unique_id), sample_code = COALESCE(?, sample_code),
       result_status = NULL, decided_on = NULL
       WHERE test = ? AND app_sample_code = ?`,
      [answer.uniqueId ?? null, answer.sampleCode || null, ...key]
    );
    if (answer.resultVersion !== undefined) {
      // InteLIS kept the result of the lab. Without a version, the next post cannot overwrite it.
      await db.run('UPDATE samples SET result_version = ? WHERE test = ? AND app_sample_code = ?',
        [answer.resultKept || answer.resultVersion === null ? null : String(answer.resultVersion), ...key]);
    }
    // An edit during the upload has a higher number. It stays unsent.
    await db.run(
      'UPDATE samples SET unsent = 0, refused_reason = NULL WHERE test = ? AND app_sample_code = ? AND edit_number = ?',
      [...key, sample.editNumber]
    );
    // Once InteLIS has it, a sample stays on the tablet only for its own user.
    const session = await readSession(db);
    if (session?.url !== url || session.userId !== sample.userId) {
      await db.run('DELETE FROM samples WHERE test = ? AND app_sample_code = ? AND unsent = 0', key);
    }
  });
}

async function saveRefusal(db: Db, sample: Sample, reason: string): Promise<void> {
  await inTransaction(db, () => db.run(
    'UPDATE samples SET refused_reason = ? WHERE test = ? AND app_sample_code = ? AND edit_number = ?',
    [reason, sample.test, sample.appSampleCode, sample.editNumber]
  ));
}

/** Saves a sample as InteLIS has it. `replace` also replaces an edit that did not reach InteLIS. */
async function saveFromServer(db: Db, session: Session, test: Test, row: Answer, replace?: Sample): Promise<void> {
  const { fromServer, statusOf, notReturned } = samplesOf[test];
  const answers = fromServer(row);
  const mine = replace ? null : await readSample(db, test, session, String(row.appSampleCode));
  for (const key of notReturned.filter(one => !(one in row) && mine?.values[one])) {
    answers.values[key] = mine!.values[key];
  }
  // A new status means a new version of the result. The next call for results gets it.
  await db.run(
    `INSERT INTO samples (test, app_sample_code, user_id, server_url, unsent, answers, created_on, updated_on, sample_code,
       server_unique_id, result_status)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (test, app_sample_code) DO UPDATE SET
       answers = excluded.answers, updated_on = COALESCE(?, updated_on), sample_code = excluded.sample_code, unsent = 0,
       server_unique_id = excluded.server_unique_id, refused_reason = NULL, result_status = excluded.result_status,
       decided_on = CASE WHEN result_status IS excluded.result_status THEN decided_on END,
       result_version = CASE WHEN result_status IS excluded.result_status AND unsent = 0 THEN result_version END
     WHERE user_id = excluded.user_id AND server_url = excluded.server_url AND (unsent = 0 OR edit_number = ?)`,
    [
      test, row.appSampleCode, session.userId, session.url, JSON.stringify(answers), minute(row.requestCreatedDatetime),
      changedOn(row), row.remoteSampleCode || row.sampleCode || null, row.uniqueId,
      statusOf(row) || null, minute(row.lastModifiedDatetime), replace?.editNumber ?? -1,
    ]
  );
}

const minute = (value: unknown) => value ? fromOldDate(String(value)) : null;

/** An older InteLIS does not say when an EID sample changed. Then the latest date on the sample counts. */
const changedOn = (row: Answer): string | null => minute(row.lastModifiedDatetime) ?? [
  row.requestCreatedDatetime, row.sampleReceivedDate, row.sampleTestedDateTime, row.rejectionDate, row.reviewedOn, row.approvedOn,
].map(minute).filter(date => date !== null).sort().at(-1) ?? null;

const testsOf = (session: Session) => TESTS.filter(test => uses(session, test));

/** Gets the newest requests that this user may see: after a sign-in the tablet has none. */
export async function fetchRequests(tablet: Tablet, session: Session, tell: TellStep = () => {}): Promise<void> {
  for (const test of testsOf(session)) {
    tell(test);
    const answer = await call(tablet, session, `/api/v1.1/${test}/get-request.php`, { limit: PAGE });
    const rows: Answer[] = Array.isArray(answer.data) ? answer.data : [];
    await saveFor(tablet.db, session, async () => {
      for (const row of rows.filter(one => one.appSampleCode && one.uniqueId)) {
        if (isTooOld(samplesOf[test].statusOf(row), changedOn(row), tablet.now())
          && await readSample(tablet.db, test, session, String(row.appSampleCode)) === null) {
          continue;
        }
        await saveFromServer(tablet.db, session, test, row);
      }
    });
    tell(test, (await listSamples(tablet.db, test, session)).length);
  }
  await saveFor(tablet.db, session, () => saveSetting(tablet.db, 'requests_at', tablet.now()));
}

/** Drops an edit that InteLIS refuses, and takes the sample as InteLIS has it. Needs a connection. */
export async function discardEdit(tablet: Tablet, sample: Sample): Promise<void> {
  const session = await signedIn(tablet.db);
  const answer = await call(tablet, session, `/api/v1.1/${sample.test}/get-request.php`, { uniqueId: [sample.serverId] });
  const row = (Array.isArray(answer.data) ? answer.data as Answer[] : []).find(one => one.appSampleCode === sample.appSampleCode);
  if (!row) {
    throw new Error('InteLIS did not send this sample.');
  }
  await saveFor(tablet.db, session, () => saveFromServer(tablet.db, session, sample.test, row, sample));
}

/** Everything a tablet needs after a sign-in. Does nothing when it is there. */
export const prepare = (tablet: Tablet, tell: TellStep = () => {}): Promise<void> => working(async () => {
  const session = await signedIn(tablet.db);
  tell('lists');
  await updateLists(tablet, session);
  tell('lists', (await readReference(tablet.db, session.url))?.lists.facilities.length ?? 0);
  if (await readSetting(tablet.db, 'requests_at') === null) {
    await fetchRequests(tablet, session, tell);
    tell('results');
    await fetchResults(tablet, session);
    tell('results', (await codesOf(tablet.db, session, (_sample, decided) => decided)).length);
  }
});

/** Gets what the lab decided on the sent samples. */
export async function fetchResults(tablet: Tablet, session: Session, goesOn = () => true): Promise<void> {
  for (const test of testsOf(session)) {
    await fetchResultsOf(tablet, session, test, goesOn);
  }
}

async function fetchResultsOf(tablet: Tablet, session: Session, test: Test, goesOn: () => boolean): Promise<void> {
  const { withResult, statusOf } = samplesOf[test];
  const waiting = await awaitingLab(tablet.db, test, session);
  const ids = [...waiting.keys()];
  for (let i = 0; i < ids.length && goesOn(); i += PAGE) {
    const answer = await call(tablet, session, `/api/v1.1/${test}/fetch-results.php`, {
      uniqueId: ids.slice(i, i + PAGE), limit: PAGE,
    });
    for (const row of Array.isArray(answer.data) ? answer.data as Answer[] : []) {
      const sample = waiting.get(String(row.uniqueId));
      if (!sample) {
        continue;
      }
      const next = withResult(sample, row);
      await saveFor(tablet.db, session, async () => {
        // An edit in the meantime has a higher number. It goes to InteLIS first.
        await tablet.db.run(
          `UPDATE samples SET answers = ?, result_version = ?, decided_on = CASE WHEN result_status IS ? THEN decided_on END, result_status = ?
           WHERE test = ? AND app_sample_code = ? AND unsent = 0 AND edit_number = ?`,
          [
            JSON.stringify(next), row.resultVersion ?? null, statusOf(row) || null, statusOf(row) || null,
            sample.test, sample.appSampleCode, sample.editNumber,
          ]
        );
      });
    }
  }
}

/** The codes of the samples of this user, of every test, that `keep` takes. */
async function codesOf(db: Db, session: Session, keep: (sample: Sample, decided: boolean) => boolean): Promise<string[]> {
  const samples = (await Promise.all(TESTS.map(test => listSamples(db, test, session)))).flat();
  return samples.filter(one => keep(one, pagesOf[one.test].isDecided(one.values))).map(one => one.appSampleCode);
}

interface Running { session: Session; results: boolean; listsFreshMs: number; work: Promise<Synced> }
const running = new WeakMap<Db, Running>();

/**
 * Updates the lists, sends the samples of the signed-in user, then gets requests and results. A second call of this user joins the first.
 * Lists older than a day come first. Newer ones wait until the samples and the results are through: they are big.
 * Reading a result tells InteLIS that the clinic has it, so a sign-out, which clears the tablet, sends only.
 */
export async function sync(tablet: Tablet, { results: withResults = true, listsFreshMs = JUST_NOW_MS } = {}): Promise<Synced> {
  const session = await signedIn(tablet.db);
  const now = running.get(tablet.db);
  if (now && isSame(now.session, session)) {
    // It goes on for the sign-out, so it must not read results any more.
    now.results &&= withResults;
    now.listsFreshMs = Math.min(now.listsFreshMs, listsFreshMs);
    return now.work;
  }
  const mine: Running = { session, results: withResults, listsFreshMs, work: Promise.resolve({ sent: 0, refused: [], results: 0 }) };
  mine.work = working(async () => {
    // A sync of the user before stops at its next call.
    await now?.work.catch(() => undefined);
    // The first lists after an update also show which samples of the old app belong here.
    // Without the lists, the samples still go.
    const listProblem = await updateLists(tablet, session).then(() => null, error => error);
    if (listProblem instanceof TabletBlocked) {
      throw listProblem;
    }
    const sent = await sendSamples(tablet, [session.userId], session);
    let results = 0;
    let resultProblem: unknown = null;
    if (mine.results) {
      const waiting = await codesOf(tablet.db, session, (_sample, decided) => !decided);
      resultProblem = await fetchRequests(tablet, session)
        .then(() => fetchResults(tablet, session, () => mine.results))
        .then(() => mine.results && listProblem === null ? updateLists(tablet, session, mine.listsFreshMs) : undefined)
        .then(() => null, error => error);
      results = (await codesOf(tablet.db, session, (sample, decided) => decided && !sample.unsent)).filter(code => waiting.includes(code)).length;
    }
    const problem = listProblem ?? resultProblem;
    if (resultProblem instanceof TabletBlocked) {
      throw resultProblem;
    }
    if (problem !== null && sent.sent + sent.refused.length === 0) {
      throw problem;
    }
    return { ...sent, results };
  });
  // Last, and also without a connection. A result that is on its way still finds its sample.
  mine.work = mine.work.finally(() => deleteOldSamples(tablet.db, tablet.now()));
  running.set(tablet.db, mine);
  try {
    return await mine.work;
  } finally {
    if (running.get(tablet.db) === mine) {
      running.delete(tablet.db);
    }
  }
}
