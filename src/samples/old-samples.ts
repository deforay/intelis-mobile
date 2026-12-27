import { readSetting } from '../db/settings.ts';
import { inTransaction, type Db } from '../db/types.ts';
import { toDay } from '../forms/shared/dates.ts';
import { draftName, openForms, type Draft } from './drafts.ts';
import { ACCEPTED, REJECTED } from './samples.ts';
import type { Test } from './tests.ts';

/** A lost tablet must not hold years of patients. InteLIS keeps every sample. */
export const DAYS_WITH_DECISION = 30;
export const DAYS_WITHOUT_DECISION = 90;

const FINAL = `COALESCE(result_status, '') IN ('${ACCEPTED}', '${REJECTED}')`;

function daysBefore(now: number, days: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  return toDay(date);
}

/** Whether a sample that InteLIS sends is too old to come to the tablet. Otherwise a deleted sample comes back. */
export function isTooOld(resultStatus: string, changedOn: string | null, now: number): boolean {
  const days = [ACCEPTED, REJECTED].includes(resultStatus) ? DAYS_WITH_DECISION : DAYS_WITHOUT_DECISION;
  return changedOn !== null && changedOn < daysBefore(now, days);
}

/**
 * Deletes the samples that InteLIS has and the tablet needs no more: 30 days after the decision of the lab reached
 * the tablet, or 90 days after the last change when there is no decision. An unsent sample always stays,
 * and so does one that is open in a form or has answers that are not saved yet.
 */
export async function deleteOldSamples(db: Db, now: number): Promise<void> {
  const today = daysBefore(now, 0);
  await inTransaction(db, async () => {
    await db.run(`UPDATE samples SET decided_on = NULL WHERE decided_on IS NOT NULL AND NOT (${FINAL})`);
    // A date after today comes from a tablet with a wrong clock.
    await db.run(`UPDATE samples SET decided_on = ? WHERE ${FINAL} AND (decided_on IS NULL OR decided_on > ?)`, [today, today]);
    // Some samples of the old app have no date at all. InteLIS can be some hours ahead of the tablet.
    await db.run(
      `UPDATE samples SET updated_on = ? WHERE unsent = 0 AND (COALESCE(updated_on, created_on) IS NULL OR COALESCE(updated_on, created_on) >= ?)`,
      [today, daysBefore(now, -2)]
    );
    const drafts = await readSetting<Record<string, Draft>>(db, 'draft') ?? {};
    const old = await db.all(
      `SELECT test, app_sample_code FROM samples
       WHERE unsent = 0 AND CASE WHEN ${FINAL} THEN decided_on < ? ELSE COALESCE(updated_on, created_on) < ? END`,
      [daysBefore(now, DAYS_WITH_DECISION), daysBefore(now, DAYS_WITHOUT_DECISION)]
    );
    for (const { test, app_sample_code: code } of old) {
      const name = draftName(test as Test, String(code));
      if (!(name in drafts) && !openForms.has(name)) {
        await db.run('DELETE FROM samples WHERE test = ? AND app_sample_code = ?', [test, code]);
      }
    }
  });
}
