import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildModel,
  DEFAULT_THRESHOLD,
  extractFeatures,
  interestOf,
  learningProgress,
} from '../src/domain/preferences.ts';
import type { Rating, RatingKind } from '../src/domain/types.ts';
import { article, DAY, NOW, sources } from './fixtures.ts';

const rate = (kind: RatingKind, features = ['source:x'], at = NOW): Rating => ({
  articleId: 'a',
  kind,
  at,
  features,
});
const interest = (ratings: Rating[]) => interestOf(['source:x'], buildModel(ratings, NOW));

describe('Präferenzen', () => {
  it('bewertet Unbekanntes neutral', () => {
    assert.equal(interest([]), 0);
  });
  it('lernt aus Swipes in beide Richtungen', () => {
    assert.ok(interest([rate('like')]) > 0);
    assert.ok(interest([rate('dislike')]) < 0);
    assert.equal(interest([rate('like'), rate('dislike')]), 0);
  });
  it('gewichtet Öffnen schwächer als einen Swipe nach rechts', () => {
    assert.ok(interest([rate('open')]) > 0);
    assert.ok(interest([rate('open')]) < interest([rate('like')]));
  });
  it('lässt alte Bewertungen verblassen', () => {
    const old = rate('like', ['source:x'], NOW - 180 * DAY);
    assert.ok(interest([old]) < interest([rate('like')]));
  });
  it('nutzt Quelle, Kategorie und Schlüsselwörter als Merkmale', () => {
    const [source] = sources;
    assert.ok(source);
    const features = extractFeatures(article('a', { title: 'Das neue Sprachmodell' }), source);
    assert.deepEqual(features, ['source:ai-1', 'category:ai', 'word:sprachmodell']);
  });
});

describe('Lernfortschritt', () => {
  const ratings = (likes: number, dislikes: number) => [
    ...Array.from({ length: likes }, () => rate('like')),
    ...Array.from({ length: dislikes }, () => rate('dislike')),
  ];
  it('startet erst ab 50 Swipes mit 10 je Richtung', () => {
    assert.equal(learningProgress(ratings(39, 10), DEFAULT_THRESHOLD).ready, false);
    assert.equal(learningProgress(ratings(41, 9), DEFAULT_THRESHOLD).ready, false);
    assert.equal(learningProgress(ratings(40, 10), DEFAULT_THRESHOLD).ready, true);
  });
  it('zählt geöffnete Artikel nicht als Swipe', () => {
    assert.equal(learningProgress([rate('open')]).swipes, 0);
  });
});
