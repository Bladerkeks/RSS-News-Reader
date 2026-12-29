import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { allowedTypos, editDistance, searchArticles } from '../src/domain/search.ts';
import { article, HOUR, NOW, sourceMap } from './fixtures.ts';

const index = { sources: sourceMap, categories: new Map([['ai', { id: 'ai', name: 'AI' }]]) };
const articles = [
  article('router', { title: 'Sicherheitslücke im Router', summary: 'Ein Update hilft.' }),
  article('chip', { title: 'Schnellerer Prozessor', summary: 'Messwerte zum Router-Chip.' }),
  article('ki', { title: 'Kleines KI-Modell für das Handy' }),
];
const find = (query: string) => searchArticles(query, articles, index).map((hit) => hit.id);

describe('Suche', () => {
  it('findet Wörter in Titel und Text, Titeltreffer zuerst', () => {
    assert.deepEqual(find('router'), ['router', 'chip']);
  });
  it('verzeiht Tippfehler und Buchstabendreher', () => {
    assert.deepEqual(find('Prozesor'), ['chip']);
    assert.deepEqual(find('Porzessor'), ['chip']);
  });
  it('behandelt Umlaute und ihre Umschreibung gleich', () => {
    assert.deepEqual(find('sicherheitsluecke'), ['router']);
    assert.deepEqual(find('SICHERHEITSLÜCKE'), ['router']);
  });
  it('findet Teile zusammengesetzter Wörter', () => {
    assert.deepEqual(find('lücke'), ['router']);
  });
  it('verlangt alle Suchbegriffe', () => {
    assert.deepEqual(find('router update'), ['router']);
    assert.deepEqual(find('router banane'), []);
  });
  it('sucht kurze Begriffe nur exakt', () => {
    assert.deepEqual(find('KI'), ['ki']);
  });
  it('durchsucht auch Quelle und Kategorie', () => {
    assert.equal(find('modellwerk').length, 3);
    assert.equal(find('ai').length, 3);
  });
  it('liefert bei leerer Eingabe nichts', () => {
    assert.deepEqual(find('  '), []);
  });
  it('sortiert gleich gute Treffer nach Aktualität', () => {
    const same = [
      article('alt', { title: 'Konsole', publishedAt: NOW - 5 * HOUR }),
      article('neu', { title: 'Konsole', publishedAt: NOW }),
    ];
    assert.deepEqual(
      searchArticles('konsole', same, index).map((hit) => hit.id),
      ['neu', 'alt'],
    );
  });
});

describe('Tippfehlertoleranz', () => {
  it('wächst mit der Wortlänge', () => {
    assert.deepEqual([3, 4, 7, 8].map(allowedTypos), [0, 1, 1, 2]);
  });
  it('zählt Abstände korrekt', () => {
    assert.equal(editDistance('haus', 'haus'), 0);
    assert.equal(editDistance('haus', 'huas'), 1);
    assert.equal(editDistance('haus', 'maus'), 1);
    assert.equal(editDistance('', 'abc'), 3);
  });
});
