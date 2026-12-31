import type { Category, Source } from './types.ts';
import { parseSourceUrl } from './sourceUrl.ts';

export interface ImportGroup {
  name: string;
  feeds: { name: string; url: string; siteUrl?: string }[];
}

export interface ImportPlan {
  categories: Category[];
  sources: Source[];
  /** Webseite je neuer Quellen-ID, soweit die Datei eine nennt */
  siteUrls: Record<string, string>;
  /** Feeds, die es schon gibt oder die doppelt in der Datei stehen */
  duplicates: number;
  /** Ungültige Adressen und Reddit */
  skipped: number;
}

/** Mehr Quellen kann die App nicht sinnvoll abrufen. */
export const MAX_IMPORT_FEEDS = 1_000;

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
  const siteUrls: Record<string, string> = {};
  let duplicates = 0;
  let skipped = 0;
  for (const group of groups) {
    const category: Category = { id: `category-${newId()}`, name: group.name };
    let used = false;
    for (const feed of group.feeds) {
      if (sources.length >= MAX_IMPORT_FEEDS) {
        skipped += 1;
        continue;
      }
      const parsed = parseSourceUrl(feed.url, [...existing, ...sources]);
      if (!parsed.ok) {
        if (parsed.reason === 'duplicate') duplicates += 1;
        else skipped += 1;
        continue;
      }
      used = true;
      const id = `source-${newId()}`;
      if (feed.siteUrl) siteUrls[id] = feed.siteUrl;
      sources.push({
        id,
        categoryId: category.id,
        name: feed.name,
        url: parsed.url,
      });
    }
    if (used) categories.push(category);
  }
  return { categories, sources, siteUrls, duplicates, skipped };
}
