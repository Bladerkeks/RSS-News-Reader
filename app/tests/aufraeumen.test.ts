import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRefresh } from '../src/app/refreshPlan.ts';
import { Repository } from '../src/db/repository.ts';
import { appReducer } from '../src/state/appState.ts';
import { withoutMuted } from '../src/state/selectors.ts';
import { article, createState, DAY, NOW } from './fixtures.ts';
import { memoryDb } from './nodeDb.ts';

const aged = () =>
  createState({
    articles: [
      article('neu'),
      article('zwei', { publishedAt: NOW - 2 * DAY }),
      article('gemerkt', { publishedAt: NOW - 9 * DAY }),
    ],
    status: { gemerkt: 'saved' },
  });
const ids = (state: ReturnType<typeof aged>) => state.articles.map((entry) => entry.id);

test('entfernt nach eingestelltem Alter alles außer der Leseliste', () => {
  const week = aged();
  assert.equal(appReducer(week, { type: 'articlesExpired', now: NOW }), week);
  const day = appReducer(week, { type: 'settingsChanged', settings: { maxAgeDays: 1 } });
  assert.deepEqual(ids(appReducer(day, { type: 'articlesExpired', now: NOW })), ['neu', 'gemerkt']);
});

test('lädt Feeds nach längerer Aufbewahrung wieder vollständig', () => {
  const info = { etag: '"a"', lastModified: 'x', lastSuccessAt: NOW, failures: 0, lastError: null };
  const base = createState({ fetchInfo: { 'ai-1': info } });
  const shorter = appReducer(base, { type: 'settingsChanged', settings: { maxAgeDays: 3 } });
  assert.equal(shorter.fetchInfo, base.fetchInfo);
  const longer = appReducer(shorter, { type: 'settingsChanged', settings: { maxAgeDays: 5 } });
  assert.equal(longer.fetchInfo['ai-1']?.etag, null);
  assert.equal(longer.fetchInfo['ai-1']?.lastModified, null);
});

test('blendet stumme Kategorien aus, ruft sie nicht ab und merkt sich das', async () => {
  const state = appReducer(createState(), {
    type: 'categoryMuted',
    categoryId: 'gaming',
    muted: true,
  });
  const visible = withoutMuted(state.categories, state.sources, state.articles);
  assert.deepEqual(
    [visible.categories, visible.sources].map((list) => list.map((entry) => entry.id)),
    [['ai'], ['ai-1']],
  );
  assert.ok(visible.articles.every((entry) => entry.sourceId === 'ai-1'));

  const calls: string[] = [];
  await planRefresh(state, 'manual', {
    network: async () => 'wifi',
    now: () => NOW,
    fetch: async (url) => {
      calls.push(url);
      return new Response('', { status: 500 });
    },
  });
  assert.deepEqual(calls, ['https://modellwerk.example/feed']);

  const repository = new Repository(memoryDb());
  await repository.open();
  await repository.save(await repository.load(), state);
  const loaded = await repository.load();
  assert.deepEqual(
    loaded.categories.map((category) => category.muted ?? false),
    [false, true],
  );
  assert.equal(loaded.settings.maxAgeDays, 7);
});
