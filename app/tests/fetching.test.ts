import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { Source, SourceFetchInfo } from '../src/domain/types.ts';
import { discoverFeed } from '../src/feeds/discover.ts';
import { EMPTY_INFO, fetchFeed, MAX_FEED_BYTES } from '../src/feeds/fetcher.ts';
import type { FetchDeps, FetchFn } from '../src/feeds/fetcher.ts';
import { refreshSources } from '../src/feeds/refresh.ts';
import { NOW } from './fixtures.ts';

const file = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url));
const source = (id: string, url = `https://${id}.example/feed.xml`): Source => ({
  id,
  categoryId: 'c',
  name: id,
  url,
});

type Reply = Response | Error | (() => Promise<Response>);
const xml = (name: string, headers: Record<string, string> = {}) =>
  new Response(file(name), { headers: { 'Content-Type': 'application/rss+xml', ...headers } });

function deps(
  replies: Record<string, Reply>,
  calls: { url: string; init?: RequestInit }[] = [],
): FetchDeps {
  const fetch: FetchFn = async (url, init) => {
    calls.push({ url, init });
    const reply = replies[url];
    if (reply === undefined) return new Response('nicht da', { status: 404 });
    if (reply instanceof Error) throw reply;
    return typeof reply === 'function' ? reply() : reply.clone();
  };
  return { fetch, now: () => NOW, timeoutMs: 50 };
}

describe('Abruf eines Feeds', () => {
  it('versucht https, wenn der Server http abweist', async () => {
    const outcome = await fetchFeed(
      source('heise', 'http://heise.example/feed.xml'),
      undefined,
      deps({
        'http://heise.example/feed.xml': new Response('verboten', { status: 403 }),
        'https://heise.example/feed.xml': xml('heise-rss.xml'),
      }),
    );
    assert.equal(outcome.kind, 'ok');
  });

  it('meldet den Fehler von http, wenn auch https nicht geht', async () => {
    const outcome = await fetchFeed(
      source('heise', 'http://heise.example/feed.xml'),
      undefined,
      deps({
        'http://heise.example/feed.xml': new Response('verboten', { status: 403 }),
        'https://heise.example/feed.xml': new Error('kein TLS'),
      }),
    );
    assert.equal(outcome.kind === 'error' && outcome.message, 'Server antwortet mit Fehler 403');
  });

  it('liest Artikel und merkt sich ETag und Last-Modified', async () => {
    const outcome = await fetchFeed(
      source('heise'),
      undefined,
      deps({
        'https://heise.example/feed.xml': xml('heise-rss.xml', {
          ETag: '"v1"',
          'Last-Modified': 'Tue, 29 Dec 2026 07:00:00 GMT',
        }),
      }),
    );
    assert.equal(outcome.kind, 'ok');
    if (outcome.kind !== 'ok') return;
    assert.equal(outcome.articles.length, 3);
    assert.deepEqual(outcome.info, {
      etag: '"v1"',
      lastModified: 'Tue, 29 Dec 2026 07:00:00 GMT',
      lastSuccessAt: NOW,
      failures: 0,
      lastError: null,
      durations: [0],
    });
  });

  it('schickt die gemerkten Validatoren mit und akzeptiert 304', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const known: SourceFetchInfo = {
      ...EMPTY_INFO,
      etag: '"v1"',
      lastModified: 'gestern',
      failures: 2,
    };
    const outcome = await fetchFeed(
      source('heise'),
      known,
      deps({ 'https://heise.example/feed.xml': new Response(null, { status: 304 }) }, calls),
    );
    const headers = calls[0]?.init?.headers as Record<string, string>;
    assert.equal(headers['If-None-Match'], '"v1"');
    assert.equal(headers['If-Modified-Since'], 'gestern');
    assert.equal(outcome.kind, 'notModified');
    assert.equal(outcome.info.etag, '"v1"');
    assert.equal(outcome.info.failures, 0);
  });

  it('meldet HTTP-Fehler, Netzfehler und Nicht-Feeds mit lesbarer Meldung und zählt mit', async () => {
    const known = { ...EMPTY_INFO, etag: '"v1"', failures: 1 };
    const cases: [Reply, string][] = [
      [new Response('weg', { status: 404 }), 'Server antwortet mit Fehler 404'],
      [new Error('Network request failed'), 'Keine Verbindung zum Server'],
      [new Response('<html><body>Hallo</body></html>'), 'Weder RSS, Atom noch RDF'],
    ];
    for (const [reply, message] of cases) {
      const outcome = await fetchFeed(
        source('x'),
        known,
        deps({ 'https://x.example/feed.xml': reply }),
      );
      assert.equal(outcome.kind, 'error');
      assert.equal(outcome.info.lastError, message);
      assert.equal(outcome.info.failures, 2);
      assert.equal(outcome.info.etag, '"v1"', 'Validatoren bleiben für den nächsten Versuch');
    }
  });

  it('bricht nach dem Zeitlimit ab', async () => {
    const hanging: Reply = () => new Promise<Response>(() => undefined);
    const slow: FetchFn = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('abgebrochen'), { name: 'AbortError' })),
        );
        void hanging;
      });
    const outcome = await fetchFeed(source('x'), undefined, {
      fetch: slow,
      now: () => NOW,
      timeoutMs: 20,
    });
    assert.equal(outcome.kind === 'error' && outcome.message, 'Zeitüberschreitung');
  });

  it('lehnt zu große Antworten ab', async () => {
    const big = new Response('x', { headers: { 'Content-Length': String(MAX_FEED_BYTES + 1) } });
    const outcome = await fetchFeed(
      source('x'),
      undefined,
      deps({ 'https://x.example/feed.xml': big }),
    );
    assert.equal(outcome.kind === 'error' && outcome.message, 'Antwort ist zu groß');
  });
});

describe('Aktualisierung mehrerer Quellen', () => {
  it('lässt einen defekten Feed die anderen nicht aufhalten', async () => {
    const summary = await refreshSources(
      [source('a'), source('kaputt'), source('b'), source('netz')],
      {},
      deps({
        'https://a.example/feed.xml': xml('heise-rss.xml'),
        'https://kaputt.example/feed.xml': new Response('Müll'),
        'https://b.example/feed.xml': xml('rdf-1.0.xml'),
        'https://netz.example/feed.xml': new Error('offline'),
      }),
    );
    assert.deepEqual(
      summary.outcomes.map((entry) => entry.outcome.kind),
      ['ok', 'error', 'ok', 'error'],
    );
    assert.equal(summary.articles.length, 5);
    assert.deepEqual(
      summary.failedSources.map((entry) => entry.id),
      ['kaputt', 'netz'],
    );
  });

  it('ruft höchstens so viele Quellen gleichzeitig ab wie erlaubt', async () => {
    let running = 0;
    let peak = 0;
    const fetch: FetchFn = async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return xml('rdf-1.0.xml');
    };
    const sources = Array.from({ length: 10 }, (_, index) => source(`s${index}`));
    const summary = await refreshSources(sources, {}, { fetch, now: () => NOW }, 3);
    assert.equal(peak, 3);
    assert.equal(summary.outcomes.length, 10);
    assert.deepEqual(
      summary.outcomes.map((entry) => entry.source.id),
      sources.map((entry) => entry.id),
      'Reihenfolge bleibt erhalten',
    );
  });

  it('kommt mit keiner Quelle zurecht', async () => {
    const summary = await refreshSources([], {}, deps({}));
    assert.deepEqual(summary, { outcomes: [], articles: [], failedSources: [] });
  });
});

describe('Feed zu einer Webseite finden', () => {
  const html = (name: string) =>
    new Response(file(name), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

  it('nimmt einen Feed, wenn die Adresse schon einer ist', async () => {
    const found = await discoverFeed(
      'https://a.example/feed.xml',
      deps({ 'https://a.example/feed.xml': xml('rdf-1.0.xml') }),
    );
    assert.deepEqual(found, { url: 'https://a.example/feed.xml', title: 'RDF-Beispiel' });
  });

  it('folgt dem link-Element der Webseite', async () => {
    const found = await discoverFeed(
      'https://example.test/',
      deps({
        'https://example.test/': html('website.html'),
        'https://example.test/feeds/news.xml': xml('computerbase-atom.xml'),
      }),
    );
    assert.equal(found?.url, 'https://example.test/feeds/news.xml');
    assert.equal(found?.title, 'ComputerBase');
  });

  it('probiert übliche Pfade, wenn die Seite nichts angibt', async () => {
    const found = await discoverFeed(
      'https://ohne.example/blog',
      deps({
        'https://ohne.example/blog': new Response('<html><head></head></html>'),
        'https://ohne.example/feed': xml('rdf-1.0.xml'),
      }),
    );
    assert.equal(found?.url, 'https://ohne.example/feed');
  });

  it('gibt null zurück, wenn nichts zu finden ist oder die Seite fehlt', async () => {
    assert.equal(
      await discoverFeed(
        'https://leer.example/',
        deps({ 'https://leer.example/': new Response('<html></html>') }),
      ),
      null,
    );
    assert.equal(
      await discoverFeed('https://weg.example/', deps({ 'https://weg.example/': new Error('x') })),
      null,
    );
  });
});
