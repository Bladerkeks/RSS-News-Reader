import { shouldRefresh } from '../domain/refreshPolicy.ts';
import type { RefreshTrigger } from '../domain/refreshPolicy.ts';
import type { Article, Network, Source } from '../domain/types.ts';
import { refreshSources } from '../feeds/refresh.ts';
import type { FetchFn } from '../feeds/fetcher.ts';
import { maxAgeMs } from '../state/appState.ts';
import type { AppAction, AppState } from '../state/appState.ts';
import { withoutMuted } from '../state/selectors.ts';

export interface RefreshEnvironment {
  network: () => Promise<Network>;
  fetch: FetchFn;
  now: () => number;
  /**
   * Toleranz für das Intervall im Hintergrund. WorkManager meldet sich frühestens nach der
   * eingestellten Zeit, aber gerechnet ab dem Start des letzten Laufs; ohne Spielraum
   * würde jeder zweite Lauf knapp zu früh kommen und ausfallen.
   */
  backgroundSlackMs?: number;
  /**
   * Bekommt einmal vorab, was nach earlyAfterMs schon da ist, damit wenige langsame
   * Quellen nicht alle anderen News aufhalten.
   */
  onEarly?: (action: AppAction) => void;
  earlyAfterMs?: number;
}

const EARLY_AFTER_MS = 2_000;

export type RefreshPlan =
  | { status: 'skipped'; reason: 'offline' | 'policy' }
  | { status: 'done'; actions: AppAction[]; newArticles: number; failed: Source[] };

/**
 * Entscheidet nach den Abrufregeln, ob geladen wird, und ruft dann alle Quellen ab.
 * Verändert nichts selbst: Vorder- und Hintergrund wenden die Aktionen an und speichern sie.
 */
export async function planRefresh(
  state: AppState,
  trigger: RefreshTrigger,
  env: RefreshEnvironment,
): Promise<RefreshPlan> {
  const network = await env.network();
  const now = env.now();
  const allowed = shouldRefresh({
    trigger,
    network,
    settings: state.settings,
    lastRefreshAt: state.lastRefreshAt,
    now: trigger === 'background' ? now + (env.backgroundSlackMs ?? 0) : now,
  });
  if (!allowed) return { status: 'skipped', reason: network === 'none' ? 'offline' : 'policy' };

  const known = new Set(state.articles.map((article) => article.id));
  const arrived: Article[] = [];
  const timer =
    env.onEarly &&
    setTimeout(() => {
      const limit = now - maxAgeMs(state.settings);
      const articles = arrived.filter(
        (article) => !known.has(article.id) && article.publishedAt > limit,
      );
      if (articles.length > 0) env.onEarly?.({ type: 'articlesArrived', articles });
    }, env.earlyAfterMs ?? EARLY_AFTER_MS);
  const summary = await refreshSources(
    withoutMuted(state.categories, state.sources, []).sources,
    state.fetchInfo,
    { fetch: env.fetch, now: env.now },
    undefined,
    (articles) => arrived.push(...articles),
  );
  clearTimeout(timer);
  return {
    status: 'done',
    newArticles: summary.articles.filter(
      (article) => !known.has(article.id) && article.publishedAt > now - maxAgeMs(state.settings),
    ).length,
    failed: summary.failedSources,
    actions: [
      {
        type: 'sourcesFetched',
        now,
        results: summary.outcomes.map(({ source, outcome }) => ({
          sourceId: source.id,
          info: outcome.info,
        })),
      },
      { type: 'articlesRefreshed', articles: summary.articles, now },
    ],
  };
}
