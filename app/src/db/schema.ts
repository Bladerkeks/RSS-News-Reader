import type { SqlDb } from './sql.ts';

/** Jeder Eintrag hebt die Datenbank um eine Version; bestehende Einträge nie ändern. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE TABLE sources (
    id TEXT PRIMARY KEY NOT NULL,
    category_id TEXT NOT NULL,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE TABLE articles (
    id TEXT PRIMARY KEY NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    url TEXT NOT NULL,
    published_at INTEGER NOT NULL,
    status TEXT,
    is_read INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX articles_source ON articles (source_id);
  CREATE TABLE ratings (
    article_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    at INTEGER NOT NULL,
    features TEXT NOT NULL,
    PRIMARY KEY (article_id, kind)
  );
  CREATE TABLE fetch_info (
    source_id TEXT PRIMARY KEY NOT NULL,
    etag TEXT,
    last_modified TEXT,
    last_success_at INTEGER,
    failures INTEGER NOT NULL,
    last_error TEXT
  );
  CREATE TABLE meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  'ALTER TABLE fetch_info ADD COLUMN durations TEXT;',
  'ALTER TABLE sources ADD COLUMN muted INTEGER NOT NULL DEFAULT 0;',
  'ALTER TABLE categories ADD COLUMN muted INTEGER NOT NULL DEFAULT 0;',
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export async function migrate(db: SqlDb): Promise<void> {
  const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current > SCHEMA_VERSION) {
    throw new Error(`Datenbank ist neuer (${current}) als die App (${SCHEMA_VERSION})`);
  }
  for (let version = current; version < SCHEMA_VERSION; version += 1) {
    await db.transaction(async (tx) => {
      await tx.exec(MIGRATIONS[version] ?? '');
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
