import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { openForms } from './drafts';
import { isWorking } from './working';

/** A tablet can stay on for days, and Expo itself looks for a new version only at a start of the app. */
const EVERY_MS = 60 * 60_000;
let lookedAt = Date.now();

/** Downloads a new version without a word. Without the internet, nothing happens. */
async function look(): Promise<void> {
  if (!Updates.isEnabled || Math.abs(Date.now() - lookedAt) < EVERY_MS) {
    return;
  }
  lookedAt = Date.now();
  if ((await Updates.checkForUpdateAsync()).isAvailable) {
    await Updates.fetchUpdateAsync();
  }
}

/** Looks for a new version when the user comes back to the app. */
export function LookForUpdates() {
  useEffect(() => {
    const active = AppState.addEventListener('change', next => {
      if (next === 'active') {
        look().catch(() => undefined);
      }
    });
    return () => active.remove();
  }, []);
  return null;
}

/** True when a new version is on the tablet and waits for a restart of the app. */
export const useUpdateReady = (): boolean => Updates.useUpdates().isUpdatePending;

/** Restarts the app with the new version, but never during a sync or over an open form. Otherwise the next start brings it. */
export async function startNewVersion(): Promise<boolean> {
  if (openForms.size > 0 || isWorking()) {
    return false;
  }
  return Updates.reloadAsync().then(() => true, () => false);
}
