import * as SQLite from 'expo-sqlite';
import { Repository } from './repository.ts';
import type { SqlDb, SqlValue } from './sql.ts';

function wrap(db: SQLite.SQLiteDatabase): SqlDb {
  const over = (target: SQLite.SQLiteDatabase): SqlDb => ({
    exec: (sql) => target.execAsync(sql),
    run: async (sql, params = []) => {
      await target.runAsync(sql, params);
    },
    all: <T>(sql: string, params: SqlValue[] = []) => target.getAllAsync<T>(sql, params),
    // Innerhalb einer Transaktion gibt es keine weitere; die Arbeit läuft in derselben.
    transaction: (work) =>
      target === db ? db.withExclusiveTransactionAsync((tx) => work(over(tx))) : work(over(target)),
  });
  return over(db);
}

let opened: Promise<Repository> | null = null;

/** Eine gemeinsame Verbindung für Oberfläche und Hintergrundaufgabe. */
export function openRepository(): Promise<Repository> {
  opened ??= (async () => {
    const native = await SQLite.openDatabaseAsync('rss-reader.db');
    await native.execAsync('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    const repository = new Repository(wrap(native));
    await repository.open();
    return repository;
  })();
  return opened;
}
