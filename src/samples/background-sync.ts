import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { openDatabase } from '../db/open';
import { autoSync } from './auto-sync';
import { tabletOf } from './tablet';
import { tellSynced } from './synced';

const NAME = 'intelis-sync';

// Android starts this without the screens of the app, so index.ts must import this file.
TaskManager.defineTask(NAME, async () => {
  try {
    const { db } = await openDatabase();
    const synced = await autoSync(tabletOf(db));
    tellSynced(synced);
    return synced.outcome === 'failed' ? BackgroundTask.BackgroundTaskResult.Failed : BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Android runs it when the tablet has a connection, every 15 minutes at the most. It picks the moment. */
export async function syncInBackground(on: boolean): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(NAME) === on) {
    return;
  }
  await (on ? BackgroundTask.registerTaskAsync(NAME, { minimumInterval: 15 }) : BackgroundTask.unregisterTaskAsync(NAME));
}
