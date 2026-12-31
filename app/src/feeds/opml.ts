import { XMLParser } from 'fast-xml-parser';
import type { Category, Source } from '../domain/types.ts';

export const DEFAULT_IMPORT_CATEGORY = 'Importiert';

export interface OpmlFeed {
  name: string;
  url: string;
  /** Adresse der zugehörigen Webseite (`htmlUrl`), falls die Datei eine nennt. */
  siteUrl?: string;
}

export interface OpmlGroup {
  name: string;
  feeds: OpmlFeed[];
}

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseAttributeValue: false,
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => name === 'outline',
});

export const MAX_NAME_LENGTH = 120;

/** Ohne Steuerzeichen (in XML verboten) und Umbrüche, in vernünftiger Länge. */
function cleanName(value: unknown): string {
  return String(value ?? '')
    .replace(/[\t\n\r]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F\uFFFE\uFFFF]/g, '')
    .trim()
    .slice(0, MAX_NAME_LENGTH);
}

export class OpmlError extends Error {}

/**
 * Liest eine OPML-Datei. Gruppen (Outlines mit Unterelementen) werden zu Kategorien,
 * lose Feeds landen in „Importiert“. Tiefer verschachtelte Gruppen werden eingeebnet.
 */
export function parseOpml(xml: string): OpmlGroup[] {
  let root: Node;
  try {
    root = parser.parse(xml) as Node;
  } catch {
    throw new OpmlError('Die Datei ist kein gültiges XML');
  }
  const body = (root['opml'] as Node | undefined)?.['body'] as Node | undefined;
  if (!body) throw new OpmlError('Die Datei ist keine OPML-Datei');

  const groups: OpmlGroup[] = [];
  const loose: OpmlFeed[] = [];
  const walk = (outlines: unknown, groupName: string | null) => {
    for (const outline of Array.isArray(outlines) ? outlines : []) {
      const node = outline as Node;
      const url = String(node['@_xmlUrl'] ?? node['@_xmlurl'] ?? '').trim();
      const name = cleanName(node['@_title']) || cleanName(node['@_text']);
      if (url) {
        const siteUrl = String(node['@_htmlUrl'] ?? node['@_htmlurl'] ?? '').trim();
        const feed: OpmlFeed = { name: name || url, url, ...(siteUrl && { siteUrl }) };
        if (groupName === null) loose.push(feed);
        else groupFor(groups, groupName).feeds.push(feed);
      }
      if (node['outline']) walk(node['outline'], name || groupName || DEFAULT_IMPORT_CATEGORY);
    }
  };
  walk(body['outline'], null);
  if (loose.length > 0) groupFor(groups, DEFAULT_IMPORT_CATEGORY).feeds.push(...loose);
  return groups.filter((group) => group.feeds.length > 0);
}

function groupFor(groups: OpmlGroup[], name: string): OpmlGroup {
  let group = groups.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
  if (!group) {
    group = { name, feeds: [] };
    groups.push(group);
  }
  return group;
}

const escapeXml = (text: string) =>
  text
    .replace(/[\t\n\r]+/g, ' ')
    .replace(/[\u0000-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function exportOpml(
  categories: readonly Category[],
  sources: readonly Source[],
  now: number,
): string {
  const groups = categories
    .map((category) => {
      const feeds = sources
        .filter((source) => source.categoryId === category.id)
        .map(
          (source) =>
            `      <outline type="rss" text="${escapeXml(source.name)}" title="${escapeXml(source.name)}" xmlUrl="${escapeXml(source.url)}"/>`,
        );
      return feeds.length === 0
        ? `    <outline text="${escapeXml(category.name)}" title="${escapeXml(category.name)}"/>`
        : `    <outline text="${escapeXml(category.name)}" title="${escapeXml(category.name)}">\n${feeds.join('\n')}\n    </outline>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>RSS News Reader</title>
    <dateCreated>${new Date(now).toUTCString()}</dateCreated>
  </head>
  <body>
${groups}
  </body>
</opml>
`;
}
