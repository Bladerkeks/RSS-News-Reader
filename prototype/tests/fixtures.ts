import type { AppState } from '../src/state/appState.ts';
import type { Article, Source } from '../src/domain/types.ts';

export const NOW = Date.UTC(2026, 11, 29, 8);
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export const sources: Source[] = [
  { id: 'ai-1', categoryId: 'ai', name: 'Modellwerk', url: 'https://modellwerk.example/feed' },
  { id: 'game-1', categoryId: 'gaming', name: 'Pixelkurier', url: 'https://pixelkurier.example/' },
];

export function article(id: string, overrides: Partial<Article> = {}): Article {
  return {
    id,
    sourceId: 'ai-1',
    title: `Titel ${id}`,
    summary: '',
    url: `https://modellwerk.example/${id}`,
    publishedAt: NOW - HOUR,
    ...overrides,
  };
}

export function createState(overrides: Partial<AppState> = {}): AppState {
  return {
    version: 1,
    categories: [
      { id: 'ai', name: 'AI' },
      { id: 'gaming', name: 'Gaming' },
    ],
    sources,
    articles: [article('a'), article('b'), article('g', { sourceId: 'game-1' })],
    status: {},
    readIds: [],
    ratings: [],
    settings: { backgroundRefresh: 'wifi', intervalHours: 1 },
    lastRefreshAt: NOW,
    refreshCount: 0,
    undo: null,
    simulation: { network: 'wifi', clockOffsetMs: 0 },
    ...overrides,
  };
}

export const sourceMap = new Map(sources.map((source) => [source.id, source]));
