import { extractFeatures } from '../domain/preferences.ts';
import { missingSuggestions } from '../domain/suggestions.ts';
import type {
  Article,
  ArticleStatus,
  Category,
  Rating,
  Settings,
  Source,
  SourceFetchInfo,
} from '../domain/types.ts';

export const STATE_VERSION = 1;

export interface SourceFetchResult {
  sourceId: string;
  info: SourceFetchInfo;
}
const DAY_MS = 86_400_000;

/** Wie lange News bleiben, nach der Einstellung. */
export function maxAgeMs(settings: Settings): number {
  return settings.maxAgeDays * DAY_MS;
}

interface UndoEntry {
  articleId: string;
  previousStatus: ArticleStatus | null;
  previousRatings: Rating[];
}

export interface AppState {
  version: typeof STATE_VERSION;
  categories: Category[];
  sources: Source[];
  articles: Article[];
  status: Record<string, ArticleStatus>;
  readIds: string[];
  ratings: Rating[];
  settings: Settings;
  lastRefreshAt: number;
  refreshCount: number;
  undo: UndoEntry | null;
  /** true, sobald die Startvorschläge einmal angelegt wurden; Gelöschtes kommt nicht von selbst zurück. */
  hasSuggestions?: boolean;
  /** Abrufzustand je Quelle (ETag, Fehler); fehlt für Quellen, die noch nie geladen wurden. */
  fetchInfo: Record<string, SourceFetchInfo>;
}

export type AppAction =
  | { type: 'articleOpened'; articleId: string; now: number }
  | { type: 'articleSwiped'; articleId: string; direction: 'left' | 'right'; now: number }
  | { type: 'swipeUndone' }
  | { type: 'savedArticleRemoved'; articleId: string }
  | { type: 'articlesMarkedRead'; articleIds: string[] }
  | { type: 'categoryAdded'; category: Category }
  | { type: 'categoryRenamed'; categoryId: string; name: string }
  | { type: 'categoryDeleted'; categoryId: string }
  | { type: 'sourceAdded'; source: Source; articles: Article[] }
  | { type: 'sourceUpdated'; source: Source }
  | { type: 'sourceMuted'; sourceId: string; muted: boolean }
  | { type: 'categoryMuted'; categoryId: string; muted: boolean }
  | { type: 'articlesExpired'; now: number }
  | { type: 'suggestionsAdded'; categories: Category[]; sources: Source[] }
  | { type: 'sourcesImported'; categories: Category[]; sources: Source[] }
  | { type: 'sourceDeleted'; sourceId: string }
  | { type: 'sourceRepaired'; source: Source; articles: Article[]; info: SourceFetchInfo }
  | { type: 'settingsChanged'; settings: Partial<Settings> }
  | { type: 'preferencesReset' }
  | { type: 'articlesArrived'; articles: Article[] }
  | { type: 'articlesRefreshed'; articles: Article[]; now: number }
  | { type: 'sourcesFetched'; results: SourceFetchResult[]; now: number }
  | { type: 'stateReplaced'; state: AppState };

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'articleOpened': {
      const alreadyCounted = state.ratings.some(
        (rating) => rating.articleId === action.articleId && rating.kind === 'open',
      );
      const rating = alreadyCounted
        ? null
        : createRating(state, action.articleId, 'open', action.now);
      return {
        ...state,
        readIds: union(state.readIds, [action.articleId]),
        ratings: rating ? [...state.ratings, rating] : state.ratings,
      };
    }
    case 'articleSwiped': {
      const { articleId, direction, now } = action;
      const rating = createRating(
        state,
        articleId,
        direction === 'right' ? 'like' : 'dislike',
        now,
      );
      if (!rating) return state;
      const isSwipeOfArticle = (entry: Rating) =>
        entry.articleId === articleId && entry.kind !== 'open';
      return {
        ...state,
        status: { ...state.status, [articleId]: direction === 'right' ? 'saved' : 'hidden' },
        ratings: [...state.ratings.filter((entry) => !isSwipeOfArticle(entry)), rating],
        undo: {
          articleId,
          previousStatus: state.status[articleId] ?? null,
          previousRatings: state.ratings.filter(isSwipeOfArticle),
        },
      };
    }
    case 'swipeUndone': {
      if (!state.undo) return state;
      const { articleId, previousStatus, previousRatings } = state.undo;
      const status = { ...state.status };
      if (previousStatus) status[articleId] = previousStatus;
      else delete status[articleId];
      const others = state.ratings.filter(
        (entry) => entry.articleId !== articleId || entry.kind === 'open',
      );
      return { ...state, status, ratings: [...others, ...previousRatings], undo: null };
    }
    case 'savedArticleRemoved':
      return {
        ...state,
        status: { ...state.status, [action.articleId]: 'done' },
        undo: null,
      };
    case 'articlesMarkedRead':
      return { ...state, readIds: union(state.readIds, action.articleIds) };
    case 'categoryAdded':
      return { ...state, categories: [...state.categories, action.category] };
    case 'categoryRenamed':
      return {
        ...state,
        categories: state.categories.map((category) =>
          category.id === action.categoryId ? { ...category, name: action.name } : category,
        ),
      };
    case 'categoryMuted':
      return {
        ...state,
        categories: state.categories.map((category) =>
          category.id === action.categoryId ? { ...category, muted: action.muted } : category,
        ),
      };
    case 'articlesExpired':
      return removeExpired(state, action.now);
    case 'categoryDeleted': {
      const removed = state.sources.filter((source) => source.categoryId === action.categoryId);
      return {
        ...removeSources(state, new Set(removed.map((source) => source.id))),
        categories: state.categories.filter((category) => category.id !== action.categoryId),
      };
    }
    case 'sourceAdded':
      return {
        ...state,
        sources: [...state.sources, action.source],
        articles: [...state.articles, ...action.articles],
      };
    case 'sourceUpdated':
      return {
        ...state,
        // Neue Adresse: gespeicherte Validatoren und Fehler gelten nicht mehr.
        fetchInfo: withoutUrlState(state, action.source),
        sources: state.sources.map((source) =>
          source.id === action.source.id ? action.source : source,
        ),
      };
    case 'sourceMuted':
      return {
        ...state,
        sources: state.sources.map((source) =>
          source.id === action.sourceId ? { ...source, muted: action.muted } : source,
        ),
      };
    case 'suggestionsAdded': {
      const missing = missingSuggestions(state, action);
      return {
        ...state,
        categories: [...state.categories, ...missing.categories],
        sources: [...state.sources, ...missing.sources],
        hasSuggestions: true,
      };
    }
    case 'sourcesImported': {
      const missing = missingSuggestions(state, action);
      return {
        ...state,
        categories: [...state.categories, ...missing.categories],
        sources: [...state.sources, ...missing.sources],
      };
    }
    case 'sourceRepaired': {
      // Inzwischen gelöschte Quellen bleiben gelöscht.
      if (!state.sources.some((source) => source.id === action.source.id)) return state;
      const known = new Set(state.articles.map((article) => article.id));
      return {
        ...state,
        sources: state.sources.map((source) =>
          source.id === action.source.id ? action.source : source,
        ),
        articles: [...state.articles, ...action.articles.filter((entry) => !known.has(entry.id))],
        fetchInfo: { ...state.fetchInfo, [action.source.id]: action.info },
      };
    }
    case 'sourceDeleted':
      return removeSources(state, new Set([action.sourceId]));
    case 'settingsChanged': {
      const settings = { ...state.settings, ...action.settings };
      // Bei längerer Aufbewahrung müssen die Feeds wieder ganz kommen, nicht nur „unverändert“.
      const fetchInfo =
        settings.maxAgeDays > state.settings.maxAgeDays
          ? withoutValidators(state.fetchInfo)
          : state.fetchInfo;
      return { ...state, settings, fetchInfo };
    }
    case 'preferencesReset':
      return { ...state, ratings: [], undo: null };
    case 'articlesArrived': {
      // Zwischenstand eines laufenden Abrufs; Quellen können inzwischen gelöscht sein.
      const known = new Set(state.articles.map((article) => article.id));
      const sources = new Set(state.sources.map((source) => source.id));
      const incoming = action.articles.filter(
        (article) => !known.has(article.id) && sources.has(article.sourceId),
      );
      return { ...state, articles: [...state.articles, ...incoming] };
    }
    case 'articlesRefreshed': {
      const known = new Set(state.articles.map((article) => article.id));
      const incoming = action.articles.filter((article) => !known.has(article.id));
      return {
        ...removeExpired({ ...state, articles: [...state.articles, ...incoming] }, action.now),
        lastRefreshAt: action.now,
        refreshCount: state.refreshCount + 1,
      };
    }
    case 'sourcesFetched': {
      const fetchInfo = { ...state.fetchInfo };
      for (const result of action.results) {
        if (state.sources.some((source) => source.id === result.sourceId)) {
          fetchInfo[result.sourceId] = result.info;
        }
      }
      return { ...state, fetchInfo };
    }
    case 'stateReplaced':
      return action.state;
  }
}

function createRating(
  state: AppState,
  articleId: string,
  kind: Rating['kind'],
  at: number,
): Rating | null {
  const article = state.articles.find((entry) => entry.id === articleId);
  const source = state.sources.find((entry) => entry.id === article?.sourceId);
  if (!article || !source) return null;
  return { articleId, kind, at, features: extractFeatures(article, source) };
}

/** Gibt denselben Zustand zurück, wenn nichts zu alt ist. */
function removeExpired(state: AppState, now: number): AppState {
  const limit = now - maxAgeMs(state.settings);
  const keep = (article: Article) =>
    article.publishedAt > limit || state.status[article.id] === 'saved';
  return state.articles.every(keep) ? state : keepArticles(state, keep);
}

function withoutValidators(
  fetchInfo: Record<string, SourceFetchInfo>,
): Record<string, SourceFetchInfo> {
  return Object.fromEntries(
    Object.entries(fetchInfo).map(([id, info]) => [
      id,
      { ...info, etag: null, lastModified: null },
    ]),
  );
}

function removeSources(state: AppState, sourceIds: ReadonlySet<string>): AppState {
  return {
    ...keepArticles(state, (article) => !sourceIds.has(article.sourceId)),
    sources: state.sources.filter((source) => !sourceIds.has(source.id)),
    fetchInfo: Object.fromEntries(
      Object.entries(state.fetchInfo).filter(([id]) => !sourceIds.has(id)),
    ),
  };
}

/** Entfernt Artikel samt Lesestatus. Bewertungen bleiben als Lerngrundlage erhalten. */
function keepArticles(state: AppState, keep: (article: Article) => boolean): AppState {
  const articles = state.articles.filter(keep);
  const ids = new Set(articles.map((article) => article.id));
  return {
    ...state,
    articles,
    readIds: state.readIds.filter((id) => ids.has(id)),
    status: Object.fromEntries(Object.entries(state.status).filter(([id]) => ids.has(id))),
    undo: state.undo && ids.has(state.undo.articleId) ? state.undo : null,
  };
}

function withoutUrlState(state: AppState, updated: Source): Record<string, SourceFetchInfo> {
  const previous = state.sources.find((source) => source.id === updated.id);
  if (!previous || previous.url === updated.url) return state.fetchInfo;
  return Object.fromEntries(Object.entries(state.fetchInfo).filter(([id]) => id !== updated.id));
}

function union(current: string[], added: string[]): string[] {
  return [...new Set([...current, ...added])];
}
