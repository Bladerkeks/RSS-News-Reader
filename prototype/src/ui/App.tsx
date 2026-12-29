import { useEffect, useRef, useState } from 'react';
import { sampleFeedGateway } from '../data/sampleData.ts';
import { suggestions } from '../data/suggestedSources.ts';
import { learningProgress } from '../domain/preferences.ts';
import { missingSuggestions } from '../domain/suggestions.ts';
import { shouldRefresh } from '../domain/refreshPolicy.ts';
import type { RefreshTrigger } from '../domain/refreshPolicy.ts';
import type { Category, Source } from '../domain/types.ts';
import { appReducer } from '../state/appState.ts';
import type { AppState } from '../state/appState.ts';
import { ALL_NEWS } from '../state/selectors.ts';
import type { Scope } from '../state/selectors.ts';
import { CategoryDrawer } from './components/CategoryDrawer.tsx';
import { Dialog } from './components/Dialog.tsx';
import { SourceDialog, CategoryNameDialog } from './components/dialogs.tsx';
import { Icon } from './components/Icon.tsx';
import type { IconName } from './components/Icon.tsx';
import { PROTOTYPE_THRESHOLD } from './config.ts';
import { countLabel } from './format.ts';
import { createInitialState, useAppStore } from './hooks/useAppStore.ts';
import type { SwipeDirection } from './hooks/useSwipe.ts';
import { useLayout } from './hooks/useLayout.ts';
import { useToast } from './hooks/useToast.ts';
import { BrowserScreen } from './screens/BrowserScreen.tsx';
import { FeedScreen } from './screens/FeedScreen.tsx';
import { SavedScreen } from './screens/SavedScreen.tsx';
import { SettingsScreen } from './screens/SettingsScreen.tsx';
import { SourcesScreen } from './screens/SourcesScreen.tsx';

const HOUR_MS = 3_600_000;

type Tab = 'news' | 'saved' | 'sources' | 'settings';
const TABS: [Tab, string, IconName][] = [
  ['news', 'News', 'news'],
  ['saved', 'Leseliste', 'bookmark'],
  ['sources', 'Quellen', 'feeds'],
  ['settings', 'Einstellungen', 'settings'],
];

type OpenDialog =
  | { kind: 'addSource'; categoryId: string | null }
  | { kind: 'editSource'; source: Source }
  | { kind: 'categoryName'; category: Category | null }
  | { kind: 'confirm'; title: string; text: string; submitLabel: string; onConfirm: () => void };

const nowOf = (state: AppState) => Date.now() + state.simulation.clockOffsetMs;

export function App() {
  const { state, dispatch } = useAppStore();
  const { toast, show, hide } = useToast();
  const [tab, setTab] = useState<Tab>('news');
  const [scope, setScope] = useState<Scope>(ALL_NEWS);
  const app = useRef<HTMLDivElement>(null);
  const layout = useLayout(app);
  const isDocked = layout === 'expanded';
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const isMenuOpen = isDocked ? isSidebarOpen : isDrawerOpen;
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [openArticleId, setOpenArticleId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasOpened = useRef(false);
  const now = nowOf(state);

  const refresh = async (trigger: RefreshTrigger, current: AppState = state) => {
    const at = nowOf(current);
    const { settings, lastRefreshAt, simulation } = current;
    if (
      !shouldRefresh({ trigger, network: simulation.network, settings, lastRefreshAt, now: at })
    ) {
      show(
        simulation.network === 'none'
          ? 'Keine Verbindung, es wird nichts geladen'
          : 'Im Hintergrund nichts geladen, die Einstellung verlangt WLAN oder ist aus',
      );
      return;
    }
    setIsRefreshing(true);
    try {
      const articles = await sampleFeedGateway.fetchNew(current, at);
      dispatch({ type: 'articlesRefreshed', articles, now: at });
      show(
        articles.length > 0
          ? `${countLabel(articles.length, 'neue News', 'neue News')} geladen`
          : 'Keine neuen News',
      );
    } catch {
      show('Aktualisieren fehlgeschlagen, bitte später erneut versuchen');
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (hasOpened.current) return;
    hasOpened.current = true;
    void refresh('open');
  }, []);

  const swipe = (articleId: string, direction: SwipeDirection) => {
    const action = { type: 'articleSwiped', articleId, direction, now } as const;
    const wasReady = learningProgress(state.ratings, PROTOTYPE_THRESHOLD).ready;
    const isReady = learningProgress(appReducer(state, action).ratings, PROTOTYPE_THRESHOLD).ready;
    dispatch(action);
    const label = direction === 'right' ? 'In der Leseliste' : 'Nicht interessant';
    show(!wasReady && isReady ? `${label}. „Für dich“ ist jetzt aktiv` : label, true);
  };

  const addSource = async (draft: Omit<Source, 'id'>) => {
    setDialog(null);
    const source = { ...draft, id: `source-${crypto.randomUUID()}` };
    const isOffline = state.simulation.network === 'none';
    const articles = isOffline ? [] : await sampleFeedGateway.fetchInitial(source, now);
    dispatch({ type: 'sourceAdded', source, articles });
    // Aus der Ansicht einer einzelnen Quelle heraus wäre die neue sonst nicht zu sehen.
    if (scope.sourceId) setScope({ categoryId: source.categoryId, sourceId: null });
    show(
      isOffline
        ? `${source.name} hinzugefügt, News folgen mit der nächsten Verbindung`
        : `${source.name} hinzugefügt`,
    );
  };

  const saveCategoryName = (category: Category | null, name: string) => {
    setDialog(null);
    if (category) {
      dispatch({ type: 'categoryRenamed', categoryId: category.id, name });
      return;
    }
    const id = `category-${crypto.randomUUID()}`;
    dispatch({ type: 'categoryAdded', category: { id, name } });
    setScope({ categoryId: id, sourceId: null });
    setTab('news');
  };

  const confirm = (title: string, text: string, submitLabel: string, onConfirm: () => void) =>
    setDialog({ kind: 'confirm', title, text, submitLabel, onConfirm });

  const deleteCategory = (category: Category) => {
    const count = state.sources.filter((source) => source.categoryId === category.id).length;
    confirm(
      `${category.name} löschen?`,
      `Damit entfernst du auch ${countLabel(count, 'Quelle', 'Quellen')} und deren News, auch aus der Leseliste.`,
      'Löschen',
      () => {
        if (scope.categoryId === category.id) setScope(ALL_NEWS);
        dispatch({ type: 'categoryDeleted', categoryId: category.id });
      },
    );
  };

  const advanceHour = () => {
    const action = { type: 'clockAdvanced', ms: HOUR_MS } as const;
    dispatch(action);
    void refresh('background', appReducer(state, action));
  };

  const openArticle = (articleId: string) => {
    hide();
    dispatch({ type: 'articleOpened', articleId, now });
    setOpenArticleId(articleId);
  };

  const article = state.articles.find((entry) => entry.id === openArticleId);
  const articleSource = state.sources.find((entry) => entry.id === article?.sourceId);
  const savedCount = Object.values(state.status).filter((status) => status === 'saved').length;

  const hasOverlay = dialog !== null || article !== undefined;
  const isCovered = hasOverlay || (isDrawerOpen && !isDocked);

  return (
    <div ref={app} className="app" data-layout={layout}>
      <div className="screen" key={tab} inert={isCovered}>
        {tab === 'news' && (
          <FeedScreen
            state={state}
            now={now}
            scope={scope}
            isRefreshing={isRefreshing}
            isMenuOpen={isMenuOpen}
            onToggleCategories={() => {
              hide();
              if (isDocked) setIsSidebarOpen(!isSidebarOpen);
              else setIsDrawerOpen(true);
            }}
            onAddSource={() => setDialog({ kind: 'addSource', categoryId: scope.categoryId })}
            onRefresh={() => void refresh('manual')}
            onOpen={openArticle}
            onSwipe={swipe}
            onMarkRead={(articleIds) => {
              dispatch({ type: 'articlesMarkedRead', articleIds });
              show('Alle als gelesen markiert');
            }}
          />
        )}
        {tab === 'saved' && (
          <SavedScreen
            state={state}
            now={now}
            onOpen={openArticle}
            onRemove={(articleId) => {
              dispatch({ type: 'savedArticleRemoved', articleId });
              show('Aus der Leseliste entfernt');
            }}
          />
        )}
        {tab === 'sources' && (
          <SourcesScreen
            categories={state.categories}
            sources={state.sources}
            onAddCategory={() => setDialog({ kind: 'categoryName', category: null })}
            onAddSource={(id) => setDialog({ kind: 'addSource', categoryId: id })}
            onRename={(category) => setDialog({ kind: 'categoryName', category })}
            onDeleteCategory={deleteCategory}
            onEditSource={(source) => setDialog({ kind: 'editSource', source })}
            missingCount={missingSuggestions(state, suggestions).sources.length}
            onAddSuggestions={() => {
              dispatch({ type: 'suggestionsAdded', ...suggestions });
              show('Vorschläge ergänzt');
            }}
            onDeleteSource={(source) =>
              confirm(
                `${source.name} löschen?`,
                'Die News dieser Quelle verschwinden, auch aus der Leseliste.',
                'Löschen',
                () => {
                  if (scope.sourceId === source.id) setScope({ ...scope, sourceId: null });
                  dispatch({ type: 'sourceDeleted', sourceId: source.id });
                },
              )
            }
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            state={state}
            now={now}
            onChange={(settings) => dispatch({ type: 'settingsChanged', settings })}
            onResetPreferences={() =>
              confirm(
                'Präferenzen löschen?',
                'Alle Bewertungen werden entfernt und die App lernt von vorn. Leseliste, Quellen und Kategorien bleiben erhalten.',
                'Löschen',
                () => {
                  dispatch({ type: 'preferencesReset' });
                  show('Präferenzen gelöscht');
                },
              )
            }
            onNetwork={(network) => dispatch({ type: 'networkSimulated', network })}
            onAdvanceHour={advanceHour}
            onReopen={() => {
              setTab('news');
              void refresh('open');
            }}
            onRestart={() => {
              dispatch({ type: 'stateReplaced', state: createInitialState() });
              setScope(ALL_NEWS);
              show('Prototyp zurückgesetzt');
            }}
          />
        )}
      </div>

      <nav className="tabs" aria-label="Hauptnavigation" inert={isCovered}>
        {TABS.map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            aria-current={id === tab ? 'page' : undefined}
            onClick={() => {
              hide();
              setTab(id);
            }}
          >
            <Icon name={icon} />
            {label}
            {id === 'saved' && savedCount > 0 && <span className="badge">{savedCount}</span>}
          </button>
        ))}
      </nav>

      <CategoryDrawer
        state={state}
        scope={scope}
        isOpen={isMenuOpen && tab === 'news'}
        isCovered={hasOverlay}
        isDocked={isDocked}
        onSelect={(selected) => {
          setScope(selected);
          setIsDrawerOpen(false);
        }}
        onAddCategory={() => {
          setIsDrawerOpen(false);
          setDialog({ kind: 'categoryName', category: null });
        }}
        onClose={() => setIsDrawerOpen(false)}
      />

      {article && articleSource && (
        <BrowserScreen
          article={article}
          source={articleSource}
          isSaved={state.status[article.id] === 'saved'}
          onSave={() => swipe(article.id, 'right')}
          onClose={() => setOpenArticleId(null)}
        />
      )}

      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            {toast.text}
            {toast.canUndo && state.undo && (
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'swipeUndone' });
                  hide();
                }}
              >
                Rückgängig
              </button>
            )}
          </div>
        )}
      </div>

      {dialog?.kind === 'addSource' && (
        <SourceDialog
          source={null}
          categories={state.categories}
          sources={state.sources}
          initialCategoryId={dialog.categoryId}
          onSave={(source) => void addSource(source)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'editSource' && (
        <SourceDialog
          source={dialog.source}
          categories={state.categories}
          sources={state.sources}
          initialCategoryId={dialog.source.categoryId}
          onSave={(draft) => {
            const source = { ...draft, id: dialog.source.id };
            if (scope.sourceId === source.id) setScope({ ...scope, categoryId: source.categoryId });
            dispatch({ type: 'sourceUpdated', source });
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'categoryName' && (
        <CategoryNameDialog
          category={dialog.category}
          categories={state.categories}
          onSave={(name) => saveCategoryName(dialog.category, name)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'confirm' && (
        <Dialog
          title={dialog.title}
          submitLabel={dialog.submitLabel}
          danger
          onSubmit={() => {
            dialog.onConfirm();
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        >
          <p>{dialog.text}</p>
        </Dialog>
      )}
    </div>
  );
}
