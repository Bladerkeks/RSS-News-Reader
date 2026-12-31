import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDuration, averageDuration, slowSources } from '../src/domain/fetchStats.ts';
import { Repository } from '../src/db/repository.ts';
import { fetchFeed, EMPTY_INFO } from '../src/feeds/fetcher.ts';
import { memoryDb } from './nodeDb.ts';
import { createState } from './fixtures.ts';

const info = (durations: number[]) => ({ ...EMPTY_INFO, durations });

test('behält die letzten fünf Zeiten und mittelt sie', () => {
  assert.deepEqual(addDuration([1, 2, 3, 4, 5], 6), [2, 3, 4, 5, 6]);
  assert.equal(averageDuration(info([100, 201])), 151);
  assert.equal(averageDuration(undefined), null);
});

test('nennt nur Quellen über einer Sekunde, die langsamste zuerst', () => {
  const { sources } = createState();
  const [a, b] = sources;
  assert.ok(a && b);
  const slow = slowSources(sources, { [a.id]: info([1500]), [b.id]: info([4000]) });
  assert.deepEqual(slow, [b, a]);
  assert.deepEqual(slowSources(sources, { [a.id]: info([1000]) }), []);
});

test('misst auch gescheiterte Abrufe', async () => {
  let clock = 0;
  const [source] = createState().sources;
  assert.ok(source);
  const outcome = await fetchFeed(source, info([100]), {
    now: () => clock,
    fetch: async () => {
      clock += 2_000;
      throw new Error('weg');
    },
  });
  assert.deepEqual(outcome.info.durations, [100, 2_000]);
});

test('speichert die Zeiten in der Datenbank', async () => {
  const repository = new Repository(memoryDb());
  await repository.open();
  const empty = await repository.load();
  await repository.save(empty, { ...empty, fetchInfo: { a: info([5, 7]) } });
  assert.deepEqual((await repository.load()).fetchInfo['a']?.durations, [5, 7]);
});
