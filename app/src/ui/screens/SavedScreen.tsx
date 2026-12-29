import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { AppState } from '../../state/appState';
import { ArticleCard } from '../components/ArticleCard';
import type { SwipeDirection } from '../hooks/useSwipe';
import { useTheme } from '../theme';

export function SavedScreen(props: {
  state: AppState;
  now: number;
  onOpen: (articleId: string) => void;
  onRemove: (articleId: string) => void;
}) {
  const { state } = props;
  const theme = useTheme();
  const sources = new Map(state.sources.map((source) => [source.id, source]));
  const categories = new Map(state.categories.map((category) => [category.id, category]));
  const readIds = new Set(state.readIds);
  const saved = state.articles
    .filter((article) => state.status[article.id] === 'saved')
    .sort((a, b) => b.publishedAt - a.publishedAt);
  const remove = (articleId: string, direction: SwipeDirection) => {
    if (direction === 'left') props.onRemove(articleId);
  };

  return (
    <View style={styles.flex}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        Leseliste
      </Text>
      <FlatList
        data={saved}
        keyExtractor={(article) => article.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const source = sources.get(item.sourceId);
          if (!source) return null;
          return (
            <ArticleCard
              article={item}
              source={source}
              category={categories.get(source.categoryId)}
              isRead={readIds.has(item.id)}
              isSaved
              mode="saved"
              now={props.now}
              onOpen={props.onOpen}
              onSwipe={remove}
            />
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Noch nichts gemerkt</Text>
            <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
              Wisch eine News nach rechts, um sie hier zu sammeln. Nach links wischen entfernt sie
              wieder.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: {
    fontSize: 20,
    fontWeight: '600',
    paddingHorizontal: 16,
    minHeight: 56,
    textAlignVertical: 'center',
  },
  list: { paddingBottom: 24, width: '100%', maxWidth: 760, alignSelf: 'center' },
  empty: { alignItems: 'center', gap: 8, padding: 32, marginTop: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
});
