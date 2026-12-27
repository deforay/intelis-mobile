export type Value = string | number | null;
export type Row = Record<string, Value>;

/** The part of a database that the app uses. The tablet and the tests each supply one. */
export interface Db {
  run(sql: string, values?: Value[]): Promise<void>;
  all(sql: string, values?: Value[]): Promise<Row[]>;
}

const waiting = new WeakMap<Db, Promise<unknown>>();

/** Saves all of the work, or none of it. One at a time: a sync and a save can ask at the same moment. */
export function inTransaction<T>(db: Db, work: () => Promise<T>): Promise<T> {
  const mine = (waiting.get(db) ?? Promise.resolve()).then(() => transaction(db, work));
  waiting.set(db, mine.catch(() => undefined));
  return mine;
}

async function transaction<T>(db: Db, work: () => Promise<T>): Promise<T> {
  await db.run('BEGIN IMMEDIATE');
  try {
    const result = await work();
    await db.run('COMMIT');
    return result;
  } catch (error) {
    await db.run('ROLLBACK');
    throw error;
  }
}
