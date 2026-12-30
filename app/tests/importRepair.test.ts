import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { Repository } from '../src/db/repository.ts';
import { silentSources } from '../src/domain/importReport.ts';
import type { Source } from '../src/domain/types.ts';
import { EMPTY_INFO } from '../src/feeds/fetcher.ts';
import { repairSources } from '../src/feeds/repair.ts';
import { appReducer } from '../src/state/appState.ts';
import { article, createState, DAY, NOW, sources } from './fixtures.ts';
import { memoryDb } from './nodeDb.ts';

const rdf = readFileSync(new URL('fixtures/rdf-1.0.xml', import.meta.url));
const broken: Source = {
  id: 'b',
  categoryId: 'ai',
  name: 'Kaputt',
  url: 'http://kaputt.example/alt.rss',
};
const page = '<link rel="alternate" type="application/rss+xml" href="/neu.rss">';

function deps(pages: Record<string, string | Buffer>, maxAgeMs = 3650 * DAY) {
  return {
    now: () => NOW,
    maxAgeMs,
    fetch: async (url: string) => {
      const body = pages[url];
      return body === undefined
        ? new Response('weg', { status: 404 })
        : new Response(typeof body === 'string' ? body : new Uint8Array(body));
    },
  };
}

describe('Quellen ohne News', () => {
  it('meldet nur abgerufene, importierte Quellen ohne Artikel', () => {
    const state = createState({
      sources: [...sources, broken, { ...broken, id: 'ungeladen' }],
      fetchInfo: { 'ai-1': EMPTY_INFO, b: { ...EMPTY_INFO, failures: 1, lastError: 'Fehler 404' } },
    });
    assert.deepEqual(silentSources(new Set(['ai-1', 'b', 'ungeladen']), state), [
      { source: broken, error: 'Fehler 404' },
    ]);
  });
});

describe('Adressen reparieren', () => {
  const site = { b: 'https://kaputt.example/' };

  it('nimmt zuerst dieselbe Adresse über HTTPS', async () => {
    const found = await repairSources(
      [broken],
      site,
      [broken],
      deps({ 'https://kaputt.example/alt.rss': rdf }),
    );
    assert.equal(found[0]?.source.url, 'https://kaputt.example/alt.rss');
  });

  it('findet den Feed über die Webseite und übernimmt ihn samt News', async () => {
    const found = await repairSources(
      [broken],
      site,
      [broken],
      deps({ 'https://kaputt.example/': page, 'https://kaputt.example/neu.rss': rdf }),
    );
    const repaired = found[0];
    assert.ok(repaired);
    assert.equal(repaired.source.url, 'https://kaputt.example/neu.rss');
    const next = appReducer(createState({ sources: [broken], articles: [] }), {
      type: 'sourceRepaired',
      ...repaired,
    });
    assert.equal(next.sources[0]?.url, repaired.source.url);
    assert.equal(next.articles.length, repaired.articles.length);
    assert.equal(next.fetchInfo['b']?.failures, 0);
  });

  it('lehnt verwaiste Feeds und schon vorhandene Adressen ab', async () => {
    const pages = { 'https://kaputt.example/': page, 'https://kaputt.example/neu.rss': rdf };
    assert.deepEqual(await repairSources([broken], site, [broken], deps(pages, 1)), []);
    const twin = { ...broken, id: 't', url: 'https://kaputt.example/neu.rss' };
    assert.deepEqual(await repairSources([broken], site, [broken, twin], deps(pages)), []);
  });

  it('vergibt eine gefundene Adresse nur einmal', async () => {
    const second = { ...broken, id: 'c', url: 'http://kaputt.example/zwei.rss' };
    const found = await repairSources(
      [broken, second],
      { ...site, c: 'https://kaputt.example/' },
      [broken, second],
      deps({ 'https://kaputt.example/': page, 'https://kaputt.example/neu.rss': rdf }),
    );
    assert.equal(found.length, 1);
  });
});

describe('Reparierte Quelle speichern', () => {
  it('übersteht Neuladen mit neuer Adresse, neuen und alten News', async () => {
    const repository = new Repository(memoryDb());
    await repository.open();
    const empty = await repository.load();
    const start = createState({ hasSuggestions: false });
    await repository.save(empty, start);
    const moved = { ...sources[0]!, url: 'https://modellwerk.example/neu' };
    const next = appReducer(start, {
      type: 'sourceRepaired',
      source: moved,
      articles: [article('neu')],
      info: EMPTY_INFO,
    });
    await repository.save(start, next);
    const loaded = await repository.load();
    assert.equal(loaded.sources[0]?.url, moved.url);
    assert.deepEqual(loaded.articles.map((entry) => entry.id).sort(), ['a', 'b', 'g', 'neu']);
  });
});
