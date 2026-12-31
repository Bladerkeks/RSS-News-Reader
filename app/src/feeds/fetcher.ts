import { addDuration } from '../domain/fetchStats.ts';
import type { Article, Source, SourceFetchInfo } from '../domain/types.ts';
import { decodeBody } from './charset.ts';
import { FeedParseError, parseFeed } from './parser.ts';

export const FETCH_TIMEOUT_MS = 15_000;
/** Wer wiederholt gescheitert ist, darf das Aktualisieren nicht mehr lange aufhalten. */
export const BROKEN_TIMEOUT_MS = 3_000;
/** Ab so vielen Fehlern in Folge gilt eine Quelle als defekt. */
export const BROKEN_AFTER_FAILURES = 3;
export const MAX_FEED_BYTES = 5_000_000;
export const DEFAULT_CONCURRENCY = 16;
const ACCEPT =
  'application/rss+xml, application/atom+xml, application/rdf+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5';

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export interface FetchDeps {
  fetch: FetchFn;
  now: () => number;
  timeoutMs?: number;
}

export const EMPTY_INFO: SourceFetchInfo = {
  etag: null,
  lastModified: null,
  lastSuccessAt: null,
  failures: 0,
  lastError: null,
};

export type FeedOutcome =
  | { kind: 'ok'; articles: Article[]; title: string | null; info: SourceFetchInfo }
  | { kind: 'notModified'; info: SourceFetchInfo }
  | { kind: 'error'; message: string; info: SourceFetchInfo };

/** Fehler mit einer Meldung, die der Nutzer lesen darf. */
export class FetchError extends Error {}

/**
 * Holt einen Feed schonend: bedingt per ETag und Last-Modified, mit Zeitlimit und
 * Größengrenze. Wirft nie; jeder Fehler wird zum Ergebnis, damit andere Feeds weiterlaufen.
 */
export async function fetchFeed(
  source: Source,
  previous: SourceFetchInfo | undefined,
  deps: FetchDeps,
): Promise<FeedOutcome> {
  const info = previous ?? EMPTY_INFO;
  const now = deps.now();
  const timed = () => addDuration(info.durations, deps.now() - now);
  try {
    const headers: Record<string, string> = { Accept: ACCEPT };
    if (info.etag) headers['If-None-Match'] = info.etag;
    if (info.lastModified) headers['If-Modified-Since'] = info.lastModified;

    const response = await fetchWithTimeout(source.url, { headers }, deps);
    if (response.status === 304) {
      return {
        kind: 'notModified',
        info: { ...info, lastSuccessAt: now, failures: 0, lastError: null, durations: timed() },
      };
    }
    if (!response.ok) throw new FetchError(`Server antwortet mit Fehler ${response.status}`);

    const xml = await readText(response);
    const durations = timed();
    const parsed = parseFeed(xml, { sourceId: source.id, baseUrl: source.url, now });
    return {
      kind: 'ok',
      articles: parsed.articles,
      title: parsed.title,
      info: {
        etag: response.headers.get('ETag'),
        lastModified: response.headers.get('Last-Modified'),
        lastSuccessAt: now,
        failures: 0,
        lastError: null,
        durations,
      },
    };
  } catch (error) {
    const message = describeError(error);
    return {
      kind: 'error',
      message,
      info: { ...info, failures: info.failures + 1, lastError: message, durations: timed() },
    };
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  deps: Pick<FetchDeps, 'fetch' | 'timeoutMs'>,
): Promise<Response> {
  const response = await request(url, init, deps);
  if (response.ok || response.status === 304 || !url.startsWith('http://')) return response;
  // Manche Server (etwa FeedBlitz) weisen http ab; alte OPML-Dateien enthalten es noch oft.
  try {
    const secure = await request(`https://${url.slice(7)}`, init, deps);
    return secure.ok || secure.status === 304 ? secure : response;
  } catch {
    return response;
  }
}

async function request(
  url: string,
  init: RequestInit,
  deps: Pick<FetchDeps, 'fetch' | 'timeoutMs'>,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? FETCH_TIMEOUT_MS);
  try {
    return await deps.fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Liest den Text mit Zeichensatzerkennung und bricht bei zu großen Antworten ab. */
export async function readText(response: Response, timeoutMs = FETCH_TIMEOUT_MS): Promise<string> {
  const declared = Number(response.headers.get('Content-Length'));
  if (declared > MAX_FEED_BYTES) throw new FetchError('Antwort ist zu groß');
  const bytes = new Uint8Array(await withTimeout(response.arrayBuffer(), timeoutMs));
  if (bytes.length > MAX_FEED_BYTES) throw new FetchError('Antwort ist zu groß');
  return decodeBody(bytes, response.headers.get('Content-Type'));
}

/** Das Zeitlimit von fetch endet mit den Kopfzeilen; auch der Inhalt darf nicht hängen. */
async function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error('Zeitüberschreitung');
      error.name = 'AbortError';
      reject(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}

function describeError(error: unknown): string {
  if (error instanceof FetchError || error instanceof FeedParseError) return error.message;
  if (error instanceof Error && error.name === 'AbortError') return 'Zeitüberschreitung';
  return 'Keine Verbindung zum Server';
}
