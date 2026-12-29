import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { buildModel, learningProgress } from '../../domain/preferences.ts';
import { searchArticles } from '../../domain/search.ts';
import { sortArticles } from '../../domain/sorting.ts';
import type { Article, SortMode } from '../../domain/types.ts';
import type { AppState } from '../../state/appState.ts';
import { ALL_NEWS, isInScope } from '../../state/selectors.ts';
import type { Scope } from '../../state/selectors.ts';
import { ArticleCard } from '../components/ArticleCard.tsx';
import { Icon } from '../components/Icon.tsx';
import { PROTOTYPE_THRESHOLD } from '../config.ts';
import { countLabel, formatAge } from '../format.ts';
import type { SwipeDirection } from '../hooks/useSwipe.ts';

const SORT_LABELS: Record<SortMode, string> = {
  forYou: 'Für dich',
  newest: 'Neueste zuerst',
  oldest: 'Älteste zuerst',
  topic: 'Nach Thema',
  source: 'Nach Quelle',
};
const SORT_MODES = Object.keys(SORT_LABELS) as SortMode[];

interface Props {
  state: AppState;
  now: number;
  scope: Scope;
  isRefreshing: boolean;
  isMenuOpen: boolean;
  onToggleCategories: () => void;
  onAddSource: () => void;
  onRefresh: () => void;
  onOpen: (articleId: string) => void;
  onSwipe: (articleId: string, direction: SwipeDirection) => void;
  onMarkRead: (articleIds: string[]) => void;
}

export function FeedScreen(props: Props) {
  const { state, now, scope } = props;
  const { categoryId, sourceId } = scope;
  const [sort, setSort] = useState<SortMode>('forYou');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [searchAll, setSearchAll] = useState(false);

  const sources = useMemo(
    () => new Map(state.sources.map((source) => [source.id, source])),
    [state.sources],
  );
  const categories = useMemo(
    () => new Map(state.categories.map((category) => [category.id, category])),
    [state.categories],
  );
  const scopeName =
    (sourceId && sources.get(sourceId)?.name) ||
    (categoryId && categories.get(categoryId)?.name) ||
    null;
  const progress = learningProgress(state.ratings, PROTOTYPE_THRESHOLD);

  const inbox = state.articles.filter((article) => !state.status[article.id]);

  // Die Reihenfolge bleibt beim Swipen stehen, damit keine Kachel unter dem Finger springt.
  // Deshalb fehlen Bewertungen, Lesestatus und Uhrzeit bewusst in den Abhängigkeiten.
  const order = useMemo(() => {
    const candidates = inbox.filter(
      (article) =>
        isInScope(article, scope, sources) && !(unreadOnly && state.readIds.includes(article.id)),
    );
    const model = progress.ready ? buildModel(state.ratings, now) : null;
    const context = { sources, categories: state.categories, model, now };
    return sortArticles(candidates, sort, context).map((article) => article.id);
  }, [
    categoryId,
    sourceId,
    sort,
    unreadOnly,
    progress.ready,
    state.articles,
    sources,
    state.categories,
  ]);

  const isSearching = query !== null;
  const searchScope = searchAll ? ALL_NEWS : scope;
  const byId = new Map(inbox.map((article) => [article.id, article]));
  const listed = order.flatMap((id) => byId.get(id) ?? []);
  // Nach Rückgängig kann ein Artikel fehlen, der beim Sortieren schon weggewischt war.
  const restored = inbox.filter(
    (article) =>
      isInScope(article, scope, sources) &&
      !order.includes(article.id) &&
      !(unreadOnly && state.readIds.includes(article.id)),
  );
  const visible = isSearching
    ? searchArticles(
        query,
        state.articles.filter(
          (article) =>
            isInScope(article, searchScope, sources) &&
            state.status[article.id] !== 'hidden' &&
            state.status[article.id] !== 'done',
        ),
        { sources, categories },
      )
    : [...restored, ...listed];

  const scopedSources = state.sources.filter((source) =>
    sourceId ? source.id === sourceId : categoryId === null || source.categoryId === categoryId,
  );
  const hasArticles = state.articles.some((article) => isInScope(article, scope, sources));
  const groupOf = (article: Article): string | null => {
    if (isSearching) return null;
    const source = sources.get(article.sourceId);
    if (sort === 'source') return source?.name ?? null;
    if (sort === 'topic') return categories.get(source?.categoryId ?? '')?.name ?? null;
    return null;
  };

  return (
    <>
      <header className="bar">
        {isSearching ? (
          <>
            <button
              type="button"
              className="icon-button"
              aria-label="Suche schließen"
              onClick={() => setQuery(null)}
            >
              <Icon name="back" />
            </button>
            <input
              id="search"
              type="search"
              className="search"
              autoFocus
              autoComplete="off"
              aria-label="News durchsuchen"
              placeholder={scopeName && !searchAll ? `In ${scopeName} suchen` : 'Alles durchsuchen'}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </>
        ) : (
          <>
            <button
              type="button"
              className="icon-button"
              aria-label={props.isMenuOpen ? 'Kategorien einklappen' : 'Kategorien ausklappen'}
              aria-expanded={props.isMenuOpen}
              onClick={props.onToggleCategories}
            >
              <Icon name="menu" />
            </button>
            <h1>{scopeName ?? 'Alle News'}</h1>
            <button
              type="button"
              className={props.isRefreshing ? 'icon-button spinning' : 'icon-button'}
              aria-label="Aktualisieren"
              disabled={props.isRefreshing}
              onClick={props.onRefresh}
            >
              <Icon name="refresh" />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Suchen"
              onClick={() => {
                setSearchAll(false);
                setQuery('');
              }}
            >
              <Icon name="search" />
            </button>
          </>
        )}
      </header>

      {isSearching && scopeName && (
        <div className="chips" role="group" aria-label="Suchbereich">
          <Chip isActive={!searchAll} onClick={() => setSearchAll(false)}>
            {scopeName}
          </Chip>
          <Chip isActive={searchAll} onClick={() => setSearchAll(true)}>
            Alle Kategorien
          </Chip>
        </div>
      )}

      <main className="scroll-area">
        {!isSearching && (
          <>
            <div className="toolbar">
              <select
                id="sort"
                aria-label="Sortierung"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortMode)}
              >
                {SORT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {SORT_LABELS[mode]}
                  </option>
                ))}
              </select>
              <Chip isActive={unreadOnly} onClick={() => setUnreadOnly(!unreadOnly)}>
                Ungelesen
              </Chip>
              <button
                type="button"
                className="icon-button"
                aria-label="Alle als gelesen markieren"
                title="Alle als gelesen markieren"
                disabled={visible.length === 0}
                onClick={() => props.onMarkRead(visible.map((article) => article.id))}
              >
                <Icon name="check" />
              </button>
            </div>
            <p className="status-line">
              {sort === 'forYou' && !progress.ready
                ? 'Noch nach Zeit sortiert, lernt aus deinen Swipes'
                : `Aktualisiert ${formatAge(state.lastRefreshAt, now)}`}
            </p>
          </>
        )}
        {isSearching && query.trim() !== '' && (
          <p className="status-line" role="status">
            {countLabel(visible.length, 'Treffer', 'Treffer')}
          </p>
        )}
        <ul className="list">
          {visible.map((article, index) => {
            const source = sources.get(article.sourceId);
            if (!source) return null;
            const group = groupOf(article);
            const previous = visible[index - 1];
            const showGroup = group !== null && (!previous || groupOf(previous) !== group);
            return [
              showGroup && (
                <li key={`group-${article.id}`} className="group">
                  {group}
                </li>
              ),
              <ArticleCard
                key={article.id}
                article={article}
                source={source}
                category={
                  categoryId === null || isSearching ? categories.get(source.categoryId) : undefined
                }
                isRead={state.readIds.includes(article.id)}
                isSaved={state.status[article.id] === 'saved'}
                mode="feed"
                now={now}
                onOpen={() => props.onOpen(article.id)}
                onSwipe={(direction) => props.onSwipe(article.id, direction)}
              />,
            ];
          })}
        </ul>
        {visible.length === 0 && (
          <EmptyFeed
            query={query}
            sourceNames={scopedSources.map((source) => source.name)}
            hasArticles={hasArticles}
            unreadOnly={unreadOnly}
          />
        )}
      </main>
      {!isSearching && state.categories.length > 0 && (
        <button
          type="button"
          className="fab"
          aria-label="Quelle hinzufügen"
          onClick={props.onAddSource}
        >
          <Icon name="plus" size={28} />
        </button>
      )}
    </>
  );
}

interface EmptyProps {
  query: string | null;
  sourceNames: string[];
  hasArticles: boolean;
  unreadOnly: boolean;
}

function EmptyFeed(props: EmptyProps) {
  const [title, text] = emptyText(props);
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

function emptyText(props: EmptyProps): [string, string] {
  if (props.query !== null) {
    return props.query.trim() === ''
      ? [
          'Wonach suchst du?',
          'Kleine Tippfehler sind kein Problem, zum Beispiel „Prozesor“ oder „Ruoter“.',
        ]
      : ['Nichts gefunden', 'Versuch einen kürzeren Begriff oder such in allen Kategorien.'];
  }
  if (props.sourceNames.length === 0) {
    return ['Noch keine Quellen', 'Füg über den Plus-Button deine erste Quelle hinzu.'];
  }
  if (!props.hasArticles) {
    return [
      'Quellen sind eingerichtet',
      `Der Prototyp lädt noch keine echten News. In der fertigen App erscheinen hier: ${props.sourceNames.join(', ')}.`,
    ];
  }
  return props.unreadOnly
    ? ['Alles gelesen', 'Ohne den Filter siehst du auch gelesene News.']
    : ['Alles durchgesehen', 'Sobald es neue News gibt, erscheinen sie hier.'];
}

function Chip(props: { isActive: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={props.isActive} onClick={props.onClick}>
      {props.children}
    </button>
  );
}
