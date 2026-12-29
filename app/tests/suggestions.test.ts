import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { suggestions } from '../src/data/suggestedSources.ts';
import { parseSourceUrl } from '../src/domain/sourceUrl.ts';
import { appReducer } from '../src/state/appState.ts';
import { createState } from './fixtures.ts';

const add = { type: 'suggestionsAdded', ...suggestions } as const;

describe('Vorschläge', () => {
  it('sind vollständig, gültig und ohne Doppelte', () => {
    const ids = new Set(suggestions.categories.map((category) => category.id));
    suggestions.sources.forEach((source, index) => {
      assert.ok(ids.has(source.categoryId), source.name);
      const others = suggestions.sources.filter((_, position) => position !== index);
      assert.equal(parseSourceUrl(source.url, others).ok, true, source.url);
    });
  });
  it('ergänzen vorhandene Kategorien, statt sie doppelt anzulegen', () => {
    const state = appReducer(createState(), add);
    assert.equal(state.categories.length, suggestions.categories.length);
    assert.equal(state.sources.length, suggestions.sources.length + 2);
    assert.deepEqual(appReducer(state, add), state);
  });
  it('erkennen eine selbst angelegte Kategorie am Namen', () => {
    const own = createState({ categories: [{ id: 'eigene', name: 'sport' }], sources: [] });
    const state = appReducer(own, add);
    assert.equal(
      state.categories.filter((entry) => entry.name.toLowerCase() === 'sport').length,
      1,
    );
    assert.equal(state.sources.filter((source) => source.categoryId === 'eigene').length, 3);
  });
  it('lassen sich löschen und zurückholen, Änderungen bleiben erhalten', () => {
    const full = appReducer(createState(), add);
    const [first] = full.sources.filter((source) => source.categoryId === 'news');
    assert.ok(first);
    const renamed = appReducer(full, {
      type: 'sourceUpdated',
      source: { ...first, name: 'Mein Name', categoryId: 'ai' },
    });
    const deleted = appReducer(renamed, { type: 'categoryDeleted', categoryId: 'news' });
    assert.equal(
      deleted.categories.some((category) => category.id === 'news'),
      false,
    );
    const restored = appReducer(deleted, add);
    assert.equal(restored.sources.filter((source) => source.categoryId === 'news').length, 4);
    assert.equal(restored.sources.find((source) => source.id === first.id)?.name, 'Mein Name');
  });
});
