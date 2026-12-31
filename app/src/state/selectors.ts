import type { Article, Source } from '../domain/types.ts';
import type { AppState } from './appState.ts';

/** Auswahl im Seitenmenü: alles, eine Kategorie oder eine einzelne Quelle. */
export interface Scope {
  categoryId: string | null;
  sourceId: string | null;
}

export const ALL_NEWS: Scope = { categoryId: null, sourceId: null };

export function isInScope(
  article: Article,
  scope: Scope,
  sources: ReadonlyMap<string, Source>,
): boolean {
  if (scope.sourceId !== null) return article.sourceId === scope.sourceId;
  if (scope.categoryId === null) return true;
  return sources.get(article.sourceId)?.categoryId === scope.categoryId;
}

/**
 * Quellen und News ohne die stumm geschalteten. Ist keine stumm, kommen dieselben Listen
 * zurück: die Feed-Ansicht sortiert neu, sobald sich eine davon ändert.
 */
export function withoutMuted(sources: Source[], articles: Article[]) {
  const muted = new Set(sources.filter((source) => source.muted).map((source) => source.id));
  if (muted.size === 0) return { sources, articles };
  return {
    sources: sources.filter((source) => !muted.has(source.id)),
    articles: articles.filter((article) => !muted.has(article.sourceId)),
  };
}

/** Ungelesene News je Quelle, ohne bereits weggewischte. */
export function unreadBySource(state: AppState): Map<string, number> {
  const read = new Set(state.readIds);
  const counts = new Map<string, number>();
  for (const article of state.articles) {
    if (read.has(article.id) || state.status[article.id]) continue;
    counts.set(article.sourceId, (counts.get(article.sourceId) ?? 0) + 1);
  }
  return counts;
}
