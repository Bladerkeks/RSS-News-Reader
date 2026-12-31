import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import * as WebBrowser from 'expo-web-browser';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState as RnAppState,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentNetwork } from './src/app/network';
import { pickOpmlText, shareOpml } from './src/app/opmlIo';
import { planRefresh } from './src/app/refreshPlan';
import { syncBackgroundRefresh } from './src/background/task';
import { suggestions } from './src/data/suggestedSources';
import { openRepository } from './src/db/expoDb';
import type { Repository } from './src/db/repository';
import { DEFAULT_THRESHOLD, learningProgress } from './src/domain/preferences';
import type { RefreshTrigger } from './src/domain/refreshPolicy';
import { slowSources } from './src/domain/fetchStats';
import { silentSources } from './src/domain/importReport';
import type { SilentSource } from './src/domain/importReport';
import { planImport } from './src/domain/opmlImport';
import { missingSuggestions } from './src/domain/suggestions';
import type { Article, Category, Source } from './src/domain/types';
import { discoverFeed } from './src/feeds/discover';
import { BROKEN_AFTER_FAILURES, fetchFeed } from './src/feeds/fetcher';
import { exportOpml, OpmlError, parseOpml } from './src/feeds/opml';
import { repairSources } from './src/feeds/repair';
import { appReducer, maxAgeMs } from './src/state/appState';
import { ALL_NEWS, unreadBySource, withoutMuted } from './src/state/selectors';
import type { Scope } from './src/state/selectors';
import { useAppStore } from './src/state/useAppStore';
import { CategoryDrawer, DRAWER_WIDTH } from './src/ui/components/CategoryDrawer';
import { Dialog } from './src/ui/components/Dialog';
import { CategoryNameDialog, ImportReportDialog, SourceDialog } from './src/ui/components/dialogs';
import type { SourceDraft } from './src/ui/components/dialogs';
import { ErrorBoundary } from './src/ui/components/ErrorBoundary';
import { Icon } from './src/ui/components/Icon';
import type { IconName } from './src/ui/components/Icon';
import { Toast } from './src/ui/components/Toast';
import { countLabel } from './src/ui/format';
import { useBackHandler } from './src/ui/hooks/useBackHandler';
import { useLayout } from './src/ui/hooks/useLayout';
import type { SwipeDirection } from './src/ui/hooks/useSwipe';
import { useToast } from './src/ui/hooks/useToast';
import { FeedScreen } from './src/ui/screens/FeedScreen';
import { SavedScreen } from './src/ui/screens/SavedScreen';
import { SettingsScreen } from './src/ui/screens/SettingsScreen';
import { SourcesScreen } from './src/ui/screens/SourcesScreen';
import { useTheme } from './src/ui/theme';

type Tab = 'news' | 'saved' | 'sources' | 'settings';
const TABS: [Tab, string, IconName][] = [
  ['news', 'News', 'article'],
  ['saved', 'Leseliste', 'bookmark'],
  ['sources', 'Quellen', 'rss-feed'],
  ['settings', 'Einstellungen', 'settings'],
];
const FOREGROUND_REFRESH_AFTER_MS = 2 * 60_000;

type OpenDialog =
  | { kind: 'addSource'; categoryId: string | null }
  | { kind: 'editSource'; source: Source }
  | { kind: 'categoryName'; category: Category | null }
  | { kind: 'importReport'; silent: SilentSource[]; siteUrls: Record<string, string> }
  | { kind: 'confirm'; title: string; text: string; submitLabel: string; onConfirm: () => void };

export default function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <Root />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

function Root() {
  const theme = useTheme();
  const [repository, setRepository] = useState<Repository | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    openRepository().then(setRepository, (error: unknown) =>
      setFailure(error instanceof Error ? error.message : 'Unbekannter Fehler'),
    );
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      {failure ? (
        <Centered>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '600' }}>
            Die Datenbank lässt sich nicht öffnen
          </Text>
          <Text style={{ color: theme.textMuted, textAlign: 'center' }}>{failure}</Text>
        </Centered>
      ) : repository ? (
        <Main repository={repository} />
      ) : (
        <Centered>
          <ActivityIndicator size="large" color={theme.primary} />
        </Centered>
      )}
    </View>
  );
}

function Centered(props: { children: React.ReactNode }) {
  return <View style={styles.centered}>{props.children}</View>;
}

function Main({ repository }: { repository: Repository }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { layout, width } = useLayout();
  const { toast, show, hide } = useToast();
  const reportSaveError = useCallback(
    () => show('Speichern fehlgeschlagen. Ist noch Speicherplatz frei?'),
    [show],
  );
  const { state, loadError, dispatch, reload, getState } = useAppStore(repository, reportSaveError);
  const [tab, setTab] = useState<Tab>('news');
  const [scope, setScope] = useState<Scope>(ALL_NEWS);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const runningRefresh = useRef<Promise<void> | null>(null);
  const [isRepairing, setIsRepairing] = useState(false);
  const skippedOffline = useRef(false);
  const isDocked = layout === 'expanded';
  const isReady = state !== null;

  const refresh = useCallback(
    async (trigger: RefreshTrigger) => {
      const current = getState();
      if (!current || runningRefresh.current) return;
      let finish = () => {};
      runningRefresh.current = new Promise<void>((resolve) => (finish = resolve));
      setIsRefreshing(true);
      try {
        const plan = await planRefresh(current, trigger, {
          network: currentNetwork,
          fetch: globalThis.fetch,
          now: Date.now,
          onEarly: dispatch,
        });
        skippedOffline.current = plan.status === 'skipped' && plan.reason === 'offline';
        if (plan.status === 'skipped') {
          show(
            plan.reason === 'offline'
              ? 'Keine Verbindung, es wird nichts geladen'
              : 'Im Hintergrund nichts geladen, die Einstellung verlangt WLAN oder ist aus',
          );
          return;
        }
        plan.actions.forEach(dispatch);
        const message =
          plan.newArticles > 0
            ? `${countLabel(plan.newArticles, 'neue News', 'neue News')} geladen`
            : 'Keine neuen News';
        show(
          plan.failed.length > 0
            ? `${message}. ${countLabel(plan.failed.length, 'Quelle', 'Quellen')} mit Fehler`
            : message,
        );
      } catch {
        show('Aktualisieren fehlgeschlagen, bitte später erneut versuchen');
      } finally {
        runningRefresh.current = null;
        setIsRefreshing(false);
        finish();
      }
    },
    [dispatch, getState, show],
  );

  // Erster Start: Vorschläge anlegen. Danach beim Öffnen immer laden.
  const hasStarted = useRef(false);
  useEffect(() => {
    if (!state || hasStarted.current) return;
    hasStarted.current = true;
    if (!state.hasSuggestions) dispatch({ type: 'suggestionsAdded', ...suggestions });
    void refresh('open');
  }, [state, dispatch, refresh]);

  // Zurück in den Vordergrund: Hintergrundergebnisse laden, bei Bedarf aktualisieren.
  useEffect(() => {
    const subscription = RnAppState.addEventListener('change', (status) => {
      if (status !== 'active' || !hasStarted.current) return;
      void reload().then(() => {
        const current = getState();
        if (current && Date.now() - current.lastRefreshAt > FOREGROUND_REFRESH_AFTER_MS)
          void refresh('open');
      });
    });
    return () => subscription.remove();
  }, [reload, getState, refresh]);

  // Kommt das Netz zurück, nachdem ein Abruf mangels Verbindung ausfiel, wird nachgeholt.
  useEffect(() => {
    const subscription = Network.addNetworkStateListener((network) => {
      if (network.isConnected && skippedOffline.current) void refresh('open');
    });
    return () => subscription.remove();
  }, [refresh]);

  const settings = state?.settings;
  useEffect(() => {
    if (settings) void syncBackgroundRefresh(settings);
  }, [settings]);

  const sources = state?.sources;
  const articles = state?.articles;
  const categories = state?.categories;
  const active = useMemo(
    () => withoutMuted(categories ?? [], sources ?? [], articles ?? []),
    [categories, sources, articles],
  );

  // Zu alte News entfernen: nach dem Laden, bei neuen Artikeln und geänderter Einstellung.
  const maxAgeDays = state?.settings.maxAgeDays;
  useEffect(() => {
    dispatch({ type: 'articlesExpired', now: Date.now() });
  }, [articles, maxAgeDays, dispatch]);

  const closeOverlays = useCallback(() => {
    if (isDrawerOpen) return setIsDrawerOpen(false);
    setTab('news');
  }, [isDrawerOpen]);
  useBackHandler(isReady && (isDrawerOpen || tab !== 'news'), closeOverlays);

  if (!state) {
    return (
      <Centered>
        {loadError ? (
          <Text style={{ color: theme.text, textAlign: 'center' }}>
            Die Daten lassen sich nicht laden: {loadError}
          </Text>
        ) : (
          <ActivityIndicator size="large" color={theme.primary} />
        )}
      </Centered>
    );
  }
  const now = Date.now();
  const newId = () => Crypto.randomUUID();

  const swipe = (articleId: string, direction: SwipeDirection) => {
    const action = { type: 'articleSwiped', articleId, direction, now } as const;
    const wasReady = learningProgress(state.ratings, DEFAULT_THRESHOLD).ready;
    const isNowReady = learningProgress(appReducer(state, action).ratings, DEFAULT_THRESHOLD).ready;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    dispatch(action);
    const label = direction === 'right' ? 'In der Leseliste' : 'Nicht interessant';
    show(!wasReady && isNowReady ? `${label}. „Für dich“ ist jetzt aktiv` : label, true);
  };

  const openArticle = (articleId: string) => {
    const article = state.articles.find((entry) => entry.id === articleId);
    if (!article) return;
    hide();
    dispatch({ type: 'articleOpened', articleId, now });
    WebBrowser.openBrowserAsync(article.url, {
      toolbarColor: theme.surface,
      controlsColor: theme.primary,
      showTitle: true,
      enableBarCollapsing: true,
    }).catch(() => show('Die Seite lässt sich nicht öffnen'));
  };

  const addSource = async (draft: SourceDraft): Promise<string | null> => {
    const network = await currentNetwork();
    let url = draft.url;
    let name = draft.name;
    let articles: Article[] = [];
    const id = `source-${newId()}`;
    if (network !== 'none') {
      const deps = { fetch: globalThis.fetch, now: Date.now };
      const found = await discoverFeed(draft.url, deps);
      if (!found)
        return 'Hier wurde kein Feed gefunden. Prüf die Adresse oder gib die Feed-Adresse direkt ein.';
      url = found.url;
      if (state.sources.some((entry) => entry.url === url)) return 'Diese Quelle gibt es schon.';
      const outcome = await fetchFeed(
        { id, categoryId: draft.categoryId, name, url },
        undefined,
        deps,
      );
      if (outcome.kind === 'ok') {
        articles = outcome.articles;
        // Lange Feed-Titel („… die erste Adresse für …“) sprengen die Kachel, dann bleibt es beim Host.
        if (name === parseHost(draft.url) && outcome.title && outcome.title.length <= 32) {
          name = outcome.title;
        }
      }
      const source = { id, categoryId: draft.categoryId, name, url };
      dispatch({ type: 'sourceAdded', source, articles });
      dispatch({ type: 'sourcesFetched', now, results: [{ sourceId: id, info: outcome.info }] });
    } else {
      dispatch({
        type: 'sourceAdded',
        source: { id, categoryId: draft.categoryId, name, url },
        articles,
      });
    }
    setDialog(null);
    // Aus der Ansicht einer einzelnen Quelle heraus wäre die neue sonst nicht zu sehen.
    if (scope.sourceId) setScope({ categoryId: draft.categoryId, sourceId: null });
    show(
      network === 'none'
        ? `${name} hinzugefügt, News folgen mit der nächsten Verbindung`
        : `${name} hinzugefügt`,
    );
    return null;
  };

  const saveCategoryName = (category: Category | null, name: string) => {
    setDialog(null);
    if (category) return dispatch({ type: 'categoryRenamed', categoryId: category.id, name });
    const id = `category-${newId()}`;
    dispatch({ type: 'categoryAdded', category: { id, name } });
    setScope({ categoryId: id, sourceId: null });
    setTab('news');
  };

  const confirm = (title: string, text: string, submitLabel: string, onConfirm: () => void) =>
    setDialog({ kind: 'confirm', title, text, submitLabel, onConfirm });

  const importOpml = async () => {
    try {
      const text = await pickOpmlText();
      if (text === null) return;
      // Während der Dateiauswahl kann neu geladen worden sein.
      const current = getState() ?? state;
      const plan = planImport(parseOpml(text), current.sources, newId);
      const before = current.sources.length;
      const next = appReducer(current, {
        type: 'sourcesImported',
        categories: plan.categories,
        sources: plan.sources,
      });
      dispatch({ type: 'sourcesImported', categories: plan.categories, sources: plan.sources });
      const added = next.sources.length - before;
      const notes = [
        added === 0 ? 'Nichts Neues' : `${countLabel(added, 'Quelle', 'Quellen')} importiert`,
        plan.duplicates > 0 ? `${plan.duplicates} schon vorhanden` : '',
        plan.skipped > 0 ? `${plan.skipped} übersprungen` : '',
      ];
      show(notes.filter(Boolean).join(', '));
      if (added > 0) void reportImport(plan.sources, plan.siteUrls);
    } catch (error) {
      show(error instanceof OpmlError ? error.message : 'Die Datei lässt sich nicht lesen');
    }
  };

  const reportImport = async (imported: Source[], siteUrls: Record<string, string>) => {
    // Ein schon laufender Abruf kennt die neuen Quellen noch nicht.
    await runningRefresh.current;
    await refresh('manual');
    const current = getState();
    if (!current) return;
    const silent = silentSources(new Set(imported.map((source) => source.id)), current);
    // Einen offenen Dialog nicht verdrängen.
    if (silent.length > 0) setDialog((open) => open ?? { kind: 'importReport', silent, siteUrls });
  };

  const repairImport = async (silent: SilentSource[], siteUrls: Record<string, string>) => {
    if ((await currentNetwork()) === 'none')
      return show('Keine Verbindung, es wird nichts geladen');
    setIsRepairing(true);
    try {
      const repaired = await repairSources(
        silent.map((entry) => entry.source),
        siteUrls,
        getState()?.sources ?? [],
        { fetch: globalThis.fetch, now: Date.now, maxAgeMs: maxAgeMs(state.settings) },
      );
      repaired.forEach((entry) => dispatch({ type: 'sourceRepaired', ...entry }));
      const left = silent.length - repaired.length;
      show(
        `${countLabel(repaired.length, 'Quelle', 'Quellen')} repariert` +
          (left > 0 ? `, ${left} weiterhin ohne News` : ''),
      );
      setDialog((open) => (open?.kind === 'importReport' ? null : open));
    } catch {
      show('Die Suche hat nicht geklappt');
    } finally {
      setIsRepairing(false);
    }
  };

  const exportSources = async () => {
    try {
      await shareOpml(exportOpml(state.categories, state.sources, now));
    } catch {
      show('Der Export hat nicht geklappt');
    }
  };

  /** Was angezeigt wird: stumme Quellen fehlen samt ihren News. */
  const shown = { ...state, ...active };
  const brokenSources = shown.sources.filter(
    (source) => (state.fetchInfo[source.id]?.failures ?? 0) >= BROKEN_AFTER_FAILURES,
  ).length;
  const hiddenNotices = state.settings.hiddenNotices ?? [];
  const savedCount = Object.values(state.status).filter((status) => status === 'saved').length;
  const newCount = [...unreadBySource(shown).values()].reduce((sum, count) => sum + count, 0);
  const badges: Partial<Record<Tab, number>> = { news: newCount, saved: savedCount };
  const isMenuOpen = isDocked ? isSidebarOpen : isDrawerOpen;
  const tabBarHeight = 64 + insets.bottom;
  const feedWidth = width - (isDocked && isSidebarOpen && tab === 'news' ? DRAWER_WIDTH : 0);

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <View style={styles.body}>
        {tab === 'news' && isDocked && isSidebarOpen && (
          <CategoryDrawer
            state={shown}
            scope={scope}
            isDocked
            onSelect={setScope}
            onAddCategory={() => setDialog({ kind: 'categoryName', category: null })}
            onClose={() => undefined}
          />
        )}
        <View style={styles.flex}>
          {tab === 'news' && (
            <FeedScreen
              state={shown}
              now={now}
              scope={scope}
              width={feedWidth}
              isRefreshing={isRefreshing}
              brokenSources={hiddenNotices.includes('broken') ? 0 : brokenSources}
              slowSources={
                hiddenNotices.includes('slow') ? [] : slowSources(shown.sources, state.fetchInfo)
              }
              onDismissNotice={(notice) => {
                dispatch({
                  type: 'settingsChanged',
                  settings: { hiddenNotices: [...hiddenNotices, notice] },
                });
                show('Hinweis ausgeblendet. In den Einstellungen wieder einblendbar');
              }}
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
              onScrolledPast={(articleIds) => dispatch({ type: 'articlesMarkedRead', articleIds })}
              onShowBroken={() => setTab('sources')}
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
              fetchInfo={state.fetchInfo}
              missingCount={missingSuggestions(state, suggestions).sources.length}
              onAddCategory={() => setDialog({ kind: 'categoryName', category: null })}
              onAddSource={(categoryId) => setDialog({ kind: 'addSource', categoryId })}
              onRename={(category) => setDialog({ kind: 'categoryName', category })}
              onEditSource={(source) => setDialog({ kind: 'editSource', source })}
              onToggleMute={(source) => {
                const muted = !source.muted;
                if (muted && scope.sourceId === source.id) setScope({ ...scope, sourceId: null });
                dispatch({ type: 'sourceMuted', sourceId: source.id, muted });
                show(`${source.name} ${muted ? 'stumm geschaltet' : 'wieder eingeschaltet'}`);
                if (!muted) void refresh('manual');
              }}
              onToggleCategoryMute={(category) => {
                const muted = !category.muted;
                if (muted && scope.categoryId === category.id) setScope(ALL_NEWS);
                dispatch({ type: 'categoryMuted', categoryId: category.id, muted });
                show(`${category.name} ${muted ? 'stumm geschaltet' : 'wieder eingeschaltet'}`);
                if (!muted) void refresh('manual');
              }}
              onAddSuggestions={() => {
                dispatch({ type: 'suggestionsAdded', ...suggestions });
                show('Vorschläge ergänzt');
                void refresh('manual');
              }}
              onImport={() => void importOpml()}
              onExport={() => void exportSources()}
              onDeleteCategory={(category) => {
                const count = state.sources.filter(
                  (source) => source.categoryId === category.id,
                ).length;
                confirm(
                  `${category.name} löschen?`,
                  `Damit entfernst du auch ${countLabel(count, 'Quelle', 'Quellen')} und deren News, auch aus der Leseliste.`,
                  'Löschen',
                  () => {
                    if (scope.categoryId === category.id) setScope(ALL_NEWS);
                    dispatch({ type: 'categoryDeleted', categoryId: category.id });
                  },
                );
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
              onChange={(changes) => dispatch({ type: 'settingsChanged', settings: changes })}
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
            />
          )}
        </View>
      </View>

      <View
        style={[
          styles.tabs,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            height: tabBarHeight,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        {TABS.map(([id, label, icon]) => {
          const isActive = id === tab;
          const badge = badges[id] ?? 0;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                hide();
                setTab(id);
              }}
              style={styles.tab}
            >
              <View
                style={[
                  styles.pill,
                  { backgroundColor: isActive ? theme.primaryContainer : 'transparent' },
                ]}
              >
                <Icon name={icon} color={isActive ? theme.onPrimaryContainer : theme.textMuted} />
                {badge > 0 && (
                  <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                    <Text style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '700' }}>
                      {badge}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 12, color: isActive ? theme.text : theme.textMuted }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'news' && !isDocked && isMenuOpen && (
        <CategoryDrawer
          state={shown}
          scope={scope}
          isDocked={false}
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
      )}

      <Toast
        toast={toast}
        bottom={tabBarHeight + 80}
        onUndo={() => {
          dispatch({ type: 'swipeUndone' });
          hide();
        }}
      />

      {dialog?.kind === 'addSource' && (
        <SourceDialog
          source={null}
          categories={state.categories}
          sources={state.sources}
          initialCategoryId={dialog.categoryId}
          onSave={addSource}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'editSource' && (
        <SourceDialog
          source={dialog.source}
          categories={state.categories}
          sources={state.sources}
          initialCategoryId={dialog.source.categoryId}
          onSave={async (draft) => {
            const source = { ...dialog.source, ...draft };
            if (scope.sourceId === source.id) setScope({ ...scope, categoryId: source.categoryId });
            dispatch({ type: 'sourceUpdated', source });
            setDialog(null);
            return null;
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
      {dialog?.kind === 'importReport' && (
        <ImportReportDialog
          silent={dialog.silent}
          maxAgeDays={state.settings.maxAgeDays}
          busy={isRepairing}
          onRepair={() => void repairImport(dialog.silent, dialog.siteUrls)}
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
          <Text style={{ color: theme.textMuted, fontSize: 15 }}>{dialog.text}</Text>
        </Dialog>
      )}
    </View>
  );
}

function parseHost(url: string): string {
  return (
    url
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split(/[/?#]/)[0] ?? url
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  body: { flex: 1, flexDirection: 'row' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48 },
  pill: { width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: 8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
});
