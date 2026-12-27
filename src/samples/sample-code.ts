import { readSetting, saveSetting } from '../db/settings.ts';
import type { Db } from '../db/types.ts';

/** Gives this many random bytes, each from 0 to 255. */
export type RandomBytes = (count: number) => Uint8Array;

interface Installation {
  id: string;
  deviceId: string;
  /** The number that the server at `url` gave this installation. */
  phoneId?: number;
  url?: string;
}

// Without 0, O, 1, I and L, which are easy to mix up when a code is read out or written down.
const CHARACTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const RANDOM_LENGTH = 6;
const PREFIXES = { vl: 'AVL', eid: 'AEID' };

/** What init.php needs to answer with the number of this tablet. */
export async function installationId(db: Db, deviceId: string, random: RandomBytes): Promise<string> {
  const saved = await readSetting<Installation>(db, 'installation');
  if (saved && saved.deviceId === deviceId) {
    return saved.id;
  }
  const bytes = random(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  await saveSetting(db, 'installation', { id, deviceId } satisfies Installation);
  return id;
}

/** Keeps the number from init.php. An older server does not send one. */
export async function saveTabletId(db: Db, phoneId: unknown, url: string): Promise<void> {
  const saved = await readSetting<Installation>(db, 'installation');
  const number = Number(phoneId);
  if (saved && Number.isInteger(number) && number > 0) {
    await saveSetting(db, 'installation', { ...saved, phoneId: number, url } satisfies Installation);
  }
}

/**
 * Makes the code of a new sample, such as AVL2612-023-0001: the test, the year and month, the number of
 * this tablet, and a count. Until the tablet has its number, the last part is random: AVL2612-7KQ4M9.
 *
 * InteLIS finds a sample by its lab and this code, so two samples must never get the same code.
 * Call it in the transaction that saves the sample.
 */
export async function newSampleCode(
  db: Db, test: keyof typeof PREFIXES, url: string, date: Date, random: RandomBytes
): Promise<string> {
  const month = String(date.getFullYear()).slice(-2) + String(date.getMonth() + 1).padStart(2, '0');
  const saved = await readSetting<Installation>(db, 'installation');
  if (!saved?.phoneId || saved.url !== url) {
    return `${PREFIXES[test]}${month}-${randomPart(random)}`;
  }
  const start = `${PREFIXES[test]}${month}-${String(saved.phoneId).padStart(3, '0')}-`;
  // The counts of earlier months stay, for a tablet whose date is set back.
  const counts = await readSetting<Record<string, number>>(db, 'sample_counts') ?? {};
  counts[start] = (counts[start] ?? 0) + 1;
  await saveSetting(db, 'sample_counts', counts);
  return start + String(counts[start]).padStart(4, '0');
}

function randomPart(random: RandomBytes): string {
  let part = '';
  while (part.length < RANDOM_LENGTH) {
    const [byte] = random(1);
    // 248 is 8 x 31. Higher values are drawn again, so that every character is as likely as the others.
    if (byte < 248) {
      part += CHARACTERS[byte % CHARACTERS.length];
    }
  }
  return part;
}
