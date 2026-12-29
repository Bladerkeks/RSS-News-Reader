import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Repository } from '../src/db/repository.ts';
import { createInitialState } from '../src/db/repository.ts';
import { SCHEMA_VERSION } from '../src/db/schema.ts';
import { suggestions } from '../src/data/suggestedSources.ts';
import { appReducer } from '../src/state/appState.ts';
import type { AppAction, AppState } from '../src/state/appState.ts';
import { memoryDb } from './nodeDb.ts';
import { article, createState, NOW } from './fixtures.ts';

async function open() {
  const db = memoryDb();
  const repository = new Repository(db);
  await repository.open();
  return { db, repository };
}

/** Wendet Aktionen an und speichert nach jeder, wie es die App tut. */
async function play(repository: Repository, start: AppState, actions: AppAction[]) {
  let state = start;
  for (const action of actions) {
    const next = appReducer(state, action);
    await repository.save(state, next);
    state = next;
  }
  return state;
}

describe('Datenbank', () => {
  it('startet leer mit Standardwerten', async () => {
    const { repository } = await open();
    assert.deepEqual(await repository.load(), { ...createInitialState(), hasSuggestions: false });
  });

  it('legt das Schema einmalig an und verträgt erneutes Öffnen', async () => {
    const { db, repository } = await open();
    await repository.open();
    const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
    assert.equal(row?.user_version, SCHEMA_VERSION);
  });

  it('lehnt eine Datenbank ab, die neuer ist als die App', async () => {
    const db = memoryDb();
    await db.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    await assert.rejects(new Repository(db).open(), /neuer/);
  });

  it('stellt nach allen Aktionen genau den Zustand im Speicher wieder her', async () => {
    const { repository } = await open();
    const start = createInitialState();
    const state = await play(repository, start, [
      { type: 'suggestionsAdded', ...suggestions },
      { type: 'categoryAdded', category: { id: 'eigen', name: 'Eigene' } },
      {
        type: 'sourceAdded',
        source: { id: 's1', categoryId: 'eigen', name: 'Eigene Quelle', url: 'https://e.example/' },
        articles: [
          { ...article('a', { sourceId: 's1', summary: 'Anriss' }), id: 'a' },
          { ...article('b', { sourceId: 's1' }), id: 'b' },
          { ...article('c', { sourceId: 's1' }), id: 'c' },
        ],
      },
      { type: 'articleSwiped', articleId: 'a', direction: 'right', now: NOW },
      { type: 'articleSwiped', articleId: 'b', direction: 'left', now: NOW },
      { type: 'articleOpened', articleId: 'a', now: NOW },
      { type: 'articlesMarkedRead', articleIds: ['c'] },
      { type: 'settingsChanged', settings: { backgroundRefresh: 'any', intervalHours: 3 } },
      {
        type: 'sourcesFetched',
        now: NOW,
        results: [
          {
            sourceId: 's1',
            info: {
              etag: '"x"',
              lastModified: null,
              lastSuccessAt: NOW,
              failures: 2,
              lastError: 'Mist',
            },
          },
        ],
      },
      { type: 'articlesRefreshed', articles: [], now: NOW },
    ]);
    const loaded = await repository.load();
    const sortById = <T extends { id: string }>(list: T[]) =>
      [...list].sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(sortById(loaded.articles), sortById(state.articles));
    assert.deepEqual(loaded.categories, state.categories);
    assert.deepEqual(loaded.sources, state.sources);
    assert.deepEqual(loaded.status, state.status);
    assert.deepEqual([...loaded.readIds].sort(), [...state.readIds].sort());
    assert.deepEqual(loaded.ratings, state.ratings);
    assert.deepEqual(loaded.settings, state.settings);
    assert.deepEqual(loaded.fetchInfo, state.fetchInfo);
    assert.equal(loaded.lastRefreshAt, NOW);
    assert.equal(loaded.refreshCount, 1);
    assert.equal(loaded.hasSuggestions, true);
  });

  it('speichert Rückgängig und Löschen nach: Swipe weg, Quelle weg, Präferenzen weg', async () => {
    const { repository } = await open();
    const start = createState();
    await repository.save(createInitialState(), start);
    const state = await play(repository, start, [
      { type: 'articleSwiped', articleId: 'a', direction: 'left', now: NOW },
      { type: 'swipeUndone' },
      { type: 'articleSwiped', articleId: 'b', direction: 'right', now: NOW },
      { type: 'sourceDeleted', sourceId: 'game-1' },
    ]);
    let loaded = await repository.load();
    assert.deepEqual(loaded.status, { b: 'saved' });
    assert.deepEqual(
      loaded.ratings.map((r) => r.articleId),
      ['b'],
    );
    assert.equal(loaded.articles.length, 2);
    assert.equal(loaded.sources.length, state.sources.length);

    await play(repository, state, [{ type: 'preferencesReset' }]);
    loaded = await repository.load();
    assert.deepEqual(loaded.ratings, []);
    assert.deepEqual(loaded.status, { b: 'saved' }, 'Leseliste bleibt');
  });

  it('löscht alte Artikel, behält aber die Bewertungen als Lerngrundlage', async () => {
    const { repository } = await open();
    const start = createState({
      articles: [article('alt', { publishedAt: NOW - 40 * 86_400_000 })],
    });
    await repository.save(createInitialState(), start);
    await play(repository, start, [
      { type: 'articleSwiped', articleId: 'alt', direction: 'left', now: NOW },
      { type: 'articlesRefreshed', articles: [], now: NOW },
    ]);
    const loaded = await repository.load();
    assert.deepEqual(loaded.articles, []);
    assert.equal(loaded.ratings.length, 1);
  });

  it('ignoriert doppelt gelieferte Artikel statt zu scheitern', async () => {
    const { repository } = await open();
    const start = createState();
    await repository.save(createInitialState(), start);
    const again = { ...start, articles: [...start.articles, start.articles[0]!] };
    await repository.save(start, again);
    assert.equal((await repository.load()).articles.length, start.articles.length);
  });

  it('rollt bei einem Fehler alles zurück', async () => {
    const { db, repository } = await open();
    const start = createState();
    await repository.save(createInitialState(), start);
    const broken = {
      ...start,
      categories: [{ id: 'neu', name: 'Neu' }],
      sources: [{ id: 'x', categoryId: 'neu', name: null as unknown as string, url: 'u' }],
    };
    await assert.rejects(repository.save(start, broken));
    const rows = await db.all<{ id: string }>('SELECT id FROM categories ORDER BY position');
    assert.deepEqual(
      rows.map((row) => row.id),
      ['ai', 'gaming'],
    );
  });
});
