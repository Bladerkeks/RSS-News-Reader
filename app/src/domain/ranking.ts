import { extractFeatures, interestOf } from './preferences.ts';
import type { PreferenceModel } from './preferences.ts';
import type { Article, Source } from './types.ts';

const HOUR_MS = 3_600_000;
const FRESHNESS_HALF_LIFE_HOURS = 24;
const INTEREST_SHARE = 0.65;
const FRESHNESS_SHARE = 0.35;
/** Jede zehnte Kachel zeigt bewusst etwas außerhalb der Favoriten. */
export const EXPLORATION_INTERVAL = 10;
const NEUTRAL_RANGE = { min: -0.4, max: 0.15 };

interface Scored {
  article: Article;
  interest: number;
  score: number;
}

export function freshnessOf(publishedAt: number, now: number): number {
  const ageHours = Math.max(0, now - publishedAt) / HOUR_MS;
  return 0.5 ** (ageHours / FRESHNESS_HALF_LIFE_HOURS);
}

export function rankForYou(
  articles: readonly Article[],
  sources: ReadonlyMap<string, Source>,
  model: PreferenceModel,
  now: number,
): Article[] {
  const remaining: Scored[] = articles
    .map((article) => {
      const source = sources.get(article.sourceId);
      const interest = source ? interestOf(extractFeatures(article, source), model) : 0;
      const score =
        INTEREST_SHARE * interest + FRESHNESS_SHARE * freshnessOf(article.publishedAt, now);
      return { article, interest, score };
    })
    .sort((a, b) => b.score - a.score);

  const result: Article[] = [];
  while (remaining.length > 0) {
    const isExplorationSlot = (result.length + 1) % EXPLORATION_INTERVAL === 0;
    const index = isExplorationSlot ? findFreshestNeutral(remaining) : 0;
    const [next] = remaining.splice(index, 1);
    if (next) result.push(next.article);
  }
  return result;
}

/** Index der neuesten Kachel ohne klare Vorliebe; 0, falls es keine gibt. */
function findFreshestNeutral(items: readonly Scored[]): number {
  let best = -1;
  items.forEach((item, index) => {
    if (item.interest < NEUTRAL_RANGE.min || item.interest > NEUTRAL_RANGE.max) return;
    const current = items[best];
    if (!current || item.article.publishedAt > current.article.publishedAt) best = index;
  });
  return Math.max(best, 0);
}
