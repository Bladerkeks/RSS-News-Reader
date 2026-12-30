import { comparableUrl } from '../domain/sourceUrl.ts';
import type { Article, Source, SourceFetchInfo } from '../domain/types.ts';
import { discoverFeed } from './discover.ts';
import { DEFAULT_CONCURRENCY, fetchFeed } from './fetcher.ts';
import type { FetchDeps } from './fetcher.ts';
import { originOf } from './url.ts';

export interface RepairedSource {
  source: Source;
  articles: Article[];
  info: SourceFetchInfo;
}

export interface RepairDeps extends FetchDeps {
  /** Ältere Artikel zählen nicht: ein verwaister Feed ist keine Reparatur. */
  maxAgeMs: number;
}

async function tryAddress(
  source: Source,
  url: string,
  others: ReadonlySet<string>,
  deps: RepairDeps,
): Promise<RepairedSource | null> {
  if (url === source.url || others.has(comparableUrl(url))) return null;
  const moved = { ...source, url };
  const outcome = await fetchFeed(moved, undefined, deps);
  if (outcome.kind !== 'ok') return null;
  const articles = outcome.articles.filter(
    (article) => deps.now() - article.publishedAt < deps.maxAgeMs,
  );
  return articles.length > 0 ? { source: moved, articles, info: outcome.info } : null;
}

/**
 * Sucht zu einer Quelle ohne News eine funktionierende Adresse: erst dieselbe über HTTPS,
 * dann der Feed, den die Webseite selbst angibt.
 */
async function repairSource(
  source: Source,
  siteUrl: string | undefined,
  others: ReadonlySet<string>,
  deps: RepairDeps,
): Promise<RepairedSource | null> {
  if (source.url.startsWith('http://')) {
    const secure = await tryAddress(source, `https://${source.url.slice(7)}`, others, deps);
    if (secure) return secure;
  }
  const page = siteUrl ?? originOf(source.url);
  const found = page ? await discoverFeed(page, deps) : null;
  return found ? tryAddress(source, found.url, others, deps) : null;
}

/** `existing` sind alle Quellen der App, damit keine Adresse doppelt entsteht. */
export async function repairSources(
  broken: readonly Source[],
  siteUrls: Readonly<Record<string, string>>,
  existing: readonly Source[],
  deps: RepairDeps,
): Promise<RepairedSource[]> {
  const repaired: RepairedSource[] = [];
  const taken = new Map(existing.map((source) => [source.id, comparableUrl(source.url)]));
  let next = 0;
  const worker = async () => {
    while (next < broken.length) {
      const source = broken[next++];
      if (!source) continue;
      const others = () =>
        new Set([...taken].filter(([id]) => id !== source.id).map(([, url]) => url));
      const result = await repairSource(source, siteUrls[source.id], others(), deps);
      // Zwei Quellen derselben Webseite können gleichzeitig dieselbe Adresse finden.
      if (!result || others().has(comparableUrl(result.source.url))) continue;
      taken.set(source.id, comparableUrl(result.source.url));
      repaired.push(result);
    }
  };
  await Promise.all(Array.from({ length: Math.min(DEFAULT_CONCURRENCY, broken.length) }, worker));
  return repaired;
}
