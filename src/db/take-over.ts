import { fromOldDate } from '../forms/shared/dates.ts';
import { inTransaction, type Db, type Value } from './types.ts';

const OLD_TABLES = { vl: 'vl_request_form', eid: 'eid_form', 'covid-19': 'form_covid19' };
const DONE = 'old_app_samples_copied';

const oldDate = (value: Value | undefined) => value ? fromOldDate(String(value)) : null;

export async function wasTakenOver(db: Db): Promise<boolean> {
  return (await db.all('SELECT 1 FROM settings WHERE name = ?', [DONE])).length > 0;
}

/**
 * Copies the samples that InteLIS does not have yet from the database of the old app.
 *
 * The whole old row is kept, so that nothing is lost if a field has no place in the new app.
 * The old database is only read. The copy is saved only when every sample is in it.
 */
export async function takeOverUnsentSamples(old: Db, db: Db): Promise<number> {
  if (await wasTakenOver(db)) {
    return 0;
  }
  return inTransaction(db, async () => {
    let copied = 0;
    for (const [test, table] of Object.entries(OLD_TABLES)) {
      if ((await old.all(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, [table])).length === 0) {
        continue;
      }
      for (const row of await old.all(`SELECT * FROM ${table} WHERE is_synced = 'false'`)) {
        if (!row.app_sample_code || !row.user_id) {
          throw new Error(`An unsent ${test} sample in the old app has no code or no user.`);
        }
        await db.run(
          `INSERT INTO samples (test, app_sample_code, user_id, unsent, answers, server_unique_id, created_on, updated_on,
             sample_code, result_version)
           VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
          [
            test, row.app_sample_code, row.user_id, JSON.stringify({ oldApp: row }), row.server_unique_id ?? null,
            oldDate(row.request_created_datetime), oldDate(row.last_modified_datetime),
            row.remote_sample_code || row.sample_code || null, row.result_version ?? null,
          ]
        );
        copied++;
      }
    }
    const [{ total }] = await db.all('SELECT COUNT(*) AS total FROM samples WHERE unsent = 1');
    if (Number(total) < copied) {
      throw new Error(`Copied ${copied} samples from the old app and found ${total}.`);
    }
    await db.run('INSERT INTO settings (name, value) VALUES (?, ?)', [DONE, String(copied)]);
    return copied;
  });
}
