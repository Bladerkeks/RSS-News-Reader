import type { Source, SourceFetchInfo } from './types.ts';

/** Ab diesem Schnitt gilt eine Quelle als langsam. */
export const SLOW_AFTER_MS = 1_000;
const KEPT_DURATIONS = 5;

export function addDuration(previous: readonly number[] | undefined, ms: number): number[] {
  return [...(previous ?? []), ms].slice(-KEPT_DURATIONS);
}

/** Schnitt der letzten Abrufe in Millisekunden, null vor dem ersten Abruf. */
export function averageDuration(info: SourceFetchInfo | undefined): number | null {
  const durations = info?.durations;
  if (!durations?.length) return null;
  return Math.round(durations.reduce((sum, ms) => sum + ms, 0) / durations.length);
}

export function isSlow(info: SourceFetchInfo | undefined): boolean {
  return (averageDuration(info) ?? 0) > SLOW_AFTER_MS;
}

/** Langsame Quellen, die langsamste zuerst. */
export function slowSources(
  sources: readonly Source[],
  infos: Readonly<Record<string, SourceFetchInfo>>,
): Source[] {
  return sources
    .filter((source) => isSlow(infos[source.id]))
    .sort((a, b) => (averageDuration(infos[b.id]) ?? 0) - (averageDuration(infos[a.id]) ?? 0));
}
