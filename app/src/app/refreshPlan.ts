import { shouldRefresh } from '../domain/refreshPolicy.ts';
import type { RefreshTrigger } from '../domain/refreshPolicy.ts';
import type { Network, Source } from '../domain/types.ts';
import { refreshSources } from '../feeds/refresh.ts';
import type { FetchFn } from '../feeds/fetcher.ts';
import type { AppAction, AppState } from '../state/appState.ts';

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
}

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

  const summary = await refreshSources(state.sources, state.fetchInfo, {
    fetch: env.fetch,
    now: env.now,
  });
  const known = new Set(state.articles.map((article) => article.id));
  return {
    status: 'done',
    newArticles: summary.articles.filter((article) => !known.has(article.id)).length,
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
