import type { Article, Source, SourceFetchInfo } from '../domain/types.ts';
import {
  BROKEN_AFTER_FAILURES,
  BROKEN_TIMEOUT_MS,
  DEFAULT_CONCURRENCY,
  fetchFeed,
} from './fetcher.ts';
import type { FeedOutcome, FetchDeps } from './fetcher.ts';

export interface SourceOutcome {
  source: Source;
  outcome: FeedOutcome;
}

export interface RefreshSummary {
  outcomes: SourceOutcome[];
  articles: Article[];
  failedSources: Source[];
}

/**
 * Ruft alle Quellen ab, höchstens `concurrency` gleichzeitig. Ein defekter oder
 * langsamer Feed hält die anderen nicht auf, denn fetchFeed wirft nie.
 */
export async function refreshSources(
  sources: readonly Source[],
  infos: Readonly<Record<string, SourceFetchInfo>>,
  deps: FetchDeps,
  concurrency = DEFAULT_CONCURRENCY,
  onArticles?: (articles: Article[]) => void,
): Promise<RefreshSummary> {
  const outcomes: SourceOutcome[] = new Array(sources.length);
  let next = 0;
  const worker = async () => {
    while (next < sources.length) {
      const index = next++;
      const source = sources[index];
      if (!source) continue;
      const info = infos[source.id];
      const isBroken = (info?.failures ?? 0) >= BROKEN_AFTER_FAILURES;
      const outcome = await fetchFeed(
        source,
        info,
        isBroken ? { ...deps, timeoutMs: BROKEN_TIMEOUT_MS } : deps,
      );
      outcomes[index] = { source, outcome };
      if (outcome.kind === 'ok') onArticles?.(outcome.articles);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, sources.length) }, worker));

  return {
    outcomes,
    articles: outcomes.flatMap(({ outcome }) => (outcome.kind === 'ok' ? outcome.articles : [])),
    failedSources: outcomes.flatMap(({ source, outcome }) =>
      outcome.kind === 'error' ? [source] : [],
    ),
  };
}
