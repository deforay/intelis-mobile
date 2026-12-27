import type { Db } from './types.ts';

/** Small values that the app keeps, saved as JSON in the encrypted database. */
export async function readSetting<T>(db: Db, name: string): Promise<T | null> {
  const [row] = await db.all('SELECT value FROM settings WHERE name = ?', [name]);
  return row ? JSON.parse(String(row.value)) as T : null;
}

export async function saveSetting(db: Db, name: string, value: unknown): Promise<void> {
  await db.run(
    'INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value',
    [name, JSON.stringify(value)]
  );
}

export async function removeSetting(db: Db, name: string): Promise<void> {
  await db.run('DELETE FROM settings WHERE name = ?', [name]);
}
