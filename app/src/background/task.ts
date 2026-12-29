import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { currentNetwork } from '../app/network';
import { planRefresh } from '../app/refreshPlan';
import { openRepository } from '../db/expoDb';
import type { Settings } from '../domain/types';
import { appReducer } from '../state/appState';

export const REFRESH_TASK = 'rss-background-refresh';
const MIN_INTERVAL_MINUTES = 15;
const INTERVAL_SLACK_MS = 5 * 60_000;

/**
 * Läuft über WorkManager, auch wenn die App geschlossen ist. Die Regeln für WLAN und
 * Intervall prüft planRefresh; ohne Signal passiert nichts.
 */
TaskManager.defineTask(REFRESH_TASK, async () => {
  try {
    const repository = await openRepository();
    let state = await repository.load();
    const plan = await planRefresh(state, 'background', {
      network: currentNetwork,
      fetch: globalThis.fetch,
      now: Date.now,
      backgroundSlackMs: INTERVAL_SLACK_MS,
    });
    if (plan.status === 'done') {
      for (const action of plan.actions) {
        const next = appReducer(state, action);
        await repository.save(state, next);
        state = next;
      }
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Meldet die Aufgabe passend zu den Einstellungen an oder ab. */
export async function syncBackgroundRefresh(settings: Settings): Promise<void> {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(REFRESH_TASK);
    if (settings.backgroundRefresh === 'off') {
      if (isRegistered) await BackgroundTask.unregisterTaskAsync(REFRESH_TASK);
      return;
    }
    // Der Intervall gilt in planRefresh; WorkManager darf öfter anklopfen als eingestellt.
    await BackgroundTask.registerTaskAsync(REFRESH_TASK, {
      minimumInterval: Math.max(MIN_INTERVAL_MINUTES, Math.round(settings.intervalHours * 60)),
    });
  } catch {
    // Hintergrundaufgaben können vom System gesperrt sein; die App funktioniert auch ohne.
  }
}
