import type {
  Article,
  ArticleStatus,
  Rating,
  RatingKind,
  Settings,
  SourceFetchInfo,
} from '../domain/types.ts';
import { STATE_VERSION } from '../state/appState.ts';
import type { AppState } from '../state/appState.ts';
import { migrate } from './schema.ts';
import type { SqlDb, SqlValue } from './sql.ts';

export const DEFAULT_SETTINGS: Settings = {
  backgroundRefresh: 'wifi',
  intervalHours: 1,
  maxAgeDays: 7,
};

export function createInitialState(): AppState {
  return {
    version: STATE_VERSION,
    categories: [],
    sources: [],
    articles: [],
    status: {},
    readIds: [],
    ratings: [],
    settings: DEFAULT_SETTINGS,
    lastRefreshAt: 0,
    refreshCount: 0,
    undo: null,
    fetchInfo: {},
  };
}

interface ArticleRow {
  id: string;
  source_id: string;
  title: string;
  summary: string;
  url: string;
  published_at: number;
  status: ArticleStatus | null;
  is_read: number;
}

/** Zugriff auf den gespeicherten Zustand. Die Oberfläche kennt nur AppState, nie SQL. */
export class Repository {
  private readonly db: SqlDb;

  constructor(db: SqlDb) {
    this.db = db;
  }

  async open(): Promise<void> {
    await migrate(this.db);
  }

  async load(): Promise<AppState> {
    const { db } = this;
    const [categories, sources, articles, ratings, fetchInfo, meta] = await Promise.all([
      db.all<{ id: string; name: string; muted: number }>(
        'SELECT id, name, muted FROM categories ORDER BY position',
      ),
      db.all<{ id: string; category_id: string; name: string; url: string; muted: number }>(
        'SELECT id, category_id, name, url, muted FROM sources ORDER BY position',
      ),
      db.all<ArticleRow>('SELECT * FROM articles'),
      db.all<{ article_id: string; kind: RatingKind; at: number; features: string }>(
        'SELECT * FROM ratings ORDER BY at',
      ),
      db.all<{
        source_id: string;
        etag: string | null;
        last_modified: string | null;
        last_success_at: number | null;
        failures: number;
        last_error: string | null;
        durations: string | null;
      }>('SELECT * FROM fetch_info'),
      db.all<{ key: string; value: string }>('SELECT key, value FROM meta'),
    ]);
    const values = new Map(meta.map((row) => [row.key, row.value]));
    const initial = createInitialState();
    const settings = parseJson<Partial<Settings>>(values.get('settings')) ?? {};

    return {
      ...initial,
      categories: categories.map((row) => ({
        id: row.id,
        name: row.name,
        ...(row.muted === 1 && { muted: true }),
      })),
      sources: sources.map((row) => ({
        id: row.id,
        categoryId: row.category_id,
        name: row.name,
        url: row.url,
        ...(row.muted === 1 && { muted: true }),
      })),
      articles: articles.map(toArticle),
      status: Object.fromEntries(
        articles.flatMap((row) => (row.status ? [[row.id, row.status] as const] : [])),
      ),
      readIds: articles.filter((row) => row.is_read === 1).map((row) => row.id),
      ratings: ratings.map((row) => ({
        articleId: row.article_id,
        kind: row.kind,
        at: row.at,
        features: parseJson<string[]>(row.features) ?? [],
      })),
      settings: { ...DEFAULT_SETTINGS, ...settings },
      lastRefreshAt: Number(values.get('lastRefreshAt') ?? 0),
      refreshCount: Number(values.get('refreshCount') ?? 0),
      hasSuggestions: values.get('hasSuggestions') === '1',
      fetchInfo: Object.fromEntries(
        fetchInfo.map((row): [string, SourceFetchInfo] => [
          row.source_id,
          {
            etag: row.etag,
            lastModified: row.last_modified,
            lastSuccessAt: row.last_success_at,
            failures: row.failures,
            lastError: row.last_error,
            ...(row.durations ? { durations: parseJson<number[]>(row.durations) ?? [] } : {}),
          },
        ]),
      ),
    };
  }

  /**
   * Schreibt, was sich zwischen zwei Zuständen geändert hat. Der Reducer erzeugt für
   * Unverändertes dieselben Objekte, deshalb genügt meist ein Vergleich der Verweise.
   */
  async save(previous: AppState, next: AppState): Promise<void> {
    if (previous === next) return;
    await this.db.transaction(async (db) => {
      if (previous.categories !== next.categories) {
        await db.run('DELETE FROM categories');
        for (const [index, category] of next.categories.entries()) {
          await db.run('INSERT INTO categories (id, name, position, muted) VALUES (?, ?, ?, ?)', [
            category.id,
            category.name,
            index,
            category.muted ? 1 : 0,
          ]);
        }
      }
      if (previous.sources !== next.sources) {
        await db.run('DELETE FROM sources');
        for (const [index, source] of next.sources.entries()) {
          await db.run(
            'INSERT INTO sources (id, category_id, name, url, position, muted) VALUES (?, ?, ?, ?, ?, ?)',
            [source.id, source.categoryId, source.name, source.url, index, source.muted ? 1 : 0],
          );
        }
      }
      await saveArticles(db, previous, next);
      if (previous.ratings !== next.ratings) await saveRatings(db, previous.ratings, next.ratings);
      if (previous.fetchInfo !== next.fetchInfo) await saveFetchInfo(db, next.fetchInfo);

      const meta: [string, string][] = [];
      if (previous.settings !== next.settings)
        meta.push(['settings', JSON.stringify(next.settings)]);
      if (previous.lastRefreshAt !== next.lastRefreshAt) {
        meta.push(['lastRefreshAt', String(next.lastRefreshAt)]);
      }
      if (previous.refreshCount !== next.refreshCount) {
        meta.push(['refreshCount', String(next.refreshCount)]);
      }
      if (previous.hasSuggestions !== next.hasSuggestions) {
        meta.push(['hasSuggestions', next.hasSuggestions ? '1' : '0']);
      }
      for (const [key, value] of meta) {
        await db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
      }
    });
  }
}

async function saveArticles(db: SqlDb, previous: AppState, next: AppState): Promise<void> {
  if (previous.articles !== next.articles) {
    const kept = new Set(next.articles.map((article) => article.id));
    const known = new Set(previous.articles.map((article) => article.id));
    for (const article of previous.articles) {
      if (!kept.has(article.id)) await db.run('DELETE FROM articles WHERE id = ?', [article.id]);
    }
    for (const article of next.articles) {
      if (known.has(article.id)) continue;
      await db.run(
        `INSERT OR IGNORE INTO articles (id, source_id, title, summary, url, published_at, status, is_read)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          article.id,
          article.sourceId,
          article.title,
          article.summary,
          article.url,
          article.publishedAt,
          next.status[article.id] ?? null,
          next.readIds.includes(article.id) ? 1 : 0,
        ],
      );
    }
  }
  if (previous.status !== next.status) {
    const ids = new Set([...Object.keys(previous.status), ...Object.keys(next.status)]);
    for (const id of ids) {
      if (previous.status[id] === next.status[id]) continue;
      await db.run('UPDATE articles SET status = ? WHERE id = ?', [next.status[id] ?? null, id]);
    }
  }
  if (previous.readIds !== next.readIds) {
    const before = new Set(previous.readIds);
    const after = new Set(next.readIds);
    for (const id of after) {
      if (!before.has(id)) await db.run('UPDATE articles SET is_read = 1 WHERE id = ?', [id]);
    }
    for (const id of before) {
      if (!after.has(id)) await db.run('UPDATE articles SET is_read = 0 WHERE id = ?', [id]);
    }
  }
}

async function saveRatings(
  db: SqlDb,
  before: readonly Rating[],
  after: readonly Rating[],
): Promise<void> {
  const key = (rating: Rating) => `${rating.articleId}\u0000${rating.kind}`;
  const identity = (rating: Rating) => `${key(rating)}\u0000${rating.at}`;
  const kept = new Set(after.map(identity));
  const known = new Set(before.map(identity));
  for (const rating of before) {
    if (!kept.has(identity(rating))) {
      await db.run('DELETE FROM ratings WHERE article_id = ? AND kind = ?', [
        rating.articleId,
        rating.kind,
      ]);
    }
  }
  for (const rating of after) {
    if (known.has(identity(rating))) continue;
    await db.run(
      'INSERT OR REPLACE INTO ratings (article_id, kind, at, features) VALUES (?, ?, ?, ?)',
      [rating.articleId, rating.kind, rating.at, JSON.stringify(rating.features)],
    );
  }
}

async function saveFetchInfo(db: SqlDb, fetchInfo: AppState['fetchInfo']): Promise<void> {
  await db.run('DELETE FROM fetch_info');
  for (const [sourceId, info] of Object.entries(fetchInfo)) {
    const values: SqlValue[] = [
      sourceId,
      info.etag,
      info.lastModified,
      info.lastSuccessAt,
      info.failures,
      info.lastError,
      info.durations ? JSON.stringify(info.durations) : null,
    ];
    await db.run(
      `INSERT INTO fetch_info
           (source_id, etag, last_modified, last_success_at, failures, last_error, durations)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      values,
    );
  }
}

function toArticle(row: ArticleRow): Article {
  return {
    id: row.id,
    sourceId: row.source_id,
    title: row.title,
    summary: row.summary,
    url: row.url,
    publishedAt: row.published_at,
  };
}

function parseJson<T>(text: string | undefined): T | null {
  if (text === undefined) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
