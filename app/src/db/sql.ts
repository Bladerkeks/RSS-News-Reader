/** Kleinste Schnittstelle zur Datenbank; expo-sqlite in der App, node:sqlite in Tests. */
export interface SqlDb {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Alles oder nichts; bei einem Fehler bleibt die Datenbank unverändert. */
  transaction(work: (tx: SqlDb) => Promise<void>): Promise<void>;
}

export type SqlValue = string | number | null;
