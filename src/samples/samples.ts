import { inTransaction, type Db, type Row } from '../db/types.ts';
import type { Names, Values } from '../forms/shared/types.ts';
import { newSampleCode, type RandomBytes } from './sample-code.ts';
import { samplesOf, TESTS, type Test } from './tests.ts';

/** COVID-19 samples of the old app also sit in the table. They have no form here. */
export type { Test };

/** Two of the statuses in InteLIS. After ACCEPTED, InteLIS takes no more changes from the app. */
export const REJECTED = '4';
export const ACCEPTED = '7';

/** Whether the lab is done with the sample. A result that waits for approval can still change. */
export const isFinal = (sample: Pick<Sample, 'resultStatus'>): boolean => [ACCEPTED, REJECTED].includes(sample.resultStatus);

export interface Sample {
  test: Test;
  appSampleCode: string;
  userId: string;
  unsent: boolean;
  /** Goes up with each save, so that a sync knows whether the user changed the sample in the meantime. */
  editNumber: number;
  values: Values;
  names: Names;
  /** What the old app stored and the form has no field for. */
  extra: Record<string, unknown>;
  createdOn: string;
  updatedOn: string;
  /** The code that InteLIS gave the sample. */
  sampleCode: string;
  /** Its id in InteLIS. Empty until InteLIS has the sample. */
  serverId: string;
  resultVersion: string;
  /** The status in InteLIS, such as 7 for accepted. Empty until the first answer of the lab. */
  resultStatus: string;
  refusedReason: string;
}

function toSample(row: Row): Sample {
  const answers = JSON.parse(String(row.answers));
  const { values, names, extra } = answers.oldApp ? samplesOf[row.test as Test].fromOldApp(answers.oldApp) : answers;
  return {
    test: row.test as Test,
    appSampleCode: String(row.app_sample_code),
    userId: String(row.user_id),
    unsent: Number(row.unsent) === 1,
    editNumber: Number(row.edit_number),
    values: values ?? {},
    names: names ?? {},
    extra: extra ?? {},
    createdOn: String(row.created_on ?? ''),
    updatedOn: String(row.updated_on ?? ''),
    sampleCode: String(row.sample_code ?? ''),
    serverId: String(row.server_unique_id ?? ''),
    resultVersion: String(row.result_version ?? ''),
    resultStatus: String(row.result_status ?? ''),
    refusedReason: String(row.refused_reason ?? ''),
  };
}

/** Ids of clinics and users mean something on their own server only, so each sample stays with its server. */
export interface Account { url: string; userId: string }

export async function readSample(
  db: Db, test: Test, { url, userId }: Account, appSampleCode: string
): Promise<Sample | null> {
  const [row] = await db.all(
    'SELECT * FROM samples WHERE test = ? AND app_sample_code = ? AND server_url = ? AND user_id = ?',
    [test, appSampleCode, url, userId]
  );
  return row ? toSample(row) : null;
}

/** The sent samples to ask InteLIS about, by their id there: the lab can still decide, or the version of the result is not known. */
export async function awaitingLab(db: Db, test: Test, { url, userId }: Account): Promise<Map<string, Sample>> {
  const rows = await db.all(
    `SELECT * FROM samples WHERE test = ? AND server_url = ? AND user_id = ? AND unsent = 0
     AND server_unique_id IS NOT NULL
     AND (result_version IS NULL OR COALESCE(result_status, '') NOT IN ('${REJECTED}', '${ACCEPTED}'))`,
    [test, url, userId]
  );
  return new Map(rows.map(row => [String(row.server_unique_id), toSample(row)]));
}

/** The samples of one user, the newest first. */
export async function listSamples(db: Db, test: Test, { url, userId }: Account): Promise<Sample[]> {
  const rows = await db.all(
    `SELECT * FROM samples WHERE test = ? AND user_id = ? AND server_url = ?
     ORDER BY COALESCE(updated_on, created_on, '') DESC, app_sample_code DESC`,
    [test, userId, url]
  );
  return rows.map(toSample);
}

export async function unsentSamples(db: Db, test: Test, url: string, userIds: string[]): Promise<Sample[]> {
  const rows = await db.all(
    `SELECT * FROM samples WHERE test = ? AND unsent = 1 AND server_url = ? AND user_id IN (${userIds.map(() => '?').join()})
     ORDER BY created_on, app_sample_code`,
    [test, url, ...userIds]
  );
  return rows.map(toSample);
}

/** Other users who left unsent samples on this tablet. No patient details. */
export async function unsentOfOthers(
  db: Db, { url, userId }: Account
): Promise<{ userId: string; total: number }[]> {
  const rows = await db.all(
    `SELECT user_id, COUNT(*) AS total FROM samples
     WHERE test IN (${TESTS.map(() => '?').join()}) AND unsent = 1 AND server_url = ? AND user_id <> ?
     GROUP BY user_id ORDER BY user_id`,
    [...TESTS, url, userId]
  );
  return rows.map(row => ({ userId: String(row.user_id), total: Number(row.total) }));
}

/** Unsent samples that this server cannot take. Without a url, the server of the sample is not known. */
export async function unsentElsewhere(db: Db, url: string): Promise<{ url: string; total: number }[]> {
  const rows = await db.all(
    `SELECT server_url, COUNT(*) AS total FROM samples WHERE unsent = 1 AND (server_url IS NULL OR server_url <> ?)
     GROUP BY server_url ORDER BY server_url`,
    [url]
  );
  return rows.map(row => ({ url: String(row.server_url ?? ''), total: Number(row.total) }));
}

/** Whether this server has the user, or the item with this id and this name. */
export interface Known {
  user: (id: string) => boolean;
  clinic: (id: string, name: string) => boolean;
  lab: (id: string, name: string) => boolean;
}

/**
 * The old app did not store its server with a sample. An id alone proves nothing, because every server
 * counts from 1. So a sample goes to this server only when the server knows its user, clinic or lab.
 */
export async function claimOldSamples(db: Db, url: string, known: Known): Promise<void> {
  const text = (value: unknown) => String(value ?? '');
  for (const row of await db.all('SELECT test, app_sample_code, user_id, answers FROM samples WHERE server_url IS NULL')) {
    const old = JSON.parse(text(row.answers)).oldApp ?? {};
    if (known.user(text(row.user_id))
      || known.clinic(text(old.facility_id), text(old.facility_name)) || known.lab(text(old.lab_id), text(old.lab_name))) {
      await db.run('UPDATE samples SET server_url = ? WHERE test = ? AND app_sample_code = ?', [url, row.test, row.app_sample_code]);
    }
  }
}

export interface NewSample {
  test: Test; userId: string; url: string; values: Values; names: Names; now: Date; nowText: string; random: RandomBytes;
}

/** Saves a new sample with its own code, or saves nothing. Gives the code. */
export function addSample(db: Db, sample: NewSample): Promise<string> {
  return inTransaction(db, async () => {
    const code = await newSampleCode(db, sample.test, sample.url, sample.now, sample.random);
    await db.run(
      `INSERT INTO samples (test, app_sample_code, user_id, server_url, unsent, answers, created_on, updated_on)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
      [
        sample.test, code, sample.userId, sample.url, JSON.stringify({ values: sample.values, names: sample.names }),
        sample.nowText, sample.nowText,
      ]
    );
    return code;
  });
}

/** The lab approved the sample while its form was open. */
export class SampleClosed extends Error {}

/** Saves an edit. The sample waits for the next sync again. */
export async function updateSample(
  db: Db, account: Account, sample: Sample, values: Values, names: Names, nowText: string
): Promise<void> {
  // The version goes with the result that the user saw. InteLIS then keeps a result that the lab saved since.
  await inTransaction(db, async () => {
    const now = await readSample(db, sample.test, account, sample.appSampleCode);
    if (now === null) {
      throw new Error('This sample is not on the tablet any more.');
    }
    if (now.resultStatus === ACCEPTED) {
      throw new SampleClosed('The lab approved the result in the meantime. InteLIS takes no more changes to this sample.');
    }
    await db.run(
      `UPDATE samples SET answers = ?, updated_on = ?, unsent = 1, edit_number = edit_number + 1, refused_reason = NULL,
       result_version = ?
       WHERE test = ? AND app_sample_code = ?`,
      [JSON.stringify({ values, names, extra: sample.extra }), nowText, sample.resultVersion || null, sample.test, sample.appSampleCode]
    );
  });
}
