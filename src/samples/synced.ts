import { useSyncExternalStore } from 'react';
import type { AutoSynced } from './auto-sync';

/** `count` goes up when a sync may have changed the samples. */
let state = { count: 0, expired: false };
const readers = new Set<() => void>();
const subscribe = (read: () => void) => {
  readers.add(read);
  return () => { readers.delete(read); };
};
const publish = (next: typeof state) => {
  state = next;
  readers.forEach(read => read());
};

/** What the syncs of the app did. A page with samples reads them again when `count` changes. */
export const useSynced = () => useSyncExternalStore(subscribe, () => state);

/** Every automatic sync tells how it ended, also one that ran while the app was in the background. */
export function tellSynced({ outcome }: AutoSynced): void {
  if (outcome !== 'skipped') {
    publish({ count: state.count + 1, expired: outcome === 'expired' || (outcome === 'offline' && state.expired) });
  }
}

/** After a new sign-in or an unlock. The next sync shows whether the sign-in still works. */
export const forgetExpired = () => publish({ ...state, expired: false });
