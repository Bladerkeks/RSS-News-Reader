import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shouldRefresh } from '../src/domain/refreshPolicy.ts';
import type { RefreshContext } from '../src/domain/refreshPolicy.ts';
import { HOUR, NOW } from './fixtures.ts';

const check = (overrides: Partial<RefreshContext>) =>
  shouldRefresh({
    trigger: 'background',
    network: 'wifi',
    settings: { backgroundRefresh: 'wifi', intervalHours: 1, maxAgeDays: 7 },
    lastRefreshAt: NOW - HOUR,
    now: NOW,
    ...overrides,
  });

describe('Aktualisierung', () => {
  it('lädt im Hintergrund stündlich bei WLAN', () => {
    assert.equal(check({}), true);
    assert.equal(check({ lastRefreshAt: NOW - HOUR + 1 }), false);
  });
  it('nutzt mobile Daten im Hintergrund nur, wenn erlaubt', () => {
    assert.equal(check({ network: 'mobile' }), false);
    assert.equal(
      check({
        network: 'mobile',
        settings: { backgroundRefresh: 'any', intervalHours: 1, maxAgeDays: 7 },
      }),
      true,
    );
  });
  it('lädt beim Öffnen und manuell immer, sobald es eine Verbindung gibt', () => {
    const settings = { backgroundRefresh: 'off', intervalHours: 1, maxAgeDays: 7 } as const;
    assert.equal(check({ settings }), false);
    assert.equal(check({ trigger: 'open', network: 'mobile', settings, lastRefreshAt: NOW }), true);
    assert.equal(check({ trigger: 'manual', network: 'mobile', settings }), true);
  });
  it('macht ohne Signal nichts', () => {
    for (const trigger of ['open', 'manual', 'background'] as const) {
      assert.equal(check({ trigger, network: 'none' }), false);
    }
  });
});
