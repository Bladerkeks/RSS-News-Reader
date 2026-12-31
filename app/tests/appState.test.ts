import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { appReducer, maxAgeMs } from '../src/state/appState.ts';
import type { AppAction, AppState } from '../src/state/appState.ts';
import { article, createState, NOW } from './fixtures.ts';

const run = (actions: AppAction[], state: AppState = createState()) =>
  actions.reduce(appReducer, state);
const swipe = (articleId: string, direction: 'left' | 'right'): AppAction => ({
  type: 'articleSwiped',
  articleId,
  direction,
  now: NOW,
});

describe('Swipen', () => {
  it('legt rechts in die Leseliste und merkt „interessant“', () => {
    const state = run([swipe('a', 'right')]);
    assert.equal(state.status['a'], 'saved');
    assert.equal(state.ratings[0]?.kind, 'like');
  });
  it('blendet links aus und merkt „nicht interessant“', () => {
    const state = run([swipe('a', 'left')]);
    assert.equal(state.status['a'], 'hidden');
    assert.equal(state.ratings[0]?.kind, 'dislike');
  });
  it('macht einen Swipe vollständig rückgängig', () => {
    const state = run([swipe('a', 'left'), { type: 'swipeUndone' }]);
    assert.deepEqual(state, createState());
  });
  it('stellt beim Rückgängigmachen die vorige Bewertung wieder her', () => {
    const state = run([swipe('a', 'right'), swipe('a', 'left'), { type: 'swipeUndone' }]);
    assert.equal(state.status['a'], 'saved');
    assert.deepEqual(
      state.ratings.map((rating) => rating.kind),
      ['like'],
    );
  });
  it('ignoriert unbekannte Artikel', () => {
    const state = createState();
    assert.equal(appReducer(state, swipe('fehlt', 'left')), state);
  });
});

describe('Lesen', () => {
  it('zählt mehrfaches Öffnen nur einmal', () => {
    const open: AppAction = { type: 'articleOpened', articleId: 'a', now: NOW };
    const state = run([open, open]);
    assert.deepEqual(state.readIds, ['a']);
    assert.equal(state.ratings.length, 1);
  });
});

describe('Präferenzen löschen', () => {
  it('entfernt Bewertungen, behält aber Leseliste, Quellen und Kategorien', () => {
    const before = run([swipe('a', 'right')]);
    const after = appReducer(before, { type: 'preferencesReset' });
    assert.deepEqual(after.ratings, []);
    assert.equal(after.status['a'], 'saved');
    assert.deepEqual(after.sources, before.sources);
    assert.deepEqual(after.categories, before.categories);
  });
});

describe('Quellen und Kategorien', () => {
  it('entfernt mit einer Kategorie auch ihre Quellen und News, nicht das Gelernte', () => {
    const state = run([swipe('a', 'left'), { type: 'categoryDeleted', categoryId: 'ai' }]);
    assert.deepEqual(
      state.articles.map((entry) => entry.id),
      ['g'],
    );
    assert.deepEqual(
      state.sources.map((source) => source.id),
      ['game-1'],
    );
    assert.deepEqual(state.status, {});
    assert.equal(state.undo, null);
    assert.equal(state.ratings.length, 1);
  });
});

describe('Neue Artikel', () => {
  it('nimmt jeden Artikel nur einmal auf', () => {
    const state = run([
      { type: 'articlesRefreshed', articles: [article('a'), article('neu')], now: NOW },
    ]);
    assert.equal(state.articles.length, 4);
  });
  it('räumt nach 7 Tagen auf, außer in der Leseliste', () => {
    const publishedAt = NOW - maxAgeMs(createState().settings) - 1;
    const old = createState({
      articles: [article('weg', { publishedAt }), article('bleibt', { publishedAt })],
      status: { bleibt: 'saved' },
    });
    const state = run([{ type: 'articlesRefreshed', articles: [], now: NOW }], old);
    assert.deepEqual(
      state.articles.map((entry) => entry.id),
      ['bleibt'],
    );
  });
});

describe('Abrufzustand', () => {
  const info = {
    etag: '"abc"',
    lastModified: null,
    lastSuccessAt: NOW,
    failures: 0,
    lastError: null,
  };
  it('merkt sich den Zustand je Quelle und ignoriert gelöschte Quellen', () => {
    const state = run([
      {
        type: 'sourcesFetched',
        now: NOW,
        results: [
          { sourceId: 'ai-1', info },
          { sourceId: 'weg', info },
        ],
      },
    ]);
    assert.deepEqual(Object.keys(state.fetchInfo), ['ai-1']);
  });
  it('vergisst ETag und Fehler, wenn die Adresse geändert wird', () => {
    const base = createState({ fetchInfo: { 'ai-1': info } });
    const source = { ...base.sources[0]!, url: 'https://modellwerk.example/neu.xml' };
    assert.deepEqual(run([{ type: 'sourceUpdated', source }], base).fetchInfo, {});
    const renamed = { ...base.sources[0]!, name: 'Anders' };
    assert.deepEqual(run([{ type: 'sourceUpdated', source: renamed }], base).fetchInfo, {
      'ai-1': info,
    });
  });
  it('löscht den Abrufzustand mit der Quelle', () => {
    const base = createState({ fetchInfo: { 'ai-1': info } });
    assert.deepEqual(run([{ type: 'sourceDeleted', sourceId: 'ai-1' }], base).fetchInfo, {});
  });
});
