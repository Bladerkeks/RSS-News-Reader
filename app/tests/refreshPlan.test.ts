import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { planRefresh } from '../src/app/refreshPlan.ts';
import type { RefreshEnvironment } from '../src/app/refreshPlan.ts';
import type { Network } from '../src/domain/types.ts';
import { appReducer } from '../src/state/appState.ts';
import { createState, HOUR, NOW } from './fixtures.ts';

const rdf = readFileSync(new URL('fixtures/rdf-1.0.xml', import.meta.url));

function env(network: Network, calls: string[] = []): RefreshEnvironment {
  return {
    network: async () => network,
    now: () => NOW,
    fetch: async (url) => {
      calls.push(url);
      return url.includes('modellwerk') ? new Response(rdf) : new Response('weg', { status: 500 });
    },
  };
}

describe('Aktualisierungsplan', () => {
  it('lädt ohne Signal gar nichts, auch nicht beim Öffnen', async () => {
    const calls: string[] = [];
    for (const trigger of ['open', 'manual', 'background'] as const) {
      const plan = await planRefresh(createState(), trigger, env('none', calls));
      assert.deepEqual(plan, { status: 'skipped', reason: 'offline' });
    }
    assert.deepEqual(calls, []);
  });

  it('hält sich im Hintergrund an WLAN-Regel und Intervall, beim Öffnen nicht', async () => {
    const state = createState({ lastRefreshAt: NOW - HOUR / 2 });
    assert.equal((await planRefresh(state, 'background', env('wifi'))).status, 'skipped');
    const due = createState({ lastRefreshAt: NOW - 2 * HOUR });
    assert.equal((await planRefresh(due, 'background', env('mobile'))).status, 'skipped');
    assert.equal((await planRefresh(due, 'background', env('wifi'))).status, 'done');
    assert.equal((await planRefresh(state, 'open', env('mobile'))).status, 'done');
  });

  it('rechnet im Hintergrund mit Spielraum, damit knapp zu frühe Läufe nicht ausfallen', async () => {
    const early = createState({ lastRefreshAt: NOW - HOUR + 2 * 60_000 });
    const withSlack = { ...env('wifi'), backgroundSlackMs: 5 * 60_000 };
    assert.equal((await planRefresh(early, 'background', env('wifi'))).status, 'skipped');
    assert.equal((await planRefresh(early, 'background', withSlack)).status, 'done');
    const tooEarly = createState({ lastRefreshAt: NOW - HOUR + 20 * 60_000 });
    assert.equal((await planRefresh(tooEarly, 'background', withSlack)).status, 'skipped');
  });

  it('liefert Aktionen, die neue Artikel und Abrufzustand in den Zustand bringen', async () => {
    const state = createState({ articles: [] });
    const plan = await planRefresh(state, 'open', env('wifi'));
    assert.equal(plan.status, 'done');
    if (plan.status !== 'done') return;
    assert.equal(plan.newArticles, 2);
    assert.deepEqual(
      plan.failed.map((source) => source.id),
      ['game-1'],
    );
    const next = plan.actions.reduce(appReducer, state);
    assert.equal(next.articles.length, 2);
    assert.equal(next.fetchInfo['game-1']?.failures, 1);
    assert.equal(next.fetchInfo['ai-1']?.failures, 0);
    assert.equal(next.lastRefreshAt, NOW);
  });

  it('zählt beim zweiten Abruf nichts als neu', async () => {
    const state = createState({ articles: [] });
    const first = await planRefresh(state, 'open', env('wifi'));
    if (first.status !== 'done') throw new Error('erwartet: done');
    const loaded = first.actions.reduce(appReducer, state);
    const second = await planRefresh(loaded, 'manual', env('wifi'));
    assert.equal(second.status === 'done' && second.newArticles, 0);
    assert.equal(
      second.status === 'done' && second.actions.reduce(appReducer, loaded).articles.length,
      2,
    );
  });
});

describe('Zwischenstand', () => {
  it('liefert schnelle Quellen vorab, während eine langsame noch lädt', async () => {
    const state = createState({ articles: [] });
    const early: number[] = [];
    const fast = env('wifi');
    const plan = await planRefresh(state, 'open', {
      ...fast,
      fetch: async (url) => {
        if (!url.includes('modellwerk')) await new Promise((done) => setTimeout(done, 60));
        return fast.fetch(url);
      },
      earlyAfterMs: 20,
      onEarly: (action) => early.push(appReducer(state, action).articles.length),
    });
    assert.deepEqual(early, [2]);
    assert.equal(plan.status === 'done' && plan.newArticles, 2);
  });
});
