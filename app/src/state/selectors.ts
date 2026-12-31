import type { Article, Category, Source } from '../domain/types.ts';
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
 * Alles ohne die stumm geschalteten Kategorien, Quellen und deren News. Ist nichts stumm, kommen
 * dieselben Listen zurück: die Feed-Ansicht sortiert neu, sobald sich eine davon ändert.
 */
export function withoutMuted(categories: Category[], sources: Source[], articles: Article[]) {
  const mutedCategories = new Set(
    categories.filter((category) => category.muted).map((category) => category.id),
  );
  const muted = new Set(
    sources
      .filter((source) => source.muted || mutedCategories.has(source.categoryId))
      .map((source) => source.id),
  );
  return {
    categories:
      mutedCategories.size === 0 ? categories : categories.filter((category) => !category.muted),
    sources: muted.size === 0 ? sources : sources.filter((source) => !muted.has(source.id)),
    articles:
      muted.size === 0 ? articles : articles.filter((article) => !muted.has(article.sourceId)),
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
