import { STATE_VERSION } from './appState.ts';
import type { AppState } from './appState.ts';

const STORAGE_KEY = 'rss-reader-prototype';

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

/** Speicher kann fehlen oder gesperrt sein; dann läuft die App ohne Sicherung weiter. */
export function loadState(store: () => KeyValueStore): AppState | null {
  try {
    const parsed: unknown = JSON.parse(store().getItem(STORAGE_KEY) ?? 'null');
    return isAppState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveState(state: AppState, store: () => KeyValueStore): boolean {
  try {
    store().setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function isAppState(value: unknown): value is AppState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AppState>;
  return (
    candidate.version === STATE_VERSION &&
    [candidate.categories, candidate.sources, candidate.articles, candidate.ratings].every(
      Array.isArray,
    ) &&
    typeof candidate.settings === 'object' &&
    typeof candidate.simulation === 'object'
  );
}
