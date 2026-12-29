import type { PreferenceModel } from './preferences.ts';
import { rankForYou } from './ranking.ts';
import type { Article, Category, SortMode, Source } from './types.ts';

export interface SortContext {
  sources: ReadonlyMap<string, Source>;
  categories: readonly Category[];
  /** null, solange noch zu wenig Bewertungen vorliegen */
  model: PreferenceModel | null;
  now: number;
}

const byNewest = (a: Article, b: Article) => b.publishedAt - a.publishedAt;

export function sortArticles(
  articles: readonly Article[],
  mode: SortMode,
  context: SortContext,
): Article[] {
  const { sources, categories, model, now } = context;
  const sorted = [...articles];
  switch (mode) {
    case 'forYou':
      return model ? rankForYou(sorted, sources, model, now) : sorted.sort(byNewest);
    case 'newest':
      return sorted.sort(byNewest);
    case 'oldest':
      return sorted.sort((a, b) => a.publishedAt - b.publishedAt);
    case 'topic': {
      const order = new Map(categories.map((category, index) => [category.id, index]));
      const position = (article: Article) =>
        order.get(sources.get(article.sourceId)?.categoryId ?? '') ?? categories.length;
      return sorted.sort((a, b) => position(a) - position(b) || byNewest(a, b));
    }
    case 'source': {
      const name = (article: Article) => sources.get(article.sourceId)?.name ?? '';
      return sorted.sort((a, b) => name(a).localeCompare(name(b), 'de') || byNewest(a, b));
    }
  }
}
