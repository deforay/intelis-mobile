import { DatabaseSync } from 'node:sqlite';
import { prepareSchema } from '../src/db/schema.ts';

export const wrap = sqlite => ({
  run: async (sql, values = []) => { sqlite.prepare(sql).run(...values); },
  all: async (sql, values = []) => sqlite.prepare(sql).all(...values),
});

export const newTablet = async () => {
  const db = wrap(new DatabaseSync(':memory:'));
  await prepareSchema(db);
  return db;
};
