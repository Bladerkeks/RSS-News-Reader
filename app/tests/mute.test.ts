import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRefresh } from '../src/app/refreshPlan.ts';
import { Repository } from '../src/db/repository.ts';
import { appReducer } from '../src/state/appState.ts';
import { withoutMuted } from '../src/state/selectors.ts';
import { createState, NOW } from './fixtures.ts';
import { memoryDb } from './nodeDb.ts';

const mute = (muted: boolean) => ({ type: 'sourceMuted', sourceId: 'game-1', muted }) as const;

test('blendet stumme Quellen samt News aus, ohne sie zu löschen', () => {
  const state = appReducer(createState(), mute(true));
  const visible = withoutMuted(state.categories, state.sources, state.articles);
  assert.deepEqual(
    visible.sources.map((source) => source.id),
    ['ai-1'],
  );
  assert.ok(visible.articles.every((article) => article.sourceId === 'ai-1'));
  assert.equal(state.sources.length, 2);
  assert.equal(state.articles.length, 3);
});

test('gibt ohne stumme Quellen dieselben Listen zurück, damit die Reihenfolge stehen bleibt', () => {
  const state = appReducer(appReducer(createState(), mute(true)), mute(false));
  const visible = withoutMuted(state.categories, state.sources, state.articles);
  assert.equal(visible.sources, state.sources);
  assert.equal(visible.articles, state.articles);
});

test('ruft stumme Quellen nicht ab', async () => {
  const calls: string[] = [];
  await planRefresh(appReducer(createState(), mute(true)), 'manual', {
    network: async () => 'wifi',
    now: () => NOW,
    fetch: async (url) => {
      calls.push(url);
      return new Response('', { status: 500 });
    },
  });
  assert.deepEqual(calls, ['https://modellwerk.example/feed']);
});

test('merkt sich die Stummschaltung in der Datenbank', async () => {
  const repository = new Repository(memoryDb());
  await repository.open();
  const empty = await repository.load();
  const state = appReducer(createState(), mute(true));
  await repository.save(empty, state);
  assert.deepEqual(
    (await repository.load()).sources.map((source) => source.muted ?? false),
    [false, true],
  );
});
