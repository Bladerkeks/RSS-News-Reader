import { comparableUrl } from './sourceUrl.ts';
import type { Category, Source } from './types.ts';

interface Collection {
  categories: Category[];
  sources: Source[];
}

/**
 * Ermittelt, welche Vorschläge fehlen. Vorhandenes bleibt unberührt:
 * umbenannte Kategorien, verschobene Quellen und selbst angelegte gleichen Namens.
 */
export function missingSuggestions(current: Collection, suggested: Collection): Collection {
  const urls = new Set(current.sources.map((source) => comparableUrl(source.url)));
  const ids = new Set(current.sources.map((source) => source.id));
  const targets = new Map<string, string>();
  const categories: Category[] = [];
  for (const category of suggested.categories) {
    const existing =
      current.categories.find((entry) => entry.id === category.id) ??
      current.categories.find((entry) => entry.name.toLowerCase() === category.name.toLowerCase());
    if (!existing) categories.push(category);
    targets.set(category.id, existing?.id ?? category.id);
  }
  const sources = suggested.sources
    .filter((source) => !ids.has(source.id) && !urls.has(comparableUrl(source.url)))
    .map((source) => ({
      ...source,
      categoryId: targets.get(source.categoryId) ?? source.categoryId,
    }));
  const used = new Set(sources.map((source) => source.categoryId));
  return { categories: categories.filter((category) => used.has(category.id)), sources };
}
