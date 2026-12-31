import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadCurrent } from '../src/state/loadCurrent.ts';

test('lädt einmal, wenn sich währenddessen nichts ändert', async () => {
  let loads = 0;
  const fresh = await loadCurrent(
    () => 'gleich',
    async () => {},
    async () => ++loads,
  );
  assert.equal(fresh, 1);
});

test('verwirft ein Ergebnis, das während des Ladens überholt wurde', async () => {
  let memory = ['alt'];
  let stored = memory;
  let loads = 0;
  const fresh = await loadCurrent(
    () => memory,
    async () => {
      stored = memory;
    },
    async () => {
      const snapshot = stored;
      // Ein Import kommt an, während noch gelesen wird.
      if (++loads === 1) memory = [...memory, 'importiert'];
      return snapshot;
    },
  );
  assert.deepEqual(fresh, ['alt', 'importiert']);
  assert.equal(loads, 2);
});
