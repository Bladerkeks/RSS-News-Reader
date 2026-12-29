import type { Category, Source } from './types.ts';
import { parseSourceUrl } from './sourceUrl.ts';

export interface ImportGroup {
  name: string;
  feeds: { name: string; url: string }[];
}

export interface ImportPlan {
  categories: Category[];
  sources: Source[];
  /** Ungültige Adressen, Reddit und Dubletten innerhalb der Datei */
  skipped: number;
}

/**
 * Macht aus gelesenen OPML-Gruppen neue Kategorien und Quellen mit frischen IDs.
 * Was es schon gibt, filtert anschließend `missingSuggestions` im Reducer.
 */
export function planImport(
  groups: readonly ImportGroup[],
  existing: readonly Source[],
  newId: () => string,
): ImportPlan {
  const categories: Category[] = [];
  const sources: Source[] = [];
  let skipped = 0;
  for (const group of groups) {
    const category: Category = { id: `category-${newId()}`, name: group.name };
    let used = false;
    for (const feed of group.feeds) {
      const parsed = parseSourceUrl(feed.url, [...existing, ...sources]);
      if (!parsed.ok) {
        skipped += 1;
        continue;
      }
      used = true;
      sources.push({
        id: `source-${newId()}`,
        categoryId: category.id,
        name: feed.name,
        url: parsed.url,
      });
    }
    if (used) categories.push(category);
  }
  return { categories, sources, skipped };
}
