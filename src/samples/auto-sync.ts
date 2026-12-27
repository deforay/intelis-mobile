import { readSetting } from '../db/settings.ts';
import { ServerError } from '../server/client.ts';
import { readReference } from '../server/reference.ts';
import { hasPin, readSession } from '../session/session.ts';
import { LISTS_FRESH_MS, sync, type Tablet } from './sync.ts';

/** With nothing to send, results that are this new are new enough. The same goes for the lists when the app opens. */
export const RECENT_MS = 5 * 60_000;

/** `expired`: the user must sign in again. The samples stay on the tablet, and the session too: it may be in use. */
export interface AutoSynced { outcome: 'skipped' | 'done' | 'offline' | 'expired' | 'failed'; results: number }

/**
 * A sync that nobody asked for. It sends the samples of the signed-in user only, also while the app is locked.
 * When the user opens the app (`opened`), it also gets new lists for the forms.
 * At a `start` it leaves the first download after a sign-in to the home page, which shows how it goes.
 */
export async function autoSync(tablet: Tablet, { start = false, opened = start }: { start?: boolean; opened?: boolean } = {}): Promise<AutoSynced> {
  const { db } = tablet;
  const session = await readSession(db);
  // Without a PIN the sign-in is not finished.
  if (session === null || !await hasPin(db)) {
    return { outcome: 'skipped', results: 0 };
  }
  const last = await readSetting<number>(db, 'requests_at');
  // A sample that InteLIS refused waits for its user. It goes along, but is no reason for a sync.
  const [{ total }] = await db.all(
    'SELECT COUNT(*) AS total FROM samples WHERE unsent = 1 AND refused_reason IS NULL AND user_id = ? AND server_url = ?',
    [session.userId, session.url]
  );
  const isNew = (time: number | null | undefined) => typeof time === 'number' && Math.abs(tablet.now() - time) < RECENT_MS;
  const isRecent = isNew(last) && (!opened || isNew((await readReference(db, session.url))?.fetchedAt));
  if ((isRecent && Number(total) === 0) || (start && last === null)) {
    return { outcome: 'skipped', results: 0 };
  }
  try {
    return { outcome: 'done', results: (await sync(tablet, { listsFreshMs: opened ? RECENT_MS : LISTS_FRESH_MS })).results };
  } catch (error) {
    const kind = error instanceof ServerError ? error.kind : 'refused';
    return { outcome: kind === 'refused' ? 'failed' : kind, results: 0 };
  }
}
