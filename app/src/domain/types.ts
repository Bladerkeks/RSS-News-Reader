export interface Category {
  id: string;
  name: string;
}

export interface Source {
  /** Vorübergehend stumm: keine News anzeigen und nichts abrufen */
  muted?: boolean;
  id: string;
  categoryId: string;
  name: string;
  url: string;
}

export interface Article {
  id: string;
  sourceId: string;
  title: string;
  summary: string;
  url: string;
  /** Unix-Zeit in Millisekunden */
  publishedAt: number;
}

/** saved = Leseliste, hidden = nicht interessant, done = aus der Leseliste entfernt */
export type ArticleStatus = 'saved' | 'hidden' | 'done';

export type RatingKind = 'like' | 'dislike' | 'open';

/**
 * Merkmale werden mitgespeichert, damit Gelerntes erhalten bleibt,
 * wenn der Artikel später aufgeräumt wird.
 */
export interface Rating {
  articleId: string;
  kind: RatingKind;
  at: number;
  features: string[];
}

export type BackgroundRefresh = 'wifi' | 'any' | 'off';
export type Network = 'wifi' | 'mobile' | 'none';
export type SortMode = 'forYou' | 'newest' | 'oldest' | 'topic' | 'source';

export interface Settings {
  backgroundRefresh: BackgroundRefresh;
  intervalHours: number;
}

/** Was vom letzten Abruf einer Quelle bekannt ist; steuert bedingte Abrufe und Fehlerhinweise. */
export interface SourceFetchInfo {
  etag: string | null;
  lastModified: string | null;
  lastSuccessAt: number | null;
  /** Fehler in Folge seit dem letzten Erfolg */
  failures: number;
  lastError: string | null;
  /** Dauer der letzten Abrufe in Millisekunden, der neueste zuletzt */
  durations?: number[];
}
