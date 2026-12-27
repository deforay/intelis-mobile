import type { Choice } from './types.ts';

export interface Searchable { choice: Choice; text: string }

/** Small letters without accents, so that "andre" finds "André". */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Prepares a list once, so that each typed letter only compares text. */
export const searchable = (choices: Choice[]): Searchable[] => choices.map(choice => ({ choice, text: plain(choice.label) }));

/**
 * The choices that have every typed word, in any order. A label that starts with the typed text comes first,
 * then labels where each typed word starts a word. A list with headings keeps its order.
 */
export function search(list: Searchable[], typed: string): Choice[] {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return list.map(one => one.choice);
  }
  const found = list.filter(one => words.every(word => one.text.includes(word)));
  if (found.some(one => one.choice.group)) {
    return found.map(one => one.choice);
  }
  const start = words.join(' ');
  const ranks: Choice[][] = [[], [], []];
  for (const { choice, text } of found) {
    const parts = text.split(/[^\p{L}\p{N}]+/u);
    const rank = text.startsWith(start) ? 0 : words.every(word => parts.some(part => part.startsWith(word))) ? 1 : 2;
    ranks[rank].push(choice);
  }
  return ranks.flat();
}
