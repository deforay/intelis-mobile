import { inTransaction, type Db } from './types.ts';

/** One entry for each version of the database. Add to the end. Never change an entry that shipped. */
const VERSIONS: string[][] = [
  [
    `CREATE TABLE samples (
      test TEXT NOT NULL,
      app_sample_code TEXT NOT NULL,
      user_id TEXT NOT NULL,
      unsent INTEGER NOT NULL,
      edit_number INTEGER NOT NULL DEFAULT 1,
      answers TEXT NOT NULL,
      server_unique_id TEXT,
      refused_reason TEXT,
      PRIMARY KEY (test, app_sample_code)
    )`,
    `CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  ],
  [
    // The server that the sample is for. Empty for a sample of the old app, which did not keep it.
    'ALTER TABLE samples ADD COLUMN server_url TEXT',
    'ALTER TABLE samples ADD COLUMN created_on TEXT',
    'ALTER TABLE samples ADD COLUMN updated_on TEXT',
    'ALTER TABLE samples ADD COLUMN sample_code TEXT',
    'ALTER TABLE samples ADD COLUMN result_version TEXT',
  ],
  ['ALTER TABLE samples ADD COLUMN result_status TEXT'],
  // The day that the decision of the lab reached the tablet.
  ['ALTER TABLE samples ADD COLUMN decided_on TEXT'],
];

export async function prepareSchema(db: Db): Promise<void> {
  const [{ user_version }] = await db.all('PRAGMA user_version');
  if (Number(user_version) > VERSIONS.length) {
    throw new Error('A newer version of the app made this database.');
  }
  for (let version = Number(user_version); version < VERSIONS.length; version++) {
    await inTransaction(db, async () => {
      for (const sql of VERSIONS[version]) {
        await db.run(sql);
      }
      await db.run(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
