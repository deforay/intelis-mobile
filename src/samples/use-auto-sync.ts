import * as Network from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import type { Db } from '../db/types';
import { useMessages } from '../ui/messages';
import { autoSync } from './auto-sync';
import { tabletOf } from './tablet';
import { forgetExpired, tellSynced } from './synced';

const EVERY_MS = 15 * 60_000;

let start: (() => void) | null = null;

/** After a save. Does nothing while the app is locked: Android syncs in the background too. */
export const syncSoon = () => start?.();

/** Syncs while the app is open: at the start, after a save, when the app or the connection comes back, and every 15 minutes. */
export function AutoSync({ db }: { db: Db }) {
  const { tell } = useMessages();
  useEffect(() => {
    let isRunning = false;
    let again: { opened: boolean } | null = null;
    let isOpen = true;
    const run = async (options: { start?: boolean; opened: boolean } = { opened: false }) => {
      if (isRunning) {
        again = { opened: options.opened || again?.opened === true };
        return;
      }
      isRunning = true;
      const synced = await autoSync(tabletOf(db), options).catch(() => ({ outcome: 'failed' as const, results: 0 }));
      isRunning = false;
      if (!isOpen) {
        return;
      }
      tellSynced(synced);
      if (synced.results > 0) {
        tell(`${synced.results} new ${synced.results === 1 ? 'result' : 'results'}.`);
      }
      if (again) {
        const next = again;
        again = null;
        run(next);
      }
    };
    forgetExpired();
    start = () => { run(); };
    run({ start: true, opened: true });
    const active = AppState.addEventListener('change', next => { if (next === 'active') run({ opened: true }); });
    // The network of a lab can reach InteLIS without the internet, so any connection counts.
    const network = Network.addNetworkStateListener(({ isConnected }) => { if (isConnected) run(); });
    const timer = setInterval(() => { run(); }, EVERY_MS);
    return () => {
      isOpen = false;
      start = null;
      active.remove();
      network.remove();
      clearInterval(timer);
    };
  }, [db, tell]);
  return null;
}
