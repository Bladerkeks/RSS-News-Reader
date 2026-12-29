import type { AppState } from '../state/appState.ts';
import type { Article, Source } from '../domain/types.ts';

/**
 * Grenze zur Außenwelt. In der Android-App ersetzt eine Umsetzung mit
 * echtem Abruf und RSS-/Atom-Parser die Beispieldaten.
 */
export interface FeedGateway {
  fetchNew(state: AppState, now: number): Promise<Article[]>;
  fetchInitial(source: Source, now: number): Promise<Article[]>;
}
