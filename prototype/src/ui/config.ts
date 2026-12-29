import type { LearningThreshold } from '../domain/preferences.ts';

/** Im Prototyp niedriger als DEFAULT_THRESHOLD, damit das Ranking schnell sichtbar wird. */
export const PROTOTYPE_THRESHOLD: LearningThreshold = { minSwipes: 8, minPerDirection: 2 };
