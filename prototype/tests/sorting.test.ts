import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EXPLORATION_INTERVAL, rankForYou } from '../src/domain/ranking.ts';
import { sortArticles } from '../src/domain/sorting.ts';
import type { SortMode } from '../src/domain/types.ts';
import { article, createState, HOUR, NOW, sourceMap } from './fixtures.ts';

const likesAi = new Map([
  ['source:ai-1', 2],
  ['category:ai', 2],
  ['source:game-1', -0.1],
]);
const articles = [
  article('ai-alt', { publishedAt: NOW - 6 * HOUR }),
  article('game-neu', { sourceId: 'game-1', publishedAt: NOW }),
  article('ai-neu', { publishedAt: NOW - 2 * HOUR }),
];
const sort = (mode: SortMode, model: typeof likesAi | null = null) =>
  sortArticles(articles, mode, {
    sources: sourceMap,
    categories: createState().categories,
    model,
    now: NOW,
  }).map((entry) => entry.id);

describe('Sortierung', () => {
  it('sortiert nach Zeit', () => {
    assert.deepEqual(sort('newest'), ['game-neu', 'ai-neu', 'ai-alt']);
    assert.deepEqual(sort('oldest'), ['ai-alt', 'ai-neu', 'game-neu']);
  });
  it('sortiert nach Thema und Quelle, darin die neuesten zuerst', () => {
    assert.deepEqual(sort('topic'), ['ai-neu', 'ai-alt', 'game-neu']);
    assert.deepEqual(sort('source'), ['ai-neu', 'ai-alt', 'game-neu']);
  });
  it('fällt bei „Für dich“ ohne genug Daten auf die Zeit zurück', () => {
    assert.deepEqual(sort('forYou'), sort('newest'));
  });
  it('zieht bei „Für dich“ Interessantes nach oben', () => {
    assert.deepEqual(sort('forYou', likesAi), ['ai-neu', 'ai-alt', 'game-neu']);
  });
});

describe('Ranking „Für dich“', () => {
  it('lässt sehr alte Favoriten hinter frische zurückfallen', () => {
    const ranked = rankForYou(
      [article('alt', { publishedAt: NOW - 240 * HOUR }), article('frisch')],
      sourceMap,
      likesAi,
      NOW,
    );
    assert.deepEqual(
      ranked.map((entry) => entry.id),
      ['frisch', 'alt'],
    );
  });
  it('mischt an jeder zehnten Stelle etwas anderes ein und verliert nichts', () => {
    const favourites = Array.from({ length: 15 }, (_, index) => article(`ai-${index}`));
    const other = article('anderes', { sourceId: 'game-1' });
    const ranked = rankForYou([...favourites, other], sourceMap, likesAi, NOW);
    assert.equal(ranked[EXPLORATION_INTERVAL - 1]?.id, 'anderes');
    assert.equal(new Set(ranked).size, 16);
  });
});
