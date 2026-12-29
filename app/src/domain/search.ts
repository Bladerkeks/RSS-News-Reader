import { normalize, tokenize } from './text.ts';
import type { Article, Category, Source } from './types.ts';

const SCORE = { exact: 4, prefix: 3, contains: 2, typo: 1 };
const TITLE_FACTOR = 2;

/** Erlaubte Tippfehler je nach Wortlänge. */
export function allowedTypos(length: number): number {
  if (length < 4) return 0;
  return length < 8 ? 1 : 2;
}

/** Damerau-Levenshtein-Abstand; ein Buchstabendreher zählt als ein Fehler. */
export function editDistance(a: string, b: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (beforePrevious[j - 2] ?? 0) + 1);
      }
      current.push(value);
    }
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length] ?? 0;
}

function matchTerm(term: string, words: readonly string[]): number {
  let best = 0;
  const typos = allowedTypos(term.length);
  for (const word of words) {
    if (word === term) return SCORE.exact;
    if (term.length >= 3 && word.startsWith(term)) best = Math.max(best, SCORE.prefix);
    else if (term.length >= 3 && word.includes(term)) best = Math.max(best, SCORE.contains);
    else if (
      best === 0 &&
      typos > 0 &&
      Math.abs(word.length - term.length) <= typos &&
      editDistance(term, word) <= typos
    ) {
      best = SCORE.typo;
    }
  }
  return best;
}

export interface SearchIndex {
  sources: ReadonlyMap<string, Source>;
  categories: ReadonlyMap<string, Category>;
}

/** Findet Artikel, die alle Suchbegriffe enthalten, die besten Treffer zuerst. */
export function searchArticles(
  query: string,
  articles: readonly Article[],
  index: SearchIndex,
): Article[] {
  const terms = tokenize(normalize(query));
  if (terms.length === 0) return [];

  const hits: { article: Article; score: number }[] = [];
  for (const article of articles) {
    const source = index.sources.get(article.sourceId);
    const category = source && index.categories.get(source.categoryId);
    const titleWords = tokenize(article.title);
    const otherWords = tokenize(
      [article.summary, source?.name ?? '', category?.name ?? ''].join(' '),
    );
    const scores = terms.map((term) =>
      Math.max(matchTerm(term, titleWords) * TITLE_FACTOR, matchTerm(term, otherWords)),
    );
    if (scores.every((score) => score > 0)) {
      hits.push({ article, score: scores.reduce((sum, score) => sum + score, 0) });
    }
  }
  return hits
    .sort((a, b) => b.score - a.score || b.article.publishedAt - a.article.publishedAt)
    .map((hit) => hit.article);
}
