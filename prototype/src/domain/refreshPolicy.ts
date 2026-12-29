import type { Network, Settings } from './types.ts';

const HOUR_MS = 3_600_000;

export type RefreshTrigger = 'open' | 'manual' | 'background';

export interface RefreshContext {
  trigger: RefreshTrigger;
  network: Network;
  settings: Settings;
  lastRefreshAt: number;
  now: number;
}

/**
 * Beim Öffnen und manuell wird mit jeder Verbindung geladen.
 * Die WLAN-Regel und das Intervall gelten nur für den Hintergrund.
 */
export function shouldRefresh(context: RefreshContext): boolean {
  const { trigger, network, settings, lastRefreshAt, now } = context;
  if (network === 'none') return false;
  if (trigger !== 'background') return true;
  if (settings.backgroundRefresh === 'off') return false;
  if (settings.backgroundRefresh === 'wifi' && network !== 'wifi') return false;
  return now - lastRefreshAt >= settings.intervalHours * HOUR_MS;
}
