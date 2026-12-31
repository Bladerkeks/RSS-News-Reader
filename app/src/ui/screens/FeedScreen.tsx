import { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ListViewToken } from 'react-native';
import { buildModel, DEFAULT_THRESHOLD, learningProgress } from '../../domain/preferences';
import { followsFinger, scrolledPast } from '../../domain/scrollRead';
import { searchArticles } from '../../domain/search';
import { sortArticles } from '../../domain/sorting';
import type { Article, Notice, SortMode, Source } from '../../domain/types';
import type { AppState } from '../../state/appState';
import { ALL_NEWS, isInScope } from '../../state/selectors';
import type { Scope } from '../../state/selectors';
import { ArticleCard } from '../components/ArticleCard';
import { Button, Chip, IconButton } from '../components/Controls';
import { Icon } from '../components/Icon';
import { countLabel, formatAge } from '../format';
import { useBackHandler } from '../hooks/useBackHandler';
import type { SwipeDirection } from '../hooks/useSwipe';
import { useTheme } from '../theme';

const SORT_LABELS: Record<SortMode, string> = {
  forYou: 'Für dich',
  newest: 'Neueste zuerst',
  oldest: 'Älteste zuerst',
  topic: 'Nach Thema',
  source: 'Nach Quelle',
};
const SORT_MODES = Object.keys(SORT_LABELS) as SortMode[];
const MIN_CARD_WIDTH = 400;
/** Sichtbar ist eine Zeile, solange noch irgendein Teil von ihr im Bild ist. */
const VIEWABILITY = { viewAreaCoveragePercentThreshold: 0 };

type Row =
  { kind: 'group'; key: string; name: string } | { kind: 'article'; key: string; article: Article };

interface Props {
  state: AppState;
  now: number;
  scope: Scope;
  /** Breite der Fläche für die Kacheln, ohne das angedockte Seitenmenü */
  width: number;
  isRefreshing: boolean;
  brokenSources: number;
  slowSources: Source[];
  onToggleCategories: () => void;
  onAddSource: () => void;
  onRefresh: () => void;
  onOpen: (articleId: string) => void;
  onSwipe: (articleId: string, direction: SwipeDirection) => void;
  onMarkRead: (articleIds: string[]) => void;
  onScrolledPast: (articleIds: string[]) => void;
  onShowBroken: () => void;
  onDismissNotice: (notice: Notice) => void;
}

export function FeedScreen(props: Props) {
  const { state, now, scope, width } = props;
  const { categoryId, sourceId } = scope;
  const theme = useTheme();
  const [sort, setSort] = useState<SortMode>('forYou');
  // Gelesenes bleibt draußen, sonst wächst die Liste immer weiter. Der Chip holt es zurück.
  const [unreadOnly, setUnreadOnly] = useState(true);
  // Zählt „Alle gelesen“ mit, damit die Liste danach neu aufgebaut wird.
  const [cleared, setCleared] = useState(0);
  const [query, setQuery] = useState<string | null>(null);
  const [searchAll, setSearchAll] = useState(false);
  useBackHandler(query !== null, () => setQuery(null));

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
  const progress = learningProgress(state.ratings, DEFAULT_THRESHOLD);
  const inbox = state.articles.filter((article) => !state.status[article.id]);
  const readIds = useMemo(() => new Set(state.readIds), [state.readIds]);

  // Die Reihenfolge bleibt beim Wischen stehen, damit keine Kachel unter dem Finger springt.
  // Deshalb fehlen Bewertungen, Lesestatus und Uhrzeit bewusst in den Abhängigkeiten.
  const order = useMemo(() => {
    const candidates = inbox.filter(
      (article) => isInScope(article, scope, sources) && !(unreadOnly && readIds.has(article.id)),
    );
    const model = progress.ready ? buildModel(state.ratings, now) : null;
    return sortArticles(candidates, sort, {
      sources,
      categories: state.categories,
      model,
      now,
    }).map((article) => article.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    categoryId,
    sourceId,
    sort,
    unreadOnly,
    cleared,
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
  const known = new Set(order);
  const restored = inbox.filter(
    (article) =>
      isInScope(article, scope, sources) &&
      !known.has(article.id) &&
      !(unreadOnly && readIds.has(article.id)),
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

  const columns = Math.max(1, Math.min(3, Math.floor(width / MIN_CARD_WIDTH)));
  const groupOf = (article: Article): string | null => {
    if (isSearching || columns > 1) return null;
    const source = sources.get(article.sourceId);
    if (sort === 'source') return source?.name ?? null;
    if (sort === 'topic') return categories.get(source?.categoryId ?? '')?.name ?? null;
    return null;
  };
  const rows: Row[] = [];
  let lastGroup: string | null = null;
  for (const article of visible) {
    const group = groupOf(article);
    if (group !== null && group !== lastGroup)
      rows.push({ kind: 'group', key: `g:${group}`, name: group });
    lastGroup = group;
    rows.push({ kind: 'article', key: article.id, article });
  }

  const scopedSources = state.sources.filter((source) =>
    sourceId ? source.id === sourceId : categoryId === null || source.categoryId === categoryId,
  );
  const hasArticles = state.articles.some((article) => isInScope(article, scope, sources));
  const cardWidth = width / columns;

  // Nach einem Ansichtswechsel zählt erst wieder, was danach selbst gescrollt wurde.
  const view = [categoryId, sourceId, sort, unreadOnly, columns].join('|');
  const draggedView = useRef('');
  const releasedAt = useRef<number | null>(0);
  const topRow = useRef({ view: '', order, key: '' });
  const markScrolledPast = ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const top = viewableItems.reduce<ListViewToken | null>(
      (first, token) => (!first || (token.index ?? 0) < (first.index ?? 0) ? token : first),
      null,
    );
    if (!top) return;
    const previous = topRow.current;
    topRow.current = { view, order, key: (top.item as Row).key };
    if (isSearching || previous.view !== view || draggedView.current !== view) return;
    // Nach neuem Sortieren liegen zwischen alter und neuer oberster Zeile lauter Ungesehene.
    if (previous.order !== order || !followsFinger(releasedAt.current, Date.now())) return;
    const keys = rows.map((row) => row.key);
    const passed = new Set(scrolledPast(keys, previous.key, (top.item as Row).key));
    const unread = rows.flatMap((row) =>
      row.kind === 'article' && passed.has(row.key) && !readIds.has(row.article.id)
        ? [row.article.id]
        : [],
    );
    if (unread.length > 0) props.onScrolledPast(unread);
  };

  const header = isSearching ? (
    <View style={[styles.bar, { backgroundColor: theme.surface }]}>
      <IconButton icon="arrow-back" label="Suche schließen" onPress={() => setQuery(null)} />
      <TextInput
        autoFocus
        value={query}
        onChangeText={setQuery}
        accessibilityLabel="News durchsuchen"
        placeholder={scopeName && !searchAll ? `In ${scopeName} suchen` : 'Alles durchsuchen'}
        placeholderTextColor={theme.textMuted}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.search, { color: theme.text }]}
      />
    </View>
  ) : (
    <View style={[styles.bar, { backgroundColor: theme.surface }]}>
      <IconButton icon="menu" label="Kategorien" onPress={props.onToggleCategories} />
      <Text
        numberOfLines={1}
        accessibilityRole="header"
        style={[styles.title, { color: theme.text }]}
      >
        {scopeName ?? 'Alle News'}
      </Text>
      <IconButton
        icon="refresh"
        label="Aktualisieren"
        disabled={props.isRefreshing}
        onPress={props.onRefresh}
      />
      <IconButton
        icon="search"
        label="Suchen"
        onPress={() => {
          setSearchAll(false);
          setQuery('');
        }}
      />
    </View>
  );

  return (
    <View style={styles.flex}>
      {header}
      {isSearching && scopeName && (
        <View style={styles.chips}>
          <Chip label={scopeName} isActive={!searchAll} onPress={() => setSearchAll(false)} />
          <Chip label="Alle Kategorien" isActive={searchAll} onPress={() => setSearchAll(true)} />
        </View>
      )}
      {!isSearching && (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.toolbar}
          >
            {SORT_MODES.map((mode) => (
              <Chip
                key={mode}
                label={SORT_LABELS[mode]}
                isActive={sort === mode}
                onPress={() => setSort(mode)}
              />
            ))}
            <Chip
              label="Ungelesen"
              icon="mark-email-unread"
              isActive={unreadOnly}
              onPress={() => setUnreadOnly(!unreadOnly)}
            />
          </ScrollView>
          <View style={styles.statusRow}>
            <Text style={[styles.status, styles.statusText, { color: theme.textMuted }]}>
              {sort === 'forYou' && !progress.ready
                ? 'Noch nach Zeit sortiert, lernt aus deinen Wischgesten'
                : state.lastRefreshAt === 0
                  ? 'Noch nicht aktualisiert'
                  : `Aktualisiert ${formatAge(state.lastRefreshAt, now)}`}
            </Text>
            <Button
              label="Alle als gelesen markieren"
              icon="done-all"
              disabled={!visible.some((article) => !readIds.has(article.id))}
              onPress={() => {
                props.onMarkRead(visible.map((article) => article.id));
                setCleared(cleared + 1);
              }}
            />
          </View>
        </View>
      )}
      {props.brokenSources > 0 && !isSearching && (
        <NoticeBanner
          text={`${
            props.brokenSources === 1
              ? '1 Quelle liefert'
              : `${props.brokenSources} Quellen liefern`
          } keine News. Details ansehen`}
          onPress={props.onShowBroken}
          onDismiss={() => props.onDismissNotice('broken')}
        />
      )}
      {props.slowSources.length > 0 && !isSearching && (
        <NoticeBanner
          isWarning
          text={`Langsam (über 1 s): ${props.slowSources.map((source) => source.name).join(', ')}`}
          onPress={props.onShowBroken}
          onDismiss={() => props.onDismissNotice('slow')}
        />
      )}
      {isSearching && query.trim() !== '' && (
        <Text accessibilityLiveRegion="polite" style={[styles.status, { color: theme.textMuted }]}>
          {countLabel(visible.length, 'Treffer', 'Treffer')}
        </Text>
      )}
      <FlatList
        key={columns}
        data={rows}
        numColumns={columns}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        refreshControl={
          isSearching ? undefined : (
            <RefreshControl
              refreshing={props.isRefreshing}
              onRefresh={props.onRefresh}
              colors={[theme.primary]}
            />
          )
        }
        initialNumToRender={8}
        windowSize={7}
        viewabilityConfig={VIEWABILITY}
        onViewableItemsChanged={markScrolledPast}
        onScrollBeginDrag={() => {
          draggedView.current = view;
          releasedAt.current = null;
        }}
        onScrollEndDrag={() => {
          releasedAt.current = Date.now();
        }}
        renderItem={({ item }) => {
          if (item.kind === 'group') {
            return (
              <Text style={[styles.group, { color: theme.textMuted, width: cardWidth }]}>
                {item.name}
              </Text>
            );
          }
          const source = sources.get(item.article.sourceId);
          if (!source) return null;
          return (
            <View style={{ width: cardWidth }}>
              <ArticleCard
                article={item.article}
                source={source}
                category={
                  categoryId === null || isSearching ? categories.get(source.categoryId) : undefined
                }
                isRead={readIds.has(item.article.id)}
                isSaved={state.status[item.article.id] === 'saved'}
                mode="feed"
                now={now}
                onOpen={props.onOpen}
                onSwipe={props.onSwipe}
              />
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyFeed
            query={query}
            sourceNames={scopedSources.map((source) => source.name)}
            hasArticles={hasArticles}
            unreadOnly={unreadOnly}
            isRefreshing={props.isRefreshing}
          />
        }
      />
      {!isSearching && state.categories.length > 0 && (
        <View style={styles.fab}>
          <IconButtonFab onPress={props.onAddSource} />
        </View>
      )}
    </View>
  );
}

function NoticeBanner(props: {
  text: string;
  isWarning?: boolean;
  onPress: () => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  const color = props.isWarning ? theme.warning : theme.onPrimaryContainer;
  return (
    <View
      style={[
        styles.banner,
        props.isWarning
          ? [styles.slow, { borderColor: theme.warning }]
          : { backgroundColor: theme.primaryContainer },
      ]}
    >
      <Text
        onPress={props.onPress}
        accessibilityRole="button"
        numberOfLines={2}
        style={[styles.bannerText, { color }]}
      >
        {props.text}
      </Text>
      <IconButton icon="close" label="Hinweis ausblenden" color={color} onPress={props.onDismiss} />
    </View>
  );
}

function IconButtonFab(props: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quelle hinzufügen"
      onPress={props.onPress}
      android_ripple={{ color: theme.onPrimary }}
      style={[styles.fabButton, { backgroundColor: theme.primary }]}
    >
      <Icon name="add" size={30} color={theme.onPrimary} />
    </Pressable>
  );
}

function EmptyFeed(props: {
  query: string | null;
  sourceNames: string[];
  hasArticles: boolean;
  unreadOnly: boolean;
  isRefreshing: boolean;
}) {
  const theme = useTheme();
  const [title, text] = emptyText(props);
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={{ color: theme.textMuted, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

function emptyText(props: {
  query: string | null;
  sourceNames: string[];
  hasArticles: boolean;
  unreadOnly: boolean;
  isRefreshing: boolean;
}): [string, string] {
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
    return props.isRefreshing
      ? ['Lade News …', 'Das dauert einen Moment.']
      : [
          'Noch keine News',
          'Zieh die Liste nach unten, um zu aktualisieren. Ohne Verbindung wird nichts geladen.',
        ];
  }
  return props.unreadOnly
    ? ['Alles gelesen', 'Ohne den Filter siehst du auch gelesene News.']
    : ['Alles durchgesehen', 'Sobald es neue News gibt, erscheinen sie hier.'];
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 4 },
  title: { flex: 1, fontSize: 20, fontWeight: '600' },
  search: { flex: 1, fontSize: 17, minHeight: 48 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  toolbar: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  status: { fontSize: 12, paddingHorizontal: 16, paddingBottom: 4 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  statusText: { flexGrow: 1, flexShrink: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 6,
    paddingLeft: 12,
    borderRadius: 12,
  },
  bannerText: { flex: 1, paddingVertical: 12, fontSize: 14 },
  slow: { borderWidth: 1 },
  list: { paddingBottom: 100 },
  group: {
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 2,
  },
  empty: { alignItems: 'center', gap: 8, padding: 32, marginTop: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  fab: { position: 'absolute', right: 16, bottom: 16 },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    overflow: 'hidden',
  },
});
