import { extractKeywords } from './text.ts';
import type { Article, Rating, RatingKind, Source } from './types.ts';

const DAY_MS = 86_400_000;
const HALF_LIFE_DAYS = 60;

const SIGNAL: Record<RatingKind, { positive: number; negative: number }> = {
  like: { positive: 1, negative: 0 },
  open: { positive: 0.3, negative: 0 },
  dislike: { positive: 0, negative: 1 },
};

const SOURCE_WEIGHT = 0.5;
const CATEGORY_WEIGHT = 0.4;
const KEYWORD_WEIGHT = 0.6;

export interface LearningThreshold {
  minSwipes: number;
  minPerDirection: number;
}

export const DEFAULT_THRESHOLD: LearningThreshold = { minSwipes: 50, minPerDirection: 10 };

/** Gewicht je Merkmal: positiv = interessant, negativ = uninteressant. */
export type PreferenceModel = ReadonlyMap<string, number>;

export function extractFeatures(article: Article, source: Source): string[] {
  return [
    `source:${source.id}`,
    `category:${source.categoryId}`,
    ...extractKeywords(`${article.title} ${article.summary}`).map((word) => `word:${word}`),
  ];
}

export function buildModel(ratings: readonly Rating[], now: number): PreferenceModel {
  const totals = new Map<string, { positive: number; negative: number }>();
  for (const rating of ratings) {
    const ageDays = Math.max(0, now - rating.at) / DAY_MS;
    const decay = 0.5 ** (ageDays / HALF_LIFE_DAYS);
    const signal = SIGNAL[rating.kind];
    for (const feature of rating.features) {
      const total = totals.get(feature) ?? { positive: 0, negative: 0 };
      total.positive += signal.positive * decay;
      total.negative += signal.negative * decay;
      totals.set(feature, total);
    }
  }
  return new Map(
    [...totals].map(([feature, { positive, negative }]) => [
      feature,
      Math.log((positive + 1) / (negative + 1)),
    ]),
  );
}

/** Interesse von -1 (uninteressant) bis 1 (sehr interessant); 0 = unbekannt. */
export function interestOf(features: readonly string[], model: PreferenceModel): number {
  let sum = 0;
  let keywordSum = 0;
  let keywordCount = 0;
  for (const feature of features) {
    const weight = model.get(feature);
    if (weight === undefined) continue;
    if (feature.startsWith('source:')) sum += SOURCE_WEIGHT * weight;
    else if (feature.startsWith('category:')) sum += CATEGORY_WEIGHT * weight;
    else {
      keywordSum += weight;
      keywordCount += 1;
    }
  }
  if (keywordCount > 0) sum += (KEYWORD_WEIGHT * keywordSum) / Math.sqrt(keywordCount);
  return Math.tanh(sum);
}

export interface LearningProgress {
  likes: number;
  dislikes: number;
  swipes: number;
  ready: boolean;
}

export function learningProgress(
  ratings: readonly Rating[],
  threshold: LearningThreshold = DEFAULT_THRESHOLD,
): LearningProgress {
  const likes = ratings.filter((rating) => rating.kind === 'like').length;
  const dislikes = ratings.filter((rating) => rating.kind === 'dislike').length;
  const swipes = likes + dislikes;
  const ready =
    swipes >= threshold.minSwipes &&
    likes >= threshold.minPerDirection &&
    dislikes >= threshold.minPerDirection;
  return { likes, dislikes, swipes, ready };
}
