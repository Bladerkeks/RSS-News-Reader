import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ALL_NEWS, isInScope, unreadBySource } from '../src/state/selectors.ts';
import { layoutForWidth } from '../src/ui/layout.ts';
import { article, createState, sourceMap } from './fixtures.ts';

describe('Auswahl im Seitenmenü', () => {
  const entry = article('a');
  it('grenzt auf Kategorie oder Quelle ein', () => {
    assert.equal(isInScope(entry, ALL_NEWS, sourceMap), true);
    assert.equal(isInScope(entry, { categoryId: 'ai', sourceId: null }, sourceMap), true);
    assert.equal(isInScope(entry, { categoryId: 'gaming', sourceId: null }, sourceMap), false);
    assert.equal(isInScope(entry, { categoryId: 'ai', sourceId: 'ai-1' }, sourceMap), true);
    assert.equal(isInScope(entry, { categoryId: 'ai', sourceId: 'ai-2' }, sourceMap), false);
  });
  it('zählt Ungelesenes ohne weggewischte News', () => {
    const state = createState({ readIds: ['a'], status: { g: 'saved' } });
    assert.deepEqual([...unreadBySource(state)], [['ai-1', 1]]);
  });
});

describe('Layout', () => {
  it('unterscheidet Handy, Tablet hochkant und Tablet quer', () => {
    assert.deepEqual([599, 600, 839, 840].map(layoutForWidth), [
      'compact',
      'medium',
      'medium',
      'expanded',
    ]);
  });
});
