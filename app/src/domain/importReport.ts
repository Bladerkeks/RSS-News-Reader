import type { Article, Source, SourceFetchInfo } from './types.ts';

export interface SilentSource {
  source: Source;
  /** Fehlermeldung des Abrufs, oder null: erreichbar, aber ohne aktuelle News */
  error: string | null;
}

/** Welche der importierten Quellen nach dem ersten Abruf nichts liefern. */
export function silentSources(
  ids: ReadonlySet<string>,
  state: {
    sources: readonly Source[];
    articles: readonly Article[];
    fetchInfo: Readonly<Record<string, SourceFetchInfo>>;
  },
): SilentSource[] {
  const delivering = new Set(state.articles.map((article) => article.sourceId));
  return state.sources.flatMap((source) => {
    const info = state.fetchInfo[source.id];
    // Ohne Abrufzustand wurde noch nicht geladen, dann gibt es nichts zu melden.
    if (!ids.has(source.id) || !info || delivering.has(source.id)) return [];
    return [{ source, error: info.failures > 0 ? info.lastError : null }];
  });
}
