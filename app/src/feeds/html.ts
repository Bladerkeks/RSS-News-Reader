const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  euro: '€',
  copy: '©',
  reg: '®',
  middot: '·',
  bull: '•',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  aacute: 'á',
  ccedil: 'ç',
  shy: '',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]*);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const code =
        entity[1] === 'x' || entity[1] === 'X'
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return NAMED_ENTITIES[entity] ?? match;
  });
}

const PLACEHOLDER = /^(none|null|undefined|n\/a|nan|-)$/i;

/** Zusätze von Blog-Software, die den Anriss nur verlängern, ohne etwas zu sagen. */
const BOILERPLATE = [
  /The post .{0,300}? appeared first on .{0,200}?\.?\s*$/i,
  /Der Beitrag .{0,300}? erschien zuerst auf .{0,200}?\.?\s*$/i,
  /Der Beitrag .{0,300}? ist zuerst auf .{0,200}? erschienen\.?\s*$/i,
];

const MAX_HTML_LENGTH = 30_000;

/**
 * Macht aus HTML reinen Fließtext: ohne Tags, Bilder, Skripte und Formatierung.
 * Absätze werden zu Leerzeichen, damit der Anriss als ein Block erscheint.
 */
export function htmlToText(html: string): string {
  // Die Muster unten brauchen bei kaputtem HTML quadratisch Zeit; angezeigt wird nur der Anfang.
  let text = html
    .slice(0, MAX_HTML_LENGTH)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|figure|iframe|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/blockquote)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '');
  text = decodeEntities(text);
  // Zeichenketten wie „&lt;p&gt;“ aus doppelt maskiertem HTML sind nach dem ersten Schritt Tags.
  if (/<\/?[a-z][^>]*>/i.test(text)) text = decodeEntities(text.replace(/<[^>]*>/g, ' '));
  // Reste kaputter CDATA-Abschnitte
  text = text
    .replace(/<!\[CDATA\[|\]\]>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const pattern of BOILERPLATE) text = text.replace(pattern, '').trim();
  // Manche Systeme schreiben ihren leeren Wert aus: „None“, „null“ ...
  return PLACEHOLDER.test(text) ? '' : text;
}

/** Kürzt an einer Wortgrenze. */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–]+$/, '')}…`;
}
