const ABSOLUTE = /^([a-z][a-z\d+.-]*):/i;
const HTTP_URL = /^(https?:)\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i;

/**
 * Löst eine möglicherweise relative Adresse gegen die Adresse des Dokuments auf.
 * React Native bringt keine vollständige URL-Klasse mit, deshalb hier von Hand.
 * Gibt null zurück, wenn das Ergebnis keine http(s)-Adresse ist.
 */
export function resolveUrl(reference: string, base: string): string | null {
  const ref = reference.trim();
  if (ref === '') return null;
  const absolute = ABSOLUTE.exec(ref);
  if (absolute) return /^https?$/i.test(absolute[1] ?? '') ? ref : null;
  const parts = HTTP_URL.exec(base);
  if (!parts) return null;
  const [, protocol = 'https:', host = '', path = ''] = parts;
  if (ref.startsWith('//')) return `${protocol}${ref}`;
  if (ref.startsWith('/')) return `${protocol}//${host}${normalizePath(ref)}`;
  if (ref.startsWith('?')) return `${protocol}//${host}${path}${ref}`;
  const directory = path.slice(0, path.lastIndexOf('/') + 1) || '/';
  return `${protocol}//${host}${normalizePath(directory + ref)}`;
}

/** Entfernt „.“ und „..“ aus dem Pfad, Suchteil und Fragment bleiben unberührt. */
function normalizePath(pathAndRest: string): string {
  const cut = pathAndRest.search(/[?#]/);
  const path = cut === -1 ? pathAndRest : pathAndRest.slice(0, cut);
  const rest = cut === -1 ? '' : pathAndRest.slice(cut);
  const segments: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '..') segments.pop();
    else if (segment !== '.') segments.push(segment);
  }
  const joined = segments.join('/');
  return (joined.startsWith('/') ? joined : `/${joined}`) + rest;
}

/** Schema und Host, etwa „https://www.heise.de“; null bei ungültiger Adresse. */
export function originOf(url: string): string | null {
  const parts = HTTP_URL.exec(url);
  return parts ? `${parts[1]}//${parts[2]}` : null;
}
