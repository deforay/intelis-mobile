import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { prepareSchema } from './schema.ts';
import { takeOverUnsentSamples, wasTakenOver } from './take-over.ts';
import type { Db, Row } from './types.ts';

const FILE = 'intelis.db';
const OLD_FILE = 'vlsm_mobile.db';
const KEY = 'database_key';

const wrap = (db: SQLite.SQLiteDatabase): Db => ({
  run: async (sql, values = []) => { await db.runAsync(sql, values); },
  all: (sql, values = []) => db.getAllAsync<Row>(sql, values),
});

/** Android keeps the key outside the app's files. A new key is made only when there is no database yet. */
async function databaseKey(): Promise<string> {
  const saved = await SecureStore.getItemAsync(KEY);
  if (saved) {
    return saved;
  }
  if (new File(Paths.document, 'SQLite', FILE).exists) {
    throw new Error('The key of the database is missing.');
  }
  const bytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY, key);
  return key;
}

interface Opened { db: Db; cipher: string; takenOver: number }

let opened: Promise<Opened> | null = null;

/** Opens the encrypted database once. The screens and the background sync share it, so that their transactions wait for each other. */
export function openDatabase(): Promise<Opened> {
  opened ??= open().catch(error => {
    opened = null;
    throw error;
  });
  return opened;
}

/** A build without encryption stops here: SQLite itself gives no error. */
async function open(): Promise<Opened> {
  const key = await databaseKey();
  const sqlite = await SQLite.openDatabaseAsync(FILE);
  const cipher = await sqlite.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
  if (!cipher?.cipher_version) {
    await sqlite.closeAsync();
    throw new Error('This build of the app cannot encrypt the database.');
  }
  await sqlite.execAsync(`PRAGMA key = "x'${key}'"`);
  const db = wrap(sqlite);
  await prepareSchema(db);
  return { db, cipher: cipher.cipher_version, takenOver: await takeOver(db) };
}

/**
 * Copies the unsent samples at the first start, and deletes what the old app left at the next one.
 * Those files are not encrypted. They stay until the new database has opened again with its saved key.
 */
async function takeOver(db: Db): Promise<number> {
  const folder = new Directory(Paths.document.parentDirectory, 'databases');
  if (!new File(folder, OLD_FILE).exists || await wasTakenOver(db)) {
    deleteOldFiles(folder);
    return 0;
  }
  const old = await SQLite.openDatabaseAsync(OLD_FILE, { useNewConnection: true }, folder.uri);
  try {
    return await takeOverUnsentSamples(wrap(old), db);
  } finally {
    await old.closeAsync();
  }
}

/** The web storage of the old app holds the sign-in details and the PIN. */
function deleteOldFiles(folder: Directory): void {
  const files = ['-journal', '-wal', '-shm', ''].map(ending => new File(folder, OLD_FILE + ending));
  for (const old of [...files, new Directory(Paths.document.parentDirectory, 'app_webview')]) {
    if (old.exists) {
      old.delete();
    }
  }
}
