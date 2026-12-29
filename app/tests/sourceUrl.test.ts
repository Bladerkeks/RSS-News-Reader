import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSourceUrl } from '../src/domain/sourceUrl.ts';
import { sources } from './fixtures.ts';

describe('Quelle hinzufügen', () => {
  it('ergänzt eine kurze Eingabe', () => {
    assert.deepEqual(parseSourceUrl(' www.beispiel.de ', []), {
      ok: true,
      url: 'https://www.beispiel.de/',
      name: 'beispiel.de',
    });
  });
  it('lehnt Ungültiges ab', () => {
    for (const input of ['', 'beispiel', 'kein link', 'javascript:alert(1)', 'ftp://beispiel.de']) {
      assert.deepEqual(parseSourceUrl(input, []), { ok: false, reason: 'invalid' }, input);
    }
  });
  it('erklärt, dass Reddit keine Feeds mehr anbietet', () => {
    for (const input of ['r/selfhosted', 'reddit.com/r/de', 'https://old.reddit.com/r/de/.rss']) {
      assert.deepEqual(parseSourceUrl(input, []), { ok: false, reason: 'reddit' }, input);
    }
    assert.equal(parseSourceUrl('notreddit.com', []).ok, true);
  });
  it('erkennt vorhandene Quellen', () => {
    assert.deepEqual(parseSourceUrl('http://www.pixelkurier.example', sources), {
      ok: false,
      reason: 'duplicate',
    });
  });
});
