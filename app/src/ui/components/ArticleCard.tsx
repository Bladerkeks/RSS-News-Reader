import { memo, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Article, Category, Source } from '../../domain/types';
import { formatAge } from '../format';
import { useSwipe } from '../hooks/useSwipe';
import type { SwipeDirection } from '../hooks/useSwipe';
import { useTheme } from '../theme';
import { Icon } from './Icon';

const BOTH: readonly SwipeDirection[] = ['left', 'right'];
const LEFT_ONLY: readonly SwipeDirection[] = ['left'];
/** Ab dieser Länge passt der Anriss nicht mehr in vier Zeilen. */
const CLAMP_CHARS = 210;

interface Props {
  article: Article;
  source: Source;
  /** Nur gesetzt, wenn die Liste mehrere Kategorien mischt. */
  category: Category | undefined;
  isRead: boolean;
  isSaved: boolean;
  /** In der Leseliste entfernt ein Wisch nach links, ohne die News abzuwerten. */
  mode: 'feed' | 'saved';
  now: number;
  onOpen: (articleId: string) => void;
  onSwipe: (articleId: string, direction: SwipeDirection) => void;
}

export const ArticleCard = memo(function ArticleCard(props: Props) {
  const { article, source, category, isRead, isSaved, mode, now, onOpen, onSwipe } = props;
  const theme = useTheme();
  const [isExpanded, setIsExpanded] = useState(false);
  const canSave = mode === 'feed' && !isSaved;
  const leftLabel = mode === 'saved' ? 'Entfernen' : 'Nicht interessant';
  const { x, handlers } = useSwipe(canSave ? BOTH : LEFT_ONLY, (direction) =>
    onSwipe(article.id, direction),
  );
  const canExpand = article.summary.length > CLAMP_CHARS;
  // Die Farben liegen unter der Kachel und scheinen sonst an den runden Ecken durch.
  const showSave = x.interpolate({
    inputRange: [0, 16],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const showSkip = x.interpolate({
    inputRange: [-16, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const sourceName = source.name.length > 28 ? `${source.name.slice(0, 27)}…` : source.name;
  const meta = [sourceName, category?.name, formatAge(article.publishedAt, now)]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.wrapper}>
      {canSave && (
        <Animated.View
          pointerEvents="none"
          style={[styles.hint, styles.hintLeft, { backgroundColor: theme.save, opacity: showSave }]}
        >
          <Icon name="bookmark" color="#fff" size={20} />
          <Text style={styles.hintText}>Leseliste</Text>
        </Animated.View>
      )}
      <Animated.View
        pointerEvents="none"
        style={[styles.hint, styles.hintRight, { backgroundColor: theme.skip, opacity: showSkip }]}
      >
        <Text style={styles.hintText}>{leftLabel}</Text>
        <Icon name="close" color="#fff" size={20} />
      </Animated.View>
      <Animated.View
        {...handlers}
        accessibilityActions={[
          ...(canSave ? [{ name: 'save', label: 'In die Leseliste' }] : []),
          { name: 'skip', label: leftLabel },
        ]}
        onAccessibilityAction={(event) =>
          onSwipe(article.id, event.nativeEvent.actionName === 'save' ? 'right' : 'left')
        }
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            transform: [{ translateX: x }],
          },
        ]}
      >
        <Pressable
          onPress={() => onOpen(article.id)}
          android_ripple={{ color: theme.border }}
          accessibilityRole="link"
          accessibilityHint="Öffnet die Seite im Browser"
          style={styles.main}
        >
          <View style={styles.metaRow}>
            {!isRead && <View style={[styles.dot, { backgroundColor: theme.primary }]} />}
            <Text numberOfLines={1} style={[styles.meta, { color: theme.textMuted }]}>
              {meta}
            </Text>
          </View>
          <Text style={[styles.title, { color: isRead ? theme.textMuted : theme.text }]}>
            {article.title}
          </Text>
          {article.summary !== '' && (
            <Text
              numberOfLines={isExpanded ? undefined : 4}
              style={[styles.summary, { color: theme.textMuted }]}
            >
              {article.summary}
            </Text>
          )}
        </Pressable>
        {canExpand && (
          <Pressable
            onPress={() => setIsExpanded(!isExpanded)}
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            style={styles.more}
          >
            <Text style={{ color: theme.primary, fontWeight: '600' }}>
              {isExpanded ? 'Weniger' : 'Mehr lesen'}
            </Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { marginHorizontal: 12, marginVertical: 5 },
  hint: {
    ...StyleSheet.absoluteFill,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  hintLeft: { justifyContent: 'flex-start' },
  hintRight: { justifyContent: 'flex-end', left: undefined, width: '50%' },
  hintText: { color: '#fff', fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  main: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  meta: { fontSize: 12, flexShrink: 1 },
  title: { fontSize: 17, fontWeight: '600', lineHeight: 23 },
  summary: { fontSize: 14, lineHeight: 20 },
  more: { paddingHorizontal: 16, paddingBottom: 12, minHeight: 32, justifyContent: 'center' },
});
