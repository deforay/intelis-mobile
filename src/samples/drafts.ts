import { readSetting, saveSetting } from '../db/settings.ts';
import { inTransaction, type Db } from '../db/types.ts';
import { readSession } from '../session/session.ts';
import type { Names, Values } from '../forms/shared/types.ts';
import type { Test } from './tests.ts';

/** Answers that the user typed and did not save yet. The app can lock or close at any moment. */
export interface Draft {
  values: Values;
  names: Names;
  /** Of the sample when the user opened it. */
  resultVersion?: string;
}

export const draftName = (test: Test, code = 'new') => `${test}/${code}`;

/** The forms on the page now, by the name of their draft. A user can read for a while before the first answer. */
export const openForms = new Set<string>();

const all = async (db: Db) => await readSetting<Record<string, Draft>>(db, 'draft') ?? {};

export const readDraft = async (db: Db, key: string): Promise<Draft | null> => (await all(db))[key] ?? null;

/** Without a draft, the saved one goes. After a sign-out, a late one must not bring patient details back. */
export const saveDraft = (db: Db, key: string, draft: Draft | null): Promise<void> => inTransaction(db, async () => {
  if (await readSession(db) === null) {
    return;
  }
  const { [key]: _old, ...others } = await all(db);
  await saveSetting(db, 'draft', draft ? { ...others, [key]: draft } : others);
});
