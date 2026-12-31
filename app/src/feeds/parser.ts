import { XMLParser } from 'fast-xml-parser';
import type { Article } from '../domain/types.ts';
import { parseFeedDate } from './date.ts';
import { htmlToText, truncate } from './html.ts';
import { resolveUrl } from './url.ts';

export const SUMMARY_MAX_LENGTH = 1200;
const FUTURE_TOLERANCE_MS = 3_600_000;
export const MAX_ARTICLES_PER_FEED = 300;
/** So viele Einträge werden höchstens angesehen, um die neuesten zu finden. */
const MAX_ITEMS_READ = 1_000;

export class FeedParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedParseError';
  }
}

export interface ParsedFeed {
  title: string | null;
  articles: Article[];
}

export interface ParseOptions {
  sourceId: string;
  /** Adresse des Feeds, gegen die relative Links aufgelöst werden */
  baseUrl: string;
  /** Ersatz für fehlende oder kaputte Datumsangaben; zugleich die obere Grenze */
  now: number;
}

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  isArray: (name) => ['item', 'entry', 'link'].includes(name),
});

/** Liest RSS 2.0, Atom und RDF (RSS 1.0) in einheitliche Artikel. */
export function parseFeed(xml: string, options: ParseOptions): ParsedFeed {
  let root: Node;
  try {
    root = parser.parse(xml) as Node;
  } catch (error) {
    throw new FeedParseError(`Kein gültiges XML: ${(error as Error).message}`);
  }

  const rss = asNode(root['rss']);
  const atom = asNode(root['feed']);
  const rdf = asNode(root['RDF']);
  const channel = asNode(rss?.['channel']) ?? asNode(rdf?.['channel']);
  const container = atom ?? channel;
  if (!container) throw new FeedParseError('Weder RSS, Atom noch RDF');

  // In RDF stehen die Einträge neben dem Kanal, in RSS und Atom darin.
  const rawItems = (atom ? atom['entry'] : (channel?.['item'] ?? rdf?.['item'])) ?? [];
  const items = (Array.isArray(rawItems) ? rawItems : [rawItems])
    .map(asNode)
    .filter((item): item is Node => item !== null)
    .slice(0, MAX_ITEMS_READ);

  const articles: Article[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const article = parseItem(item, options, Boolean(atom));
    if (article && !seen.has(article.id)) {
      seen.add(article.id);
      articles.push(article);
    }
  }
  const title = textOf(container['title']);
  const newest =
    articles.length > MAX_ARTICLES_PER_FEED
      ? articles.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, MAX_ARTICLES_PER_FEED)
      : articles;
  return { title: title ? htmlToText(title) : null, articles: newest };
}

function parseItem(item: Node, options: ParseOptions, isAtom: boolean): Article | null {
  const title = htmlToText(textOf(item['title']));
  const link = linkOf(item, options.baseUrl, isAtom);
  const guid = textOf(item['guid']) || textOf(item['id']);
  const description = htmlToText(
    textOf(item['description']) || textOf(item['summary']) || textOf(item['subtitle']),
  );
  const content = htmlToText(textOf(item['encoded']) || textOf(item['content']));
  // Manche Feeds liefern nur im Volltext etwas Brauchbares, andere nur eine Zeile als Anriss.
  const summary = truncate(
    description.length >= 40 || !content ? description : content,
    SUMMARY_MAX_LENGTH,
  );

  const key = guid || link || title;
  if (!key || (!title && !summary)) return null;

  return {
    id: `${options.sourceId}:${key}`,
    sourceId: options.sourceId,
    title: truncate(title, 300) || truncate(summary, 80),
    summary: summary === title ? '' : summary,
    url: link ?? options.baseUrl,
    publishedAt: publishedAtOf(item, options.now),
  };
}

function publishedAtOf(item: Node, now: number): number {
  for (const field of ['pubDate', 'published', 'date', 'updated', 'created', 'issued']) {
    const parsed = parseFeedDate(textOf(item[field]));
    if (parsed !== null) return parsed > now + FUTURE_TOLERANCE_MS ? now : Math.min(parsed, now);
  }
  return now;
}

function linkOf(item: Node, baseUrl: string, isAtom: boolean): string | null {
  const links = Array.isArray(item['link']) ? item['link'] : [item['link']];
  const candidates: { href: string; rel: string }[] = [];
  for (const link of links) {
    const node = asNode(link);
    if (node) {
      const href = String(node['@_href'] ?? '').trim() || textOf(node);
      if (href) candidates.push({ href, rel: String(node['@_rel'] ?? 'alternate') });
    } else if (typeof link === 'string' && link.trim()) {
      candidates.push({ href: link.trim(), rel: 'alternate' });
    }
  }
  const preferred = candidates.find((candidate) => candidate.rel === 'alternate') ?? candidates[0];
  const fromGuid = !isAtom ? textOf(item['guid']) : '';
  const raw = preferred?.href ?? (/^https?:\/\//i.test(fromGuid) ? fromGuid : '');
  return raw ? resolveUrl(raw, baseUrl) : null;
}

/** Text eines Elements, egal ob es Attribute trägt oder nicht. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return textOf(value[0]);
  const node = asNode(value);
  return node ? textOf(node['#text']) : '';
}

function asNode(value: unknown): Node | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Node)
    : null;
}
