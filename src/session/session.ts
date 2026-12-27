import { readSetting, removeSetting, saveSetting } from '../db/settings.ts';
import { inTransaction, type Db } from '../db/types.ts';
import type { Session } from './sign-in.ts';

export const PIN_LENGTH = 4;
export const MAX_WRONG_PINS = 5;
export const LOCK_AFTER_MS = 5 * 60_000;

/** The server URL stays after a sign-out, so that nobody types it again. */
interface LastSignIn { url: string; userName: string }

export const readSession = (db: Db) => readSetting<Session>(db, 'session');

/**
 * The session that a start of the app goes on with. A sign-in without a PIN is not finished: whoever
 * opens the app next could choose the PIN. So it ends.
 */
export async function resumeSession(db: Db): Promise<Session | null> {
  const session = await readSession(db);
  if (session !== null && !await hasPin(db)) {
    await endSession(db);
    return null;
  }
  return session;
}

export const readLastSignIn = (db: Db) => readSetting<LastSignIn>(db, 'last_sign_in');
export const hasPin = async (db: Db) => (await readSetting(db, 'pin')) !== null;

/** Every sign-in asks for a new PIN. It is the way back in after a forgotten one. */
export async function startSession(db: Db, session: Session, typedUserName: string): Promise<void> {
  await inTransaction(db, async () => {
    await clearTablet(db);
    await saveSetting(db, 'session', session);
    await saveSetting(db, 'last_sign_in', { url: session.url, userName: typedUserName.trim() } satisfies LastSignIn);
  });
}

/** Removes what the tablet holds of InteLIS. Only samples that InteLIS does not have yet stay. */
export async function endSession(db: Db): Promise<void> {
  await inTransaction(db, () => clearTablet(db));
}

/** For use inside a transaction. */
export async function clearTablet(db: Db): Promise<void> {
  await db.run('DELETE FROM samples WHERE unsent = 0');
  for (const name of ['session', 'pin', 'wrong_pins', 'reference', 'draft', 'requests_at']) {
    await removeSetting(db, name);
  }
}

export async function countUnsent(db: Db, userId?: string): Promise<number> {
  const [{ total }] = userId === undefined
    ? await db.all('SELECT COUNT(*) AS total FROM samples WHERE unsent = 1')
    : await db.all('SELECT COUNT(*) AS total FROM samples WHERE unsent = 1 AND user_id = ?', [userId]);
  return Number(total);
}

/** The first thing wrong with a new PIN, or null. */
export function pinProblem(pin: string): string | null {
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) {
    return `The PIN has ${PIN_LENGTH} digits.`;
  }
  const isRow = (step: number) => [...pin].every((digit, i) => i === 0 || Number(digit) - Number(pin[i - 1]) === step);
  return isRow(0) || isRow(1) || isRow(-1) ? 'This PIN is easy to guess. Choose another one.' : null;
}

export async function savePin(db: Db, pin: string): Promise<void> {
  const problem = pinProblem(pin);
  if (problem) {
    throw new Error(problem);
  }
  await inTransaction(db, async () => {
    await saveSetting(db, 'pin', pin);
    await removeSetting(db, 'wrong_pins');
  });
}

/**
 * Checks a PIN. After five wrong ones in a row the session ends, and the user signs in with the password.
 * The try is counted before the PIN is compared, so closing the app does not give a free one.
 */
export async function tryPin(db: Db, pin: string): Promise<{ ok: boolean; triesLeft: number }> {
  // In its own transaction. Otherwise a sync that fails at this moment takes the count back.
  const tries = await inTransaction(db, async () => {
    const next = ((await readSetting<number>(db, 'wrong_pins')) ?? 0) + 1;
    await saveSetting(db, 'wrong_pins', next);
    return next;
  });
  const saved = await readSetting<string>(db, 'pin');
  if (tries <= MAX_WRONG_PINS && saved !== null && saved === pin) {
    await inTransaction(db, () => removeSetting(db, 'wrong_pins'));
    return { ok: true, triesLeft: MAX_WRONG_PINS };
  }
  const triesLeft = Math.max(0, MAX_WRONG_PINS - tries);
  if (triesLeft === 0) {
    await endSession(db);
  }
  return { ok: false, triesLeft };
}

/** Both times come from a clock that the user cannot set. */
export function mustLock(backgroundSince: number | null, now: number): boolean {
  return backgroundSince !== null && (now < backgroundSince || now - backgroundSince >= LOCK_AFTER_MS);
}
