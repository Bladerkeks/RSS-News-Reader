import { decodeEntities } from './html.ts';
import { fetchWithTimeout, readText } from './fetcher.ts';
import type { FetchDeps } from './fetcher.ts';
import { parseFeed } from './parser.ts';
import { originOf, resolveUrl } from './url.ts';

const FEED_TYPES = /^application\/(rss|atom|rdf)\+xml$|^(application|text)\/xml$/i;
const COMMON_PATHS = [
  '/feed',
  '/feed/',
  '/rss',
  '/rss.xml',
  '/feed.xml',
  '/atom.xml',
  '/index.xml',
];

export interface FeedCandidate {
  url: string;
  title: string | null;
}

function attributes(tag: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const match of tag.matchAll(/([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
    result[(match[1] ?? '').toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return result;
}

/** Feed-Adressen aus `<link rel="alternate" type="application/rss+xml">` im Kopf einer Seite. */
export function findFeedLinks(html: string, pageUrl: string): FeedCandidate[] {
  const found: FeedCandidate[] = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attributes(tag);
    const isAlternate = (attrs['rel'] ?? '').toLowerCase().split(/\s+/).includes('alternate');
    const type = (attrs['type'] ?? '').split(';')[0]?.trim() ?? '';
    const url = attrs['href'] ? resolveUrl(attrs['href'], pageUrl) : null;
    if (isAlternate && FEED_TYPES.test(type) && url && !found.some((entry) => entry.url === url)) {
      found.push({ url, title: attrs['title'] || null });
    }
  }
  return found;
}

function asFeed(text: string, url: string, now: number): FeedCandidate | null {
  try {
    return { url, title: parseFeed(text, { sourceId: 'probe', baseUrl: url, now }).title };
  } catch {
    return null;
  }
}

async function tryGet(url: string, deps: FetchDeps): Promise<string | null> {
  try {
    const response = await fetchWithTimeout(url, { headers: { Accept: '*/*' } }, deps);
    return response.ok ? await readText(response) : null;
  } catch {
    return null;
  }
}

/**
 * Findet zu einer Eingabe den Feed: Ist es schon einer, bleibt es dabei. Bei einer
 * Webseite zählen die angegebenen Feed-Links, danach übliche Pfade wie /feed.
 * Gibt null zurück, wenn nichts Lesbares gefunden wurde.
 */
export async function discoverFeed(
  pageUrl: string,
  deps: FetchDeps,
): Promise<FeedCandidate | null> {
  const body = await tryGet(pageUrl, deps);
  if (body === null) return null;
  const direct = asFeed(body, pageUrl, deps.now());
  if (direct) return direct;

  const candidates = findFeedLinks(body, pageUrl).map((entry) => entry.url);
  const origin = originOf(pageUrl);
  if (origin) candidates.push(...COMMON_PATHS.map((path) => origin + path));
  for (const url of [...new Set(candidates)]) {
    const text = await tryGet(url, deps);
    const feed = text === null ? null : asFeed(text, url, deps.now());
    if (feed) return feed;
  }
  return null;
}
