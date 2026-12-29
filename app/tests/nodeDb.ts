import { DatabaseSync } from 'node:sqlite';
import type { SqlDb, SqlValue } from '../src/db/sql.ts';

/** Gleiche Schnittstelle wie in der App, aber mit node:sqlite im Arbeitsspeicher. */
export function memoryDb(): SqlDb {
  const native = new DatabaseSync(':memory:');
  const db: SqlDb = {
    exec: async (sql) => void native.exec(sql),
    run: async (sql, params: SqlValue[] = []) => void native.prepare(sql).run(...params),
    all: async <T>(sql: string, params: SqlValue[] = []) =>
      native
        .prepare(sql)
        .all(...params)
        .map((row) => ({ ...row })) as T[],
    transaction: async (work) => {
      native.exec('BEGIN');
      try {
        await work(db);
        native.exec('COMMIT');
      } catch (error) {
        native.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return db;
}
