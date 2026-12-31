import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLING_MS, followsFinger, scrolledPast } from '../src/domain/scrollRead.ts';

const keys = ['a', 'b', 'c', 'd', 'e'];

test('beim Runterscrollen zählt, was oben verschwunden ist', () => {
  assert.deepEqual(scrolledPast(keys, 'a', 'b'), ['a']);
});

test('schnelles Wischen überspringt keine Zeile', () => {
  assert.deepEqual(scrolledPast(keys, 'b', 'e'), ['b', 'c', 'd']);
});

test('Zurückscrollen und Stillstand markieren nichts', () => {
  assert.deepEqual(scrolledPast(keys, 'd', 'b'), []);
  assert.deepEqual(scrolledPast(keys, 'c', 'c'), []);
});

test('fehlt die bisher oberste Zeile, wird nichts geraten', () => {
  assert.deepEqual(scrolledPast(keys, 'weg', 'd'), []);
});

test('beim Ziehen und im Nachlauf folgt die Liste der Hand', () => {
  assert.equal(followsFinger(null, 10_000), true);
  assert.equal(followsFinger(10_000, 10_000 + FLING_MS), true);
});

test('läuft die Liste lange nach dem Loslassen weiter, zählt das nicht', () => {
  assert.equal(followsFinger(10_000, 10_001 + FLING_MS), false);
});
